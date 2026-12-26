import type { Router } from '../core/router';
import { gameRules } from './game-rules-data';
import './game-rules.css';
export function rulesButton(router: Router, id: string, label = 'SPELREGELS'): HTMLButtonElement {
  const button = document.createElement('button'); button.type = 'button'; button.className = 'game-rules-button'; button.textContent = label;
  button.onclick = () => {
    const rule = gameRules[id]; if (!rule) return;
    router.push({id: `spelregels:${id}`, mount() {
      const page = document.createElement('section'); page.className = 'screen game-rules-screen';
      const kicker = document.createElement('p'); kicker.className = 'rules-kicker'; kicker.textContent = 'GTBVI / SPELREGELS';
      const title = document.createElement('h2'); title.textContent = rule.title;
      const copy = document.createElement('p'); copy.className = 'rules-copy'; copy.textContent = rule.text;
      const back = document.createElement('button'); back.type = 'button'; back.textContent = '← TERUG'; back.onclick = () => void router.pop();
      page.append(kicker,title,copy,back); return page;
    }, onResume() {}, onLeave() { queueMicrotask(() => button.focus()); }}, undefined);
  }; return button;
}
