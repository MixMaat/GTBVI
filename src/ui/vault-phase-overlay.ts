import type { VaultPhase } from '../games/vault/preview-model';
// Same lettering and animation classes as the shared GTBVI start countdown.
export function vaultPhaseOverlay(parent: HTMLElement) {
  const overlay=document.createElement('div'); overlay.className='gtb-start-countdown vault-phase-overlay'; overlay.hidden=true; parent.append(overlay);
  return (phase:VaultPhase,remaining:number,result:string)=>{
    const finished=phase==='finished';
    const text=finished?'AFGEROND':phase==='intro'?'GTBVI':phase==='countdown'?(['GTBVI','TBV','BIV','III','II','I','START!'][Math.max(0,Math.min(6,7-Math.ceil(remaining)))]!):'';
    overlay.hidden=!text;
    if(overlay.dataset.phaseText===text&&overlay.dataset.result===(finished?result:''))return;
    overlay.dataset.phaseText=text;overlay.dataset.result=finished?result:'';
    const heading=document.createElement('div');heading.className='vault-phase-title';
    for(const c of text){const span=document.createElement('span');span.className=finished||text==='START!'?'cstart':'GTB'.includes(c)?'cgtb':'civ';span.textContent=c;heading.append(span);}
    overlay.replaceChildren(heading);
    if(finished){const detail=document.createElement('div');detail.className='vault-result-detail';detail.textContent=result;overlay.append(detail);}
  };
}
