import { describe,it,expect } from 'vitest';
import { makeProfile,exportRoute,importRoute,trackGpx } from '../../src/services/routes/creator';
describe('route creator',()=>{
 it('builds exact segment profile and preserves it in JSON',()=>{const r=makeProfile('Test',[{km:2,grade:5},{km:1,grade:-4}]);expect(r.profile).toEqual({d:[0,2000,3000],e:[0,100,60]});expect(r.ascentM).toBe(100);expect(r.descentM).toBe(40);expect(importRoute(exportRoute(r)).profile).toEqual(r.profile);});
 it('rejects invalid segments',()=>{expect(()=>makeProfile('x',[{km:0,grade:5}])).toThrow();expect(()=>makeProfile('x',[{km:1,grade:21}])).toThrow();});
 it('escapes names and leaves unknown elevations absent',()=>{const g=trackGpx('A & B',[{lat:51,lng:5},{lat:51.01,lng:5}]);expect(g).toContain('A &amp; B');expect(g).not.toContain('<ele>');});
});
