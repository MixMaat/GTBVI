import type { VaultPhase } from './preview-model';

export type VaultVersusOutcome = 'completed' | 'aborted';

export class VaultVersusModel {
 phase:VaultPhase='warmup'; remaining=30; round=1; opening=50; scores:[number,number]=[0,0];
 outcome:VaultVersusOutcome|null=null;
 constructor(private readonly ftp:[number,number]){}
 get cracker():number{return this.round===1?0:1;}
 /** Manual stop/disconnect is not a completed competitive result. */
 stop():void{if(this.phase!=='finished'){this.outcome='aborted';this.phase='finished';this.remaining=0;}}
 /** Missing data consumes time, never moves the door or earns money. */
 advance(seconds:number):void{this.advanceTime(seconds,null);}
 tick(seconds:number,power:[number,number]):void{
  if(power.some(p=>!Number.isFinite(p)||p<0))return;
  this.advanceTime(seconds,power);
 }
 private advanceTime(seconds:number,power:[number,number]|null):void{
  if(!Number.isFinite(seconds)||seconds<=0)return;
  while(seconds>0&&this.phase!=='finished'){
   const dt=Math.min(seconds,this.remaining); const c=this.cracker,g=1-c;
   if(this.phase==='vault'&&power){
    const rate=(power[c]!/this.ftp[c]!-power[g]!/this.ftp[g]!)*100/75*5;
    const before=this.opening;this.opening=Math.max(0,Math.min(100,before+rate*dt));
    const moving=rate===0?dt:Math.min(dt,Math.abs((this.opening-before)/rate));
    const earned=(before+this.opening)/2*moving+this.opening*(dt-moving);
    this.scores[c]!+=earned;this.scores[g]!+=100*dt-earned;
   }
   this.remaining-=dt;seconds-=dt;
   if(this.remaining<=1e-9){
    if(this.phase==='warmup'){this.phase='countdown';this.remaining=7;}
    else if(this.phase==='countdown'){this.phase='vault';this.remaining=90;}
    else if(this.phase==='vault'){this.phase='recovery';this.remaining=30;}
    else if(this.phase==='recovery'&&this.round===1){this.round=2;this.opening=50;this.phase='vault';this.remaining=90;}
    else {this.outcome='completed';this.phase='finished';this.remaining=0;}
   }
  }
 }
}
