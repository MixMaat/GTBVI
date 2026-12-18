export const PRIJZEN = [1000,1200,1400,1600,1800,2000,2200,3000] as const;
export const dollars = (n: number): string => '$' + Math.round(n).toLocaleString('de-DE');
export function prijzen(n: number, a: number, b: number) {
  const prijs = PRIJZEN[n-1]!;
  const afstand = Math.round(a*1000)/1000, tegenAfstand = Math.round(b*1000)/1000;
  const max = Math.max(afstand, tegenAfstand);
  const achterstand = max ? 100*Math.abs(afstand-tegenAfstand)/max : 0;
  const winnaar = afstand === tegenAfstand ? 'gelijk' : afstand > tegenAfstand ? 'jij' : 'tegenstander';
  const laag = Math.round(prijs*0.8*Math.max(0,1-achterstand/20));
  return { afstand, tegenAfstand, achterstand, winnaar, score: !max ? 0 : winnaar === 'jij' ? prijs : laag, tegen: !max ? 0 : winnaar === 'tegenstander' ? prijs : laag };
}
