import { VaultPreviewModel, type VaultDifficulty } from './preview-model';
export const powerBands = [[50,70],[70,80],[86,94],[102,108]] as const;
export const openingTimes = [15,20,25,30] as const;
export const earningRates = [50,100,175,300] as const;
export class VaultPowerModel extends VaultPreviewModel {
  private samples: { watts:number; seconds:number }[]=[];
  private high=0; private low=0; private recovery=0; private latched=false;
  private seenRound=0;
  averagePower=0; earned=0; totalAlarms=0; opened=0; duration=0; energy=0;
  private fullyOpened=false;
  constructor(readonly ftp:number){super();}
  protected openingLimit():number{return 100;}
  protected cadenceFactor():number{return 1;}
  tick(seconds:number, watts:number|null):void {
    if(this.phase==='finished'||!Number.isFinite(seconds)||seconds<=0)return;
    if(watts===null||!Number.isFinite(watts)){this.samples=[];this.high=this.low=this.recovery=0;return;}
    this.duration+=seconds; this.energy+=Math.max(0,watts)*seconds/1000;
    if(this.phase!=='vault'){this.advance(seconds);return;}
    if(this.seenRound!==this.round){this.seenRound=this.round;this.samples=[];this.high=this.low=this.recovery=0;this.latched=false;this.fullyOpened=false;}
    const dt=Math.min(seconds,this.remaining); this.samples.push({watts:Math.max(0,watts),seconds:dt});
    let total=this.samples.reduce((a,s)=>a+s.seconds,0);
    while(total>3&&this.samples.length){const first=this.samples[0]!;const cut=Math.min(first.seconds,total-3);first.seconds-=cut;total-=cut;if(first.seconds<=1e-9)this.samples.shift();}
    this.averagePower=this.samples.reduce((a,s)=>a+s.watts*s.seconds,0)/Math.max(total,1e-9);
    const [min,max]=powerBands[this.difficulty];const pct=100*this.averagePower/Math.max(1,this.ftp);const speed=100/openingTimes[this.difficulty];
    let factor=0;
    if(pct>max){this.high+=dt;this.low=this.recovery=0;if(!this.latched&&this.high>=2-1e-9){this.latched=true;this.alarms++;this.totalAlarms++;if(this.alarms===3){this.close();return;}this.remaining=Math.max(0,this.remaining-(this.alarms===1?5:10));}}
    else {this.high=0;if(pct>=min){this.recovery+=dt;if(this.recovery>=2-1e-9)this.latched=false;this.low=0;factor=1;this.opening=Math.min(100,this.opening+speed*dt*this.cadenceFactor());}else{this.recovery=0;const deficit=min-pct;factor=deficit<=10?.7:deficit<=20?.3:0;this.opening=Math.max(0,this.opening-speed*(factor===.7?.5:1)*dt);this.low=factor===0?this.low+dt:0;if(this.low>=5-1e-9){this.close();return;}}}
    this.opening=Math.min(this.opening,this.openingLimit());
    factor*=this.cadenceFactor();
    if(this.opening>=100&&!this.fullyOpened){this.fullyOpened=true;this.opened++;}
    this.earned+=earningRates[this.difficulty]*this.opening/100*factor*dt;this.money=Math.floor(this.earned);this.advance(dt);
  }
  band(difficulty:VaultDifficulty=this.difficulty):string{return powerBands[difficulty].map(p=>Math.round(p*this.ftp/100)).join('–');}
}
