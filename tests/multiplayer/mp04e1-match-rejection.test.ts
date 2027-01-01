import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { MatchRejectedError, matchRpcRejection } from '../../src/services/multiplayer/match-rejection';
import { MatchSafety, type MatchSafetyReason } from '../../src/services/multiplayer/match-safety';
import type { ControlLeaseHandle } from '../../src/types/game';
const code='MP04E1', start=1800000000000;
const rejected = () => matchRpcRejection('sprint',400,{code:'P0001',message:'Wedstrijd niet actief'})!;
function harness() {
  let now=0, active=true, releases=0, commands=0;
  const reasons: MatchSafetyReason[]=[];
  const safety=new MatchSafety({code,start,playerId:'a',playerIds:['a','b'],startDelayMs:0,now:()=>now,trainerReady:()=>true,hidden:()=>false,onTrip:r=>reasons.push(r)});
  const lease:ControlLeaseHandle={get active(){return active;},release(){active=false;releases++;},touch(){commands++;},setTargetPower(){commands++;},setSimulation(){commands++;}};
  const protectedLease=safety.attachLease(lease)!;
  const reply=()=>({now:start+now,players:[{id:'a',at:start+now},{id:'b',at:start+now}]});
  return {safety,protectedLease,reasons,releases:()=>releases,commands:()=>commands,time:(t:number)=>{now=t;},reply};
}

describe('MP-04e1 authoritative gameplay rejection',()=>{
  it('recognizes only known RPC-specific SQL rejections',()=>{
    assert.ok(rejected() instanceof MatchRejectedError);
    assert.ok(matchRpcRejection('sprint',400,{code:'P0001',message:'Geen deelnemer'}));
    for(const rpc of ['coop','chase'] as const)assert.ok(matchRpcRejection(rpc,400,{code:'P0001',message:'Invalid room'}));
    assert.equal(matchRpcRejection('sprint',400,{code:'P0001',message:'Invalid room'}),undefined);
    assert.equal(matchRpcRejection('coop',400,{code:'P0001',message:'Wedstrijd niet actief'}),undefined);
  });
  it('does not confuse other HTTP, SQL, payload or malformed failures with a verdict',()=>{
    for(const status of [200,401,403,429,500,503])assert.equal(matchRpcRejection('sprint',status,{code:'P0001',message:'Wedstrijd niet actief'}),undefined);
    for(const detail of [null,[],{},'Wedstrijd niet actief',{code:'23505',message:'Wedstrijd niet actief'},{message:'Wedstrijd niet actief'},{code:'P0001',message:'Ongeldige meting'},{code:'P0001',message:'Wedstrijd niet actief.'}])assert.equal(matchRpcRejection('sprint',400,detail),undefined);
  });
  it('trips and releases immediately, blocks all further samples and cleanup stops',async()=>{
    const h=harness();let calls=0;
    const exchange=h.safety.wrap(async(_c:string,_s:number,_sample:{stop?:boolean})=>{calls++;throw rejected();});
    await assert.rejects(exchange(code,start,{}),MatchRejectedError);
    assert.equal(h.safety.state,'tripped');assert.equal(h.releases(),1);assert.deepEqual(h.reasons,['match']);
    h.protectedLease.setTargetPower(200);assert.equal(h.commands(),0);
    await assert.rejects(exchange(code,start,{}));await assert.rejects(exchange(code,start,{stop:true}));
    h.safety.rejectServerMatch();h.safety.dispose();assert.equal(calls,1);assert.equal(h.releases(),1);assert.deepEqual(h.reasons,['match']);
  });
  it('keeps the existing watchdog and permits a later fresh sample on a transient error',async()=>{
    const h=harness();let calls=0;
    const exchange=h.safety.wrap(async()=>{if(++calls===1)throw Error('HTTP 503');return h.reply();});
    await assert.rejects(exchange(code,start));assert.equal(h.safety.state,'active');assert.equal(h.releases(),0);
    h.time(500);await exchange(code,start);assert.equal(h.safety.state,'active');assert.equal(calls,2);
    h.time(3500);assert.equal(h.safety.check(),false);assert.deepEqual(h.reasons,['network']);assert.equal(h.releases(),1);
  });
  it('does not acknowledge or resurrect an in-flight reply after server invalidation',async()=>{
    const h=harness();let resolve!:(r:ReturnType<typeof h.reply>)=>void;
    const exchange=h.safety.wrap(()=>new Promise<ReturnType<typeof h.reply>>(r=>{resolve=r;}));
    const p=exchange(code,start);h.safety.rejectServerMatch();resolve(h.reply());await assert.rejects(p);
    assert.equal(h.safety.state,'tripped');assert.equal(h.releases(),1);assert.deepEqual(h.reasons,['match']);
  });
  it('does not notify twice for a rejected response after local teardown',async()=>{
    const h=harness();let reject!:(r:unknown)=>void;
    const exchange=h.safety.wrap(()=>new Promise<ReturnType<typeof h.reply>>((_r,j)=>{reject=j;}));
    const p=exchange(code,start);h.safety.dispose();reject(rejected());await assert.rejects(p);
    assert.equal(h.safety.state,'disposed');assert.equal(h.releases(),1);assert.deepEqual(h.reasons,[]);
  });
  it('preserves normal completion and the existing explicit cleanup until a server rejection',async()=>{
    const h=harness();let calls=0;
    const exchange=h.safety.wrap(async(_c:string,_s:number,_sample:{stop?:boolean})=>{if(++calls===2)throw rejected();return h.reply();},()=>true);
    await exchange(code,start,{});assert.equal(h.safety.state,'finished');assert.equal(h.releases(),1);
    await assert.rejects(exchange(code,start,{stop:true}),MatchRejectedError);
    await assert.rejects(exchange(code,start,{stop:true}));assert.equal(calls,2);assert.deepEqual(h.reasons,[]);assert.equal(h.releases(),1);
  });
});
