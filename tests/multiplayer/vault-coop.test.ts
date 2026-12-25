import { describe,it,expect } from 'vitest';
import { agreedChoice } from '../../src/services/multiplayer/vault-coop';
describe('Co-op difficulty agreement',()=>{it('requires matching choices',()=>{expect(agreedChoice(2,2,1)).toBe(2);expect(agreedChoice(2,3,1)).toBe(1);expect(agreedChoice(null,2,1)).toBe(1);expect(agreedChoice(0,0,1)).toBe(0);});});
