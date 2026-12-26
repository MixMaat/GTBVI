import {describe,it,expect} from 'vitest';
import {advance,advancePair,initial,minimum,type SpeedConfig} from '../../src/games/speed/model';
const c:SpeedConfig={ftp:200,diff:'Normal',duration:180};
describe('Speed',()=>{
 it('raises minimum every minute',()=>{expect(minimum(c,0)).toBe(25);expect(minimum(c,60)).toBe(25.8);});
 it('wins timed ride',()=>{expect(advance(initial(),180,40,c)).toMatchObject({outcome:'won',score:2700});});
 it('loses at warning limit',()=>{expect(advance(initial(),20,0,c)).toMatchObject({outcome:'lost',elapsed:10});});
 it('recovers gradually',()=>{expect(advance(advance(initial(),5,0,c),2,30,c).warning).toBe(3);});
 it('survival never wins on time',()=>{expect(advance(initial(),600,100,{...c,duration:Infinity}).outcome).toBe('running');});
 it('independent riders',()=>{expect(advancePair([initial(),initial()],10,[0,40],[c,c]).map(s=>s.outcome)).toEqual(['lost','running']);});
});
