import { describe, it, expect } from 'vitest';
import { filterHistory } from '../../src/ui/history-dashboard';
import type { RideRecord } from '../../src/services/storage/rides';
const ride = (id:string, gameId:string, startedAt:number, status:RideRecord['status']):RideRecord => ({id,gameId,startedAt,status,profileId:'p',title:gameId,durationS:60,metrics:[],samples:[],settings:{moeilijkheid:'normaal'}});
describe('Historie filters',()=>{
 const rows=[ride('a','sprint8',10,'afgemaakt'),ride('b','vluchten',20,'afgebroken'),ride('c','sprint8',30,'afgemaakt')];
 it('combineert spel, periode, status en niveau',()=>expect(filterHistory(rows,'sprint8',15,'afgemaakt','normaal','new').map(r=>r.id)).toEqual(['c']));
 it('sorteert zonder de bron te wijzigen',()=>{expect(filterHistory(rows,'',0,'','','new').map(r=>r.id)).toEqual(['c','b','a']);expect(rows.map(r=>r.id)).toEqual(['a','b','c']);});
});
