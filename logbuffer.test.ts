import { describe, it, expect } from 'vitest';
import { LogBuffer } from '../../src/services/logbuffer';

describe('logboek', () => {
  it('bewaart de laatste 300 regels en gooit de oudste weg', () => {
    const b = new LogBuffer(300);
    for (let i = 0; i < 350; i++) b.push('info', `regel ${i}`);
    expect(b.size).toBe(300);
    expect(b.tail(1)[0]!.msg).toBe('regel 349');
  });

  it('tekst bevat een kop, tijdstip, niveau en de melding', () => {
    const b = new LogBuffer(10, () => new Date('2026-12-08T10:00:05Z'));
    b.push('error', 'trainer weigerde opdracht');
    const txt = b.text();
    expect(txt).toContain('GTB VI v2 logboek');
    expect(txt).toContain('10:00:05 [error] trainer weigerde opdracht');
  });

  it('bevat geen persoonsgegevens zelf: de buffer voegt niets toe, alleen wat binnenkomt', () => {
    const b = new LogBuffer(10);
    b.push('info', 'trainer verbonden (KICKR CORE 2)');
    expect(b.text().split('\n').length).toBe(2);
  });

  it('tail geeft standaard de laatste 10 regels', () => {
    const b = new LogBuffer(100);
    for (let i = 0; i < 30; i++) b.push('info', `r${i}`);
    expect(b.tail().length).toBe(10);
    expect(b.tail()[9]!.msg).toBe('r29');
  });
});
