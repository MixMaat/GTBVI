export const SPRINT_RIDERS = ['maya','luna','axel','sofia','kai','victor','dante','dante'] as const;
export type Rival = typeof SPRINT_RIDERS[number];
const strengths = [.85,.90,.95,1,1.05,1.10,1.15,1.25];
// Six five-second segments; normalized so the existing round strength stays unchanged.
const curves: readonly (readonly number[])[] = [
  [1.45,1.20,.85,.75,.85,.90], // Maya: explosive start
  [.80,1.20,.85,1.25,.80,1.10], // Luna: alternating
  [1,1,1,1,1,1], // Axel: diesel
  [.75,.80,.90,1,1.15,1.40], // Sofia: strong finish
  [1,1,1,1,1,1], // Kai: controlled constant pace
  [1.40,1.25,1.05,.85,.75,.70], // Victor: strong opening
  [.80,.85,.90,1,1.10,1.35], // Dante: strong finish
  [1.15,.75,1.35,.90,.70,1.15], // Dante finale: irregular changes
];
export const rivalIndex = (round: number) => Math.max(0, Math.min(7, Math.floor(round || 1)-1));
export const sprintOpponent = (round: number): Rival => SPRINT_RIDERS[rivalIndex(round)]!;
export function rivalFactor(round: number, progress: number): number {
  const i = rivalIndex(round), curve = curves[i]!;
  const phase = Math.min(curve.length-1, Math.max(0, Math.floor(progress*curve.length)));
  return strengths[i]! * curve[phase]! / (curve.reduce((a,b)=>a+b,0)/curve.length);
}
/** Exact average over a progress interval, independent of simulation tick size. */
export function rivalIntervalFactor(round: number, from: number, to: number): number {
  const a = Math.max(0, Math.min(1, from)), b = Math.max(0, Math.min(1, to));
  if (b <= a) return rivalFactor(round, a);
  const n = curves[rivalIndex(round)]!.length;
  let integral = 0;
  for (let i = 0; i < n; i++) {
    const overlap = Math.max(0, Math.min(b, (i+1)/n) - Math.max(a, i/n));
    integral += overlap * rivalFactor(round, (i+.5)/n);
  }
  return integral / (b-a);
}
export const rivalLines: Record<Rival, readonly [string,string,string,string]> = {
  maya: ['Ik vertrek meteen voluit. Klaar?','Die eerste meters zijn mijn specialiteit!','Mooi teruggekomen, respect!','Mijn explosieve start gaf de doorslag.'],
  luna: ['Mijn tempo? Dat mag je raden.','Even terug, dan weer versnellen!','Je las mijn versnellingen goed.','Mijn tempowisselingen waren je te snel.'],
  axel: ['Ik ben een diesel. Dertig seconden hetzelfde tempo.','Gewoon blijven malen.','Sterk, je hield meer druk dan ik.','Constante kracht wint.'],
  sofia: ['Bewaar iets voor de laatste meters.','Mijn beste meters komen nog.','Je hield zelfs mijn eindsprint tegen!','Mijn eindsprint maakte het verschil.'],
  kai: ['Elke trap telt. Ik houd mijn ritme.','Geen verspilde energie.','Knap, je tempo was beter.','Beheersing tot aan de streep.'],
  victor: ['Ik zet meteen de druk erop.','Probeer mijn voorsprong maar dicht te rijden.','Je kwam sterk terug.','Mijn opening was genoeg.'],
  dante: ['Wacht maar op mijn laatste versnelling.','Ik heb nog iets over voor de finish.','Deze keer dan.','Ik zei toch dat ik zou winnen.'],
};
const finaleLines = ['Finale. Deze keer krijg je geen vast ritme.','Raad maar wanneer ik weer versnel.','Je hebt zelfs mijn finale overleefd.','Mijn tempowisselingen maakten het verschil.'] as const;
export function rivalDialogue(round: number) { return round === 8 ? finaleLines : rivalLines[sprintOpponent(round)]; }
