import { describe, it, expect } from 'vitest';
import { riderId, riderIds, riderLabel, riderSheet, riderBadge, riderSheets, sprintRivalRiderId } from '../../src/ui/rider-choice';
import { apply, newRoom } from '../../src/services/multiplayer/lobby';
import { normalizeRiderId, validRiderId, MAX_RIDER_ID_LENGTH } from '../../src/services/multiplayer/rider-id';
import { matchDownloadSelection } from '../../src/ui/multiplayer-download-check';

describe('rider choice', () => {
  it('preserves current civilian appearances in one registry; police is role-only', () => {
    expect(riderIds).toEqual(expect.arrayContaining(['player','maya','axel','dante','kai','luna','sofia','victor','fugitive','psv-male','psv-female','az-female']));
    expect(riderId('police')).toBe('player');
    expect(riderId('constructor')).toBe('player');
    expect(riderId('__proto__')).toBe('player');
    for (const id of riderIds) {
      expect(validRiderId(id)).toBe(true);
      expect(riderId(id)).toBe(id);
      expect(riderSheet(id)).toBe(riderSheets[id]);
      expect(riderLabel(id)).not.toBe('');
    }
  });
  it('keeps PSV and AZ as distinct selectable appearances', () => {
    expect(riderLabel('az-female')).toBe('AZ-wielrenster');
    expect(riderSheet('az-female')).toContain('cyclist-az-female-pedals.webp');
    expect(riderSheet('psv-male')).toContain('cyclist-psv-male-pedals.webp');
    expect(riderSheet('psv-female')).toContain('cyclist-psv-female-pedals.webp');
    expect(riderBadge('az-female').style.backgroundImage).toContain('cyclist-az-female-pedals.webp');
  });
  it('stores current and future cosmetic IDs on create and join', () => {
    const r=apply(newRoom('ABC123','a','sprint8'),'a',{type:'create',name:'A',ftp:200,rider:'psv-male'},0);
    expect(r.players[0]?.rider).toBe('psv-male');
    for (const rider of ['psv-female','az-female','feyenoord-female','police']) {
      expect(apply(r,'b',{type:'join',name:'B',ftp:200,rider},0).players[1]?.rider).toBe(rider);
    }
    for (const rider of ['az-female','feyenoord-female']) {
      expect(apply(newRoom('ABC123','a','sprint8'),'a',{type:'create',name:'A',ftp:200,rider},0).players[0]?.rider).toBe(rider);
    }
  });
  it('does not turn a future or unknown ID into an asset URL or privileged police sprite', () => {
    for (const rider of ['feyenoord-female','police','police-dsi','constructor','__proto__','https://example.test/a.webp','../police']) {
      expect(riderId(rider)).toBe('player');
      expect(riderSheet(rider)).toBe(riderSheet('player'));
      expect(sprintRivalRiderId(rider)).toBe('player');
    }
    expect(sprintRivalRiderId(undefined)).toBe('maya');
    expect(sprintRivalRiderId('')).toBe('maya');
    expect(sprintRivalRiderId('az-female')).toBe('az-female');
  });
  it('validates bounded lowercase ASCII cosmetic IDs consistently', () => {
    for (const value of ['a','x1','club-2-female','a'.repeat(MAX_RIDER_ID_LENGTH)]) {
      expect(validRiderId(value)).toBe(true);
      expect(normalizeRiderId(value)).toBe(value);
    }
    for (const value of [undefined,null,123,{},[],true,'','AZ-female','-a','1a','a-','a--b','a b','a\n','a\r','a/b','a\\b','../a','a_b','é','a'.repeat(MAX_RIDER_ID_LENGTH+1)]) {
      expect(validRiderId(value)).toBe(false);
      expect(normalizeRiderId(value)).toBe('player');
    }
    const r=apply(newRoom('ABC123','a','sprint8'),'a',{type:'create',name:'A',ftp:200,rider:'../police'},0);
    expect(r.players[0]?.rider).toBe('player');
  });
  it('selects only registered download URLs, including exactly the rendered rival fallback', () => {
    const r=apply(newRoom('ABC123','a','sprint8'),'a',{type:'create',name:'A',ftp:200,rider:'az-female'},0);
    const joined=apply(r,'b',{type:'join',name:'B',ftp:200,rider:'future-rider'},0);
    const selection=JSON.parse(matchDownloadSelection('sprint8',joined,'az-female'));
    expect(selection.riderUrls).toEqual([riderSheet('az-female'),riderSheet('player')].sort());
    delete joined.players[1]!.rider;
    expect(JSON.parse(matchDownloadSelection('sprint8',joined,'az-female')).riderUrls).toEqual(
      [riderSheet('az-female'),riderSheet('player'),riderSheet('maya')].sort());
  });
});
