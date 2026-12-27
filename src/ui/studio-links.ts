export function studioLinks(parent: HTMLElement, tab: 'route'|'training'): void {
 const url = `${import.meta.env.BASE_URL}studio.html`;
 const open = document.createElement('button'); open.textContent='Open GTBVI Studio'; open.onclick=()=>window.open(`${url}#${tab}`,'_blank','noopener');
 const download = document.createElement('button'); download.textContent='Download offline editor'; download.onclick=()=>{const a=document.createElement('a');a.href=url;a.download='GTBVI-Studio.html';a.click();};
 parent.append(open,download);
}
