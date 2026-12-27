import { VaultPowerModel } from './power-model';
import { cadenceSettings } from './cadence-model';
import type { VaultDifficulty } from './preview-model';
export class VaultCombinationModel extends VaultPowerModel {
  code:number[]=[]; step=0; progress=0; averageCadence=0;
  private roundSeen=0;
  private codeDifficulty:VaultDifficulty|null=null;
  private cadenceSamples:{rpm:number;seconds:number}[]=[];
  private correct=false;
  constructor(ftp:number,private readonly random:()=>number=Math.random){super(ftp);}
  private ensureCode(difficulty:VaultDifficulty):void {
    if(this.roundSeen===this.round&&this.codeDifficulty===difficulty)return;
    this.roundSeen=this.round;this.codeDifficulty=difficulty;this.cadenceSamples=[];this.step=0;this.progress=0;this.code=[];
    const s=cadenceSettings[difficulty];
    for(let i=0;i<s.steps;i++){const options=Array.from({length:Math.floor((s.max-s.min)/5)+1},(_,j)=>s.min+j*5).filter(v=>v!==this.code[i-1]);this.code.push(options[Math.min(options.length-1,Math.floor(this.random()*options.length))]??s.min);}
  }
  /** Expose the first actual target during warmup; it never counts towards the code. */
  override advance(seconds:number):void {
    super.advance(seconds);
    if(this.phase==='warmup'||this.phase==='countdown')this.ensureCode(this.phase==='warmup'?this.next:this.difficulty);
  }
  get target():number|null{if(this.roundSeen!==this.round)return null;return this.code[Math.min(this.step,this.code.length-1)]??null;}
  protected override openingLimit():number {const s=cadenceSettings[this.difficulty];return 100*(this.step+this.progress/s.hold)/s.steps;}
  protected override cadenceFactor():number{return this.correct?1:.3;}
  override tick(seconds:number,watts:number|null,rpm:number|null=null):void {
    if(!Number.isFinite(seconds)||seconds<=0||this.phase==='finished')return;
    if(rpm===null||!Number.isFinite(rpm)||watts===null||!Number.isFinite(watts)){this.cadenceSamples=[];super.tick(seconds,null);return;}
    if(this.phase==='vault'){
      const s=cadenceSettings[this.difficulty];
      this.ensureCode(this.difficulty);
      const dt=Math.min(seconds,this.remaining);this.cadenceSamples.push({rpm,seconds:dt});let total=this.cadenceSamples.reduce((a,b)=>a+b.seconds,0);
      while(total>3&&this.cadenceSamples.length){const first=this.cadenceSamples[0]!;const cut=Math.min(first.seconds,total-3);first.seconds-=cut;total-=cut;if(first.seconds<=1e-9)this.cadenceSamples.shift();}
      this.averageCadence=this.cadenceSamples.reduce((a,b)=>a+b.rpm*b.seconds,0)/Math.max(total,1e-9);
      this.correct=Math.abs(this.averageCadence-(this.target??0))<=s.tolerance;
      if(this.step<s.steps){this.progress=Math.max(0,Math.min(s.hold,this.progress+(this.correct?dt:-dt*.5)));if(this.progress>=s.hold-1e-9){this.step++;this.progress=0;}}
    }
    super.tick(seconds,watts);
  }
}
