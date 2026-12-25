import { describe, it, expect } from 'vitest';
import { dialogueEmoji, vluchtDialogue } from '../../src/ui/dialogue-profiles';
import { S8_WELKOM, S8_WELKOM_DELEN } from '../../src/games/sprint8/data';
describe('dialoogstijlen', () => {
  it('behoudt de volledige introductie in twee delen', () => {
    expect(S8_WELKOM_DELEN.join(' ')).toBe(S8_WELKOM);
    expect(S8_WELKOM_DELEN.every(s => s.length > 0)).toBe(true);
  });
  it('gebruikt centrale profielen en behoudt eindmeldingen', () => {
    expect(dialogueEmoji('maya')).toBe('👩🏻');
    expect(vluchtDialogue('Een tweede politiefietser sluit aan.')).toBe('👮 Een tweede politiefietser sluit aan.');
    expect(vluchtDialogue('Centrale: nieuwe melding')).toBe('👮 Centrale: nieuwe melding');
    expect(vluchtDialogue('BUSTED!')).toBe('BUSTED!');
    expect(vluchtDialogue('')).toBe('');
  });
});
