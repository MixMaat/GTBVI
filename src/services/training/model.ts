export type Segment = { mode: 'erg' | 'sim'; seconds: number; target: number };
export type Training = { name: string; segments: Segment[]; preferredEnvironment?: string };
export function validateTraining(t: Training): Training {
 if (!t.name.trim() || t.name.length > 100 || !t.segments.length || t.segments.length > 100) throw Error('Geef een naam en 1–100 segmenten op.');
 let total=0;
 for(const s of t.segments){if(!Number.isInteger(s.seconds)||s.seconds<10||s.seconds>3600||!Number.isFinite(s.target)|| (s.mode==='erg' ? s.target<20||s.target>150 : s.mode==='sim' ? s.target< -10||s.target>15 : true))throw Error('Ongeldig segment: 10–3600 s, ERG 20–150% FTP, SIM −10 tot 15%.');total+=s.seconds;}
 if(total>14400)throw Error('Maximaal vier uur.');return {name:t.name.trim(),segments:t.segments.map(s=>({...s})),...(['ocean-drive','skyline','underground','sunset-villa','philips-stadion','stal','custom','az-stadion','colosseum','eiffel'].includes(t.preferredEnvironment??'')?{preferredEnvironment:t.preferredEnvironment!}:{})};
}
export function segmentAt(t: Training, elapsed:number): number {let end=0;for(let i=0;i<t.segments.length;i++){end+=t.segments[i]!.seconds;if(elapsed<end)return i;}return -1;}
