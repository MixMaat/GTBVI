export function studioLinks(parent: HTMLElement, tab: 'map'|'route'|'training', includeOffline = true): void {
 const base = import.meta.env.BASE_URL;
 const open = document.createElement('button'); open.textContent='Open / installeer GTBVI Studio'; open.onclick=()=>window.open(`${base}studio/#${tab}`,'_blank','noopener');
 const download = document.createElement('button'); download.textContent='Download offline editor'; download.onclick=()=>{const a=document.createElement('a');a.href=`${base}studio.html`;a.download='GTBVI-Studio.html';a.click();};
 parent.append(open); if (includeOffline) parent.append(download);
}
