import { afterEach, expect, it, vi } from 'vitest';
import { createRenderContext } from '../../src/ui/render-context';
import { drawSprite } from '../../src/ui/sprites';
import { setSceneryPreference } from '../../src/ui/scenery-627';
vi.mock('../../src/ui/sprites',()=>({drawSprite:vi.fn(()=>true)}));
const games=['speed','achtervolging','ftp-test'] as const;
afterEach(()=>{for(const game of games)setSceneryPreference(game,'vice-city');vi.clearAllMocks();});
it('houdt de nieuwe sportarena’s vrij van burgerverkeer maar behoudt de fietsers en politie',()=>{
 const ctx={} as CanvasRenderingContext2D;
 for(const game of games){
  const rc=createRenderContext(ctx,game);
  for(const env of ['colosseum','roubaix']){
   setSceneryPreference(game,env);
   expect(rc.sprite?.('civilianSedan',100,140,20,true,1)).toBe(false);
   expect(rc.sprite?.('player',120,190,75,false,1)).toBe(true);
   expect(rc.sprite?.('car',20,190,70,false,1)).toBe(true);
  }
  setSceneryPreference(game,'italy');
  expect(rc.sprite?.('civilianSedan',100,140,20,true,1)).toBe(true);
 }
 expect(drawSprite).toHaveBeenCalledTimes(15);
});
