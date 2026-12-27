const prefix = 'gtb-studio-inbox-v1:';
export function studioInbox(kind: 'route'|'training'): {key:string; id:string; text:string}[] {
 const result: {key:string; id:string; text:string}[] = [];
 try { for (let i=0;i<localStorage.length;i++) { const key=localStorage.key(i); if (!key?.startsWith(prefix+kind+':')) continue; const text=localStorage.getItem(key); if(text) result.push({key,id:key.slice(prefix.length+kind.length+1),text}); } } catch { /* storage unavailable */ }
 return result;
}
