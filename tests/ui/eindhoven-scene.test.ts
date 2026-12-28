import { afterEach, expect, it, vi } from 'vitest';
import { drawEindhoven } from '../../src/ui/eindhoven-scene';
import { environmentPicker, trainingEnvironmentPicker } from '../../src/ui/environment-picker';
import { sceneryPreference, setSceneryPreference } from '../../src/ui/scenery-627';
import { trainingLocation, setTrainingLocation } from '../../src/ui/training-scene';

const selected = (parent: HTMLElement, id: string) => parent.querySelector<HTMLButtonElement>(`[data-environment="${id}"]`)!;
afterEach(() => { vi.unstubAllGlobals(); setSceneryPreference('sprint8','vice-city'); setSceneryPreference('ftp-test','vice-city'); setTrainingLocation('ocean-drive'); });
it('kiest de omgeving per spel via een tegel en onthoudt het stadion voor trainingen', () => {
  const sprint = environmentPicker('sprint8'), ftp = environmentPicker('ftp-test');
  selected(sprint,'eindhoven').click();
  expect(sceneryPreference('sprint8')).toBe('eindhoven');
  expect(selected(sprint,'eindhoven').getAttribute('aria-pressed')).toBe('true');
  expect(sceneryPreference('ftp-test')).toBe('vice-city');
  selected(ftp,'eindhoven').click();
  expect(sceneryPreference('ftp-test')).toBe('eindhoven');
  const training = trainingEnvironmentPicker();
  selected(training,'philips-stadion').click();
  expect(trainingLocation()).toBe('philips-stadion');
  expect(selected(training,'philips-stadion').querySelector('img')?.src).toContain('training-philips-stadion.webp');
});
it('tekent PSV-publiek alleen in de Sprint 8-variant van Eindhoven', () => {
  class ReadyImage { src = ''; complete = true; naturalWidth = 1600; naturalHeight = 533; }
  vi.stubGlobal('Image',ReadyImage);
  const sources: string[] = [];
  const g = {save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(){},drawImage(im: ReadyImage){sources.push(im.src);}} as unknown as CanvasRenderingContext2D;
  expect(drawEindhoven(g,1280,720,310,560,0,false)).toBe(true);
  expect(sources.some(s=>s.includes('eindhoven-psv-crowd'))).toBe(false);
  expect(sources.some(s=>s.includes('eindhoven-buildings-01'))).toBe(true);
  sources.length=0;
  expect(drawEindhoven(g,1280,720,310,560,0,true)).toBe(true);
  expect(sources.some(s=>s.includes('eindhoven-psv-crowd'))).toBe(true);
  expect(sources.some(s=>s.includes('vice-city'))).toBe(false);
});
