import { describe,it,expect } from 'vitest';
import { VaultVersusModel } from '../../src/games/vault/versus-model';
import { advanceVersusHost, freshVersusPair, versusResult } from '../../src/services/multiplayer/versus-progress';
import { validateVaultReply } from '../../src/services/multiplayer/vault-wire';
import type { CoopReply,CoopState } from '../../src/services/multiplayer/vault-coop';

const reply = ():CoopReply=>({now:10000,state:null,players:{
  a:{at:9900,power:200,cadence:null,choice:null,stop:false},
  b:{at:9950,power:300,cadence:null,choice:null,stop:false},
}});
function playing(){const m=new VaultVersusModel([200,300]);m.advance(37);return m;}
const terminal=(patch:Partial<CoopState>={}):CoopState=>({
  phase:'finished',remaining:0,round:2,difficulty:1,opening:50,alarms:0,money:18000,
  target:null,step:0,steps:0,progress:0,paused:false,scores:[10000,8000],versusOutcome:'completed',...patch,
});

describe('MP-08 versus game clock and shared result',()=>{
  it('requires both power readings, independent of cadence, including zero and role order',()=>{
    const r=reply();r.players.a!.power=0;
    expect(freshVersusPair(r,'a','b',100)).toEqual([0,300]);
    expect(freshVersusPair(r,'b','a',100)).toEqual([300,0]);
    expect(freshVersusPair(r,'a','a',100)).toBeNull();
    for(const value of [null,NaN,Infinity,-1]){
      const invalid=reply();invalid.players.b!.power=value;expect(freshVersusPair(invalid,'a','b',100)).toBeNull();
    }
  });
  it('rejects stopped/missing/future/stale players and invalid delivery age',()=>{
    const r=reply();expect(freshVersusPair(r,'a','b',1899)).not.toBeNull();expect(freshVersusPair(r,'a','b',1900)).toBeNull();
    r.players.a!.at=10001;expect(freshVersusPair(r,'a','b',0)).toBeNull();
    r.players.a!.at=0;expect(freshVersusPair(r,'a','b',0)).toBeNull();
    r.players.a!.at=9999;r.players.b!.stop=true;expect(freshVersusPair(r,'a','b',0)).toBeNull();
    delete r.players.b;expect(freshVersusPair(r,'a','b',0)).toBeNull();
    expect(freshVersusPair(null,'a','b',0)).toBeNull();
    for(const age of [-1,NaN,Infinity])expect(freshVersusPair(reply(),'a','b',age)).toBeNull();
  });
  it('preserves the existing formula and purse throughout two rounds with fresh samples',()=>{
    const a=playing(), b=playing();
    for(let i=0;i<2400;i++){
      const p:[number,number]=i%2===0?[220,270]:[180,330];
      advanceVersusHost(a,.1,p);b.tick(.1,p);
    }
    expect(a.scores).toEqual(b.scores);expect(a.opening).toBe(b.opening);
    expect(a.scores[0]+a.scores[1]).toBeCloseTo(18000);
    expect(a.phase).toBe('finished');expect(a.outcome).toBe('completed');
  });
  it('advances time through warm-up, countdown, both rounds, recovery and finish without fake scores',()=>{
    const m=new VaultVersusModel([200,300]);
    advanceVersusHost(m,30,null);expect(m.phase).toBe('countdown');
    advanceVersusHost(m,7,null);expect(m.phase).toBe('vault');
    advanceVersusHost(m,89.5,null);expect(m.remaining).toBeCloseTo(.5);expect(m.scores).toEqual([0,0]);expect(m.opening).toBe(50);
    advanceVersusHost(m,31,null);expect(m.round).toBe(2);expect(m.cracker).toBe(1);expect(m.remaining).toBeCloseTo(89.5);
    advanceVersusHost(m,119.5,null);expect(m.phase).toBe('finished');expect(m.outcome).toBe('completed');expect(m.scores).toEqual([0,0]);
  });
  it('neither moves the door nor awards money during a gap or delayed tick; zero real watts is valid',()=>{
    const m=playing();advanceVersusHost(m,1,[300,150]);const opening=m.opening;const scores=[...m.scores];const remaining=m.remaining;
    advanceVersusHost(m,.75,null);advanceVersusHost(m,2.4,[400,100]);advanceVersusHost(m,.25,[NaN,300]);
    expect(m.remaining).toBeCloseTo(remaining-3.4);expect(m.opening).toBe(opening);expect(m.scores).toEqual(scores);
    advanceVersusHost(m,.5,[0,0]);expect(m.scores[0]+m.scores[1]).toBeCloseTo(150);
  });
  it('keeps stopped/completed matches terminal and distinguishes early stop',()=>{
    const m=playing();m.tick(1,[200,300]);m.stop();const score=[...m.scores];advanceVersusHost(m,300,[200,300]);
    expect(m.scores).toEqual(score);expect(m.remaining).toBe(0);expect(m.outcome).toBe('aborted');
    const n=playing();n.advance(240);n.stop();expect(n.outcome).toBe('completed');
  });
  it('only declares a winner from a well-formed completed host terminal snapshot',()=>{
    expect(versusResult(terminal())).toEqual({kind:'completed',scores:[10000,8000],winner:0});
    expect(versusResult(terminal({scores:[7000,8000]}))).toEqual({kind:'completed',scores:[7000,8000],winner:1});
    expect(versusResult(terminal({scores:[8000,8000]}))).toEqual({kind:'completed',scores:[8000,8000],winner:null});
    expect(versusResult(terminal({versusOutcome:'aborted',round:1}))).toEqual({kind:'aborted'});
    for(const patch of [{phase:'vault'}, {remaining:1}, {round:1}, {versusOutcome:null}, {scores:[-1,2]}, {scores:[12000,7000]}, {scores:[1.5,2]}] as Partial<CoopState>[]) {
      expect(versusResult(terminal(patch))).toEqual({kind:'unconfirmed'});
    }
    const legacy=terminal();delete legacy.versusOutcome;expect(versusResult(legacy)).toEqual({kind:'unconfirmed'});
  });
  it('accepts new outcome and legacy co-op replies, but rejects malformed outcome data',()=>{
    const r=reply();r.state=terminal();expect(validateVaultReply(r)).toEqual(r);
    delete r.state.versusOutcome;expect(validateVaultReply(r)).toEqual(r);
    expect(()=>validateVaultReply({...r,state:{...r.state,versusOutcome:'win'}})).toThrow('Ongeldig online kluisantwoord');
  });
});
