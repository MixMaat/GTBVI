import { afterEach, expect, it, vi } from 'vitest';
import { drawEindhoven } from '../../src/ui/eindhoven-scene';
import { environmentPicker, trainingEnvironmentPicker } from '../../src/ui/environment-picker';
import { sceneryPreference, setSceneryPreference } from '../../src/ui/scenery-627';
import { trainingLocation, setTrainingLocation } from '../../src/ui/training-scene';

const selected = (parent: HTMLElement, id: string) => parent.querySelector<HTMLButtonElement>(`[data-environment="${id}"]`)!;
afterEach(() => { vi.unstubAllGlobals(); setSceneryPreference('sprint8','vice-city'); setSceneryPreference('ftp-test','vice-city'); setSceneryPreference('route','vice-city'); setTrainingLocation('ocean-drive'); });
it('biedt uitgebreide previewtegels in Sprint 8, Eigen Route en FTP; bewaart onafhankelijke keuzes', () => {
  const sprint = environmentPicker('sprint8'), ftp = environmentPicker('ftp-test'), route = environmentPicker('route');
  for (const picker of [sprint,ftp,route]) {
    expect([...picker.querySelectorAll<HTMLButtonElement>('.gtb-environment-tile')].map(b=>b.dataset.environment)).toEqual(['vice-city','ocean-drive','suburbia','eindhoven','philips-stadion','holland','alkmaar','az-stadion','italy','france',...(picker===sprint?['colosseum','roubaix']:[])]);
    expect(selected(picker,'philips-stadion').querySelector('img')?.src).toContain(picker===sprint?'philips-stadion-preview.webp':'philips-stadion-quiet-preview.webp');
  }
  expect(selected(sprint,'eindhoven').querySelector('img')?.src).toContain('eindhoven-psv-preview.webp');
  expect(selected(ftp,'eindhoven').querySelector('img')?.src).toContain('eindhoven-preview.webp');
  expect(selected(route,'eindhoven').querySelector('img')?.src).toContain('eindhoven-preview.webp');
  selected(sprint,'eindhoven').click();
  expect(sceneryPreference('sprint8')).toBe('eindhoven');
  selected(sprint,'philips-stadion').click();
  expect(sceneryPreference('sprint8')).toBe('philips-stadion');
  expect(selected(sprint,'philips-stadion').getAttribute('aria-pressed')).toBe('true');
  expect(selected(sprint,'eindhoven').getAttribute('aria-pressed')).toBe('false');
  expect(sceneryPreference('ftp-test')).toBe('vice-city');
  expect(sceneryPreference('route')).toBe('vice-city');
  selected(ftp,'philips-stadion').click();
  selected(route,'philips-stadion').click();
  expect(sceneryPreference('ftp-test')).toBe('philips-stadion');
  expect(sceneryPreference('route')).toBe('philips-stadion');
  selected(sprint,'eindhoven').click();
  expect(sceneryPreference('sprint8')).toBe('eindhoven');
  expect(sceneryPreference('ftp-test')).toBe('philips-stadion');
  expect(sceneryPreference('route')).toBe('philips-stadion');
  const training = trainingEnvironmentPicker();
  expect(training.querySelectorAll('.gtb-environment-tile')).toHaveLength(10);
  selected(training,'philips-stadion').click();
  expect(trainingLocation()).toBe('philips-stadion');
  expect(selected(training,'philips-stadion').querySelector('img')?.src).toContain('training-philips-stadion.webp');
});
it('behoudt de bestaande Eindhoven-renderer en zijn optionele PSV-publiek', () => {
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
