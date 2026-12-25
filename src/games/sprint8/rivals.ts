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
  maya: ['Rustig opbouwen, laat zien wat je kunt.','Mooi tempo, blijf technisch rijden.','Goed gereden, die was voor jou.','Volgende ronde weer een kans.'],
  luna: ['Ik houd mijn tempo vast.','Constante kracht wint.','Netjes, je hield het vol.','Mijn tempo bleef overeind.'],
  axel: ['Probeer mijn start maar bij te houden!','Die eerste meters zijn van mij.','Je hebt me ingehaald, knap.','Explosiviteit, daar draait het om.'],
  sofia: ['Raad maar wanneer ik versnel.','Verrassing! Nog een versnelling.','Daar had ik niet op gerekend.','Je zag die versnelling niet aankomen.'],
  kai: ['Bewaar wat voor de finish.','De finish komt dichterbij...','Sterk slot, respect!','Mijn eindsprint maakte het verschil.'],
  victor: ['Dertig seconden druk, geen rust.','Blijf doorgaan als je kunt.','Jij hield het tempo beter vast.','Krachtig tot aan de streep.'],
  dante: ['Nu begint het echte werk.','Je bent nog lang niet van me af!!','Deze keer dan.','Ik zei toch dat ik zou winnen.'],
};
