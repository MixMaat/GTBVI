import {validateTraining, type Training, type Segment} from './model';
export const rivals = [
 {id:'maya',name:'Maya Cruz',nick:'The Rocket',title:'Rocket Sprints',type:'Explosiviteit en acceleratie',quote:'Laat je benen spreken!',story:'Maya groeide op aan Ocean Drive en begon als baanwielrenster. Haar explosieve start is haar grootste wapen. Ze helpt je sneller te accelereren.',cad:105,pattern:[[15,145],[135,50]]},
 {id:'luna',name:'Luna Reyes',nick:'The Wildcard',title:'Wild Intervals',type:'Tempowisselingen en herstel',quote:'Een vast tempo is zo saai!',story:'Luna komt uit de wereld van criteriums. Ze rijdt op gevoel en houdt van onverwachte versnellingen. Bij haar leer je telkens opnieuw vermogen leveren.',cad:95,pattern:[[30,125],[30,60],[60,110],[90,55],[120,90],[120,50]]},
 {id:'axel',name:'Axel Stone',nick:'The Diesel',title:'Diesel Engine',type:'Duurvermogen en sweet spot',quote:'Gewoon blijven malen.',story:'Axel is een voormalige langeafstandswielrenner. Zijn kracht is langdurig een stevig vermogen vasthouden. Hij leert je een sterke motor opbouwen.',cad:90,pattern:[[600,88],[240,55]]},
 {id:'sofia',name:'Sofia Vega',nick:'The Finisher',title:'Strong Finish',type:'Pacing en progressieve intervallen',quote:'Bewaar iets voor het einde.',story:'Sofia is een ervaren wedstrijdrenster met uitstekend gevoel voor pacing. Ze leert je energie verdelen en sterk finishen.',cad:95,pattern:[[180,80],[120,95],[60,110],[30,130],[210,55]]},
 {id:'kai',name:'Kai Tanaka',nick:'The Machine',title:'Perfect Rhythm',type:'Cadans en efficientie',quote:'Elke trap telt.',story:'Kai benadert wielrennen als een wetenschap. Hij analyseert iedere inspanning en is gespecialiseerd in tijdritten en cadansbeheersing.',cad:90,pattern:[[180,88],[180,88],[180,88],[180,55]]},
 {id:'victor',name:'Victor Kane',nick:'The Beast',title:'Raw Power',type:'Kracht en vermogen',quote:'Laat zien wat je hebt!',story:'Victor komt uit de krachtsport. Zijn trainingen combineren gecontroleerde krachtinspanningen met korte intensieve vermogensblokken.',cad:65,pattern:[[180,85],[120,55],[30,130],[90,55]]},
 {id:'dante',name:'Dante Knox',nick:'The King',title:'King of Vice City',type:'VO2max en allround prestaties',quote:'Bewijs dat je hier thuishoort.',story:'Dante is de regerend kampioen van de underground wielerscene. Hij beheerst meerdere disciplines en daagt je uit onder vermoeidheid te presteren.',cad:100,pattern:[[180,115],[180,55],[120,100],[120,55],[15,145],[105,55]]}
] as const;
export type RivalCoach=typeof rivals[number]['id'];
export const levels=['Makkelijk','Normaal','Moeilijk','Extreem'] as const;
export function durations(id:RivalCoach):number[]{return ['axel','sofia','kai'].includes(id)?[20,30,45,60,90]:[20,30,45,60];}
export function rivalTraining(id:RivalCoach,minutes:number,level:number):Training {
 const r=rivals.find(x=>x.id===id); if(!r||!durations(id).includes(minutes)||!Number.isInteger(level)||level<0||level>3)throw Error('Ongeldige trainingskeuze');
 const warm=minutes===20?300:minutes===30?420:600, cool=300;
 let remaining=minutes*60-warm-cool; const segments:Segment[]=[];
 const add=(seconds:number,target:number)=>segments.push({mode:'erg',seconds,target});
 add(warm/2,50);add(warm/2,65);
 const pattern=r.pattern.map(([s,p])=>({seconds:p<=60?Math.round(s*[1.2,1,.9,.8][level]!):s,target:p<=60?p:Math.min(150,Math.round(p*[.85,1,1.05,1.1][level]!))}));
 const cycle=pattern.reduce((a,b)=>a+b.seconds,0);
 while(remaining>=cycle && segments.length+pattern.length<99){for(const b of pattern)add(b.seconds,b.target);remaining-=cycle;}
 if(remaining>=120 && segments.length===2){
   if(id==='axel'||id==='kai'){add(remaining-60,pattern[0]!.target);add(60,55);remaining=0;}
   else {for(const b of pattern){if(remaining<b.seconds+60)break;add(b.seconds,b.target);remaining-=b.seconds;}}
 }
 // Keep complete short intervals; fill remaining time with controlled aerobic work.
 if(remaining>=10)add(remaining,65);else if(remaining>0)segments[segments.length-1]!.seconds+=remaining;
 add(cool,45);return validateTraining({name:`${r.title} - ${levels[level]} - ${minutes} min`,segments});
}
export function coachCadence(id:RivalCoach,target:number,index:number):number {if(target<=60)return 75;if(id==='kai')return [80,90,100][Math.max(0,index-2)%3]!;if(id==='victor'&&target>100)return 100;return rivals.find(r=>r.id===id)!.cad;}
