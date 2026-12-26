import { describe,it,expect } from 'vitest';
import { prepareStreetTiles } from '../../src/ui/scenery-variation';
describe('parallax',()=>{it('positive travel moves a tile left',()=>{const place=prepareStreetTiles([{id:1}],()=>100,100);expect(place(10,200)[0]!.x).toBe(place(0,200)[0]!.x-10);});});
