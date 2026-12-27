import { VaultPreviewModel, type VaultDifficulty } from './preview-model';
import { earningRates } from './power-model';
export const cadenceSettings = [{steps:3,hold:5,tolerance:7,min:70,max:90,erg:50},{steps:3,hold:6,tolerance:5,min:65,max:100,erg:55},{steps:5,hold:7,tolerance:4,min:60,max:110,erg:60},{steps:5,hold:8,tolerance:3,min:55,max:120,erg:65}] as const;
export class VaultCadenceModel extends VaultPreviewModel {
  private samples:{rpm:number;seconds:number}[]=[];
  private seenRound=0;
  private codeDifficulty:VaultDifficulty|null=null;
  private earned=0;
  code:number[]=[]; step=0; progress=0; averageCadence=0; opened=0; totalAlarms=0; energy=0;
  constructor(readonly ftp:number,private readonly random:()=>number=Math.random){super();}
  targetPower():number{return Math.round(this.ftp*cadenceSettings[this.difficulty].erg/100);}
  band(d:VaultDifficulty=this.difficulty):string{const s=cadenceSettings[d];return `${s.min}–${s.max}`;}
  private ensureCode(difficulty:VaultDifficulty):void {
    if(this.seenRound===this.round&&this.codeDifficulty===difficulty)return;
    this.seenRound=this.round;this.codeDifficulty=difficulty;this.samples=[];this.step=0;this.progress=0;this.code=[];
    const s=cadenceSettings[difficulty];
    for(let i=0;i<s.steps;i++){const options=Array.from({length:Math.floor((s.max-s.min)/5)+1},(_,j)=>s.min+j*5).filter(v=>v!==this.code[i-1]);this.code.push(options[Math.min(options.length-1,Math.floor(this.random()*options.length))]??s.min);}
  }
  /** Expose the first actual target during warmup; it never counts towards the code. */
  override advance(seconds:number):void {
    super.advance(seconds);
    if(this.phase==='warmup'||this.phase==='countdown')this.ensureCode(this.phase==='warmup'?this.next:this.difficulty);
  }
  get target():number|null{if(this.seenRound!==this.round)return null;return this.code[Math.min(this.step,this.code.length-1)]??null;}
  tick(seconds:number, watts:number|null,rpm:number|null):void {
    if(this.phase==='finished'||!Number.isFinite(seconds)||seconds<=0)return;
    if(rpm===null||!Number.isFinite(rpm)){this.samples=[];return;}
    this.energy+=Math.max(0,watts??0)*seconds/1000;
    if(this.phase!=='vault'){this.advance(seconds);return;}
    const s=cadenceSettings[this.difficulty];
    this.ensureCode(this.difficulty);
    const dt=Math.min(seconds,this.remaining);this.samples.push({rpm,seconds:dt});let total=this.samples.reduce((a,b)=>a+b.seconds,0);
    while(total>3&&this.samples.length){const first=this.samples[0]!;const cut=Math.min(first.seconds,total-3);first.seconds-=cut;total-=cut;if(first.seconds<=1e-9)this.samples.shift();}
    this.averageCadence=this.samples.reduce((a,b)=>a+b.rpm*b.seconds,0)/Math.max(total,1e-9);
    const correct=Math.abs(this.averageCadence-(this.target??0))<=s.tolerance;
    if(this.step<s.steps){this.progress=Math.max(0,Math.min(s.hold,this.progress+(correct?dt:-dt*.5)));if(this.progress>=s.hold-1e-9){this.step++;this.progress=0;if(this.step===s.steps)this.opened++;}}
    this.opening=100*(this.step+this.progress/s.hold)/s.steps;
    this.earned+=earningRates[this.difficulty]*this.opening/100*(correct?1:.3)*dt;this.money=Math.floor(this.earned);this.advance(dt);
  }
}
