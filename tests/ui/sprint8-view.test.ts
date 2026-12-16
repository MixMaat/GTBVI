import { describe, expect, it, vi } from 'vitest';
import { createSprint8View } from '../../src/ui/sprint8-view';

describe('Sprint 8 racescherm', () => {
  it('toont direct na Start de racescène met een geïnitialiseerd canvas', () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => null);
    const onStart = vi.fn();
    const view = createSprint8View({ ftp: 250, onStart });
    document.body.append(view.el);

    const start = [...view.el.querySelectorAll('button')].find((button) => button.textContent?.includes('START'));
    expect(start).toBeDefined();
    start!.click();

    const race = view.el.querySelector<HTMLElement>('.s8-race');
    const canvas = view.el.querySelector<HTMLCanvasElement>('.s8-scene');
    expect(race?.hidden).toBe(false);
    expect(canvas?.width).toBe(1280);
    expect(canvas?.height).toBe(720);
    expect(onStart).toHaveBeenCalledOnce();

    view.dispose();
    view.el.remove();
    getContext.mockRestore();
  });
});
