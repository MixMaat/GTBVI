import type { AudioEngine } from '../services/audio/engine';
export function vaultAudio(audio: AudioEngine) {
  const el=document.createElement('div'); el.className='vault-audio';
  const button=(label:string,action:()=>void)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;el.append(b);return b;};
  const start=()=>{audio.init();audio.setPaused(false);audio.startMusic();};
  const mute=button(audio.isMuted?'🔇':'🔊',()=>{start();audio.setMuted(!audio.isMuted);mute.textContent=audio.isMuted?'🔇':'🔊';});mute.setAttribute('aria-label','Geluid aan of uit');
  const radio=document.createElement('span');radio.className='radio';
  const next=button('⏭',()=>{start();audio.nextTrack();radio.textContent='📻 '+audio.radioName;});next.setAttribute('aria-label','Volgende radiozender of nummer');
  const volume=document.createElement('input');volume.type='range';volume.min='0';volume.max='100';volume.value=String(audio.volumeLevel*100);volume.setAttribute('aria-label','Volume');volume.oninput=()=>{start();audio.setVolume(Number(volume.value)/100);};
  el.append(radio,volume);start();radio.textContent='📻 '+audio.radioName;
  let previous=0, round=1, ducked=false, ended=false;
  return {el, update(warm:boolean, alarms:number, currentRound:number, finished:boolean){if(ended)return;if(finished){this.dispose();return;}if(warm!==ducked){ducked=warm;audio.setMusicDucked(warm);}if(currentRound!==round){round=currentRound;previous=0;}if(alarms>previous)audio.playVluchtEffect('sirene');previous=alarms;},dispose(){if(ended)return;ended=true;audio.stopMusic();audio.setMusicDucked(false);mute.disabled=next.disabled=volume.disabled=true;}};
}
