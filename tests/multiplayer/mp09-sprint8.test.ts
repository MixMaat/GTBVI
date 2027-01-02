import {describe,expect,it} from 'vitest';
import {MATCH_SECONDS, settledSprintRounds, sprintEndMs, sprintMatchFinished, validSprintSample, validateSprintReply, type MatchReply} from '../../src/services/multiplayer/sprint-match';
import {prijzen} from '../../src/games/sprint8/geld';

const start=10_000;
const end=start+MATCH_SECONDS*1000;
const reply=(at=end):MatchReply=>({now:end,players:[
  {id:'a',at,power:200,cadence:90,speed:30,distances:Array(8).fill(360)},
  {id:'b',at,power:300,cadence:100,speed:40,distances:Array(8).fill(270)},
]});

describe('MP-09 Sprint 8 authoritative results',()=>{
  it('only confirms a round when both server sample rows have passed the finish',()=>{
    for(let n=1;n<=8;n++){
      const r=reply(sprintEndMs(start,n));r.now=sprintEndMs(start,n);r.players[1]!.at--;
      expect(settledSprintRounds(r,start,'a','b')).toHaveLength(n-1);
      r.players[1]!.at++;expect(settledSprintRounds(r,start,'a','b')).toHaveLength(n);
      expect(sprintMatchFinished(r,start,'a','b')).toBe(false);
    }
  });
  it('requires all eight rounds and the end of cooling-down; missing participants are not zero distances',()=>{
    const r=reply();r.players[1]!.at=sprintEndMs(start,8)-1;
    expect(sprintMatchFinished(r,start,'a','b')).toBe(false);
    r.players[1]!.at=sprintEndMs(start,8);expect(sprintMatchFinished(r,start,'a','b')).toBe(true);
    r.players.pop();expect(settledSprintRounds(r,start,'a','b')).toEqual([]);expect(sprintMatchFinished(r,start,'a','b')).toBe(false);
  });
  it('produces mirrored results using the existing prize formula, independent of wattages/cadence/order',()=>{
    const r=reply();const own=settledSprintRounds(r,start,'a','b');
    r.players.reverse();r.players[0]!.cadence=0;r.players[1]!.power=0;
    const other=settledSprintRounds(r,start,'b','a');
    for(let i=0;i<8;i++){
      expect(own[i]!.result).toEqual(prijzen(i+1,360,270));
      expect(own[i]!.result.score).toBe(other[i]!.result.tegen);
      expect(own[i]!.result.tegen).toBe(other[i]!.result.score);
    }
  });
  it('treats a genuine measured zero and a zero-distance round as valid',()=>{
    const r=reply();r.players.forEach(p=>{p.power=0;p.distances.fill(0);});
    expect(settledSprintRounds(r,start,'a','b').every(x=>x.result.score===0&&x.result.tegen===0)).toBe(true);
    expect(validSprintSample({power:0,cadence:null,speed:null})).toBe(true);
    for(const sample of [null,{power:null,cadence:null,speed:null},{power:NaN,cadence:null,speed:null},{power:-1,cadence:null,speed:null},{power:100,cadence:251,speed:null}])expect(validSprintSample(sample)).toBe(false);
  });
  it('rejects malformed, out-of-range, future and duplicate server samples',()=>{
    const changes:((r:MatchReply)=>void)[]=[r=>{r.players[0]!.distances.pop();},r=>{r.players[0]!.distances[0]=NaN;},r=>{r.players[0]!.distances[0]=-1;},r=>{r.players[0]!.at=end+1;},r=>{r.players[0]!.at=start-1;},r=>{r.players[0]!.id='b';},r=>{r.now=NaN;},r=>{r.players[0]!.power=3001;}];
    for(const change of changes){const r=reply();change(r);expect(()=>validateSprintReply(r,start)).toThrow('Ongeldig Sprint 8');}
    const r=reply();r.players[0]!.id='foreign';expect(()=>settledSprintRounds(r,start,'a','b')).toThrow('deelnemers');
  });
});
