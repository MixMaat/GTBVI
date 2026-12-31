export interface DownloadFile { path: string; url: string; bytes: number; sha256: string }
export interface DownloadModule { id: string; name: string; description: string; version: string; required: boolean; recommended: boolean; dependencies: string[]; bytes: number; files: DownloadFile[]; localBytes?: number; localFiles?: number; localPaths?: string[]; installed?: boolean }
export interface DownloadManifest { schema: number; appVersion: string; build: string; modules: DownloadModule[] }
export interface Progress { module?: string; file?: string; doneBytes: number; totalBytes: number; doneFiles: number; totalFiles: number }
export type Preset = 'compact' | 'standard' | 'complete' | 'custom';
export function presetIds(manifest: DownloadManifest, preset: Preset): string[] {
  return manifest.modules.filter(m => m.required || preset === 'complete' || (preset === 'standard' && m.recommended)).map(m => m.id);
}
export function dependencyIds(manifest: DownloadManifest, ids: readonly string[]): Set<string> {
  const selected = new Set<string>();
  function include(id: string): void { if (selected.has(id)) return; selected.add(id); manifest.modules.find(m => m.id === id)?.dependencies.forEach(include); }
  manifest.modules.filter(m => m.required).forEach(m => include(m.id));
  for (const id of ids) include(id);
  return selected;
}
export function remainingBytes(manifest: DownloadManifest, ids: readonly string[]): number {
  const selected = dependencyIds(manifest,ids);
  return manifest.modules.filter(m => selected.has(m.id)).reduce((n,m) => n + Math.max(0,m.bytes-(m.localBytes ?? 0)),0);
}
export function updateBytes(current: DownloadManifest, next: DownloadModule): number {
  const old = new Map(current.modules.flatMap(m => m.files.filter(f => m.installed || m.localPaths?.includes(f.path)).map(f => [f.path,f.sha256] as const)));
  return next.files.filter(f => old.get(f.path) !== f.sha256).reduce((n,f) => n+f.bytes,0);
}
export function progressPercent(p: Progress, complete = false): number { return complete ? 100 : Math.min(99, Math.max(0, Math.floor(p.totalBytes ? p.doneBytes/p.totalBytes*100 : 0))); }
export function starsFor(percent: number): number { return Math.min(6, Math.max(0, Math.floor(percent*6/100))); }
export function formatBytes(n: number): string { return n < 1024*1024 ? `${(n/1024).toFixed(0)} kB` : `${(n/1024/1024).toFixed(1)} MB`; }
export function askWorker(worker: ServiceWorker, message: object, progress?: (p: Progress)=>void): Promise<DownloadManifest> {
  return new Promise((resolve,reject) => {
    const channel = new MessageChannel();
    let timer: ReturnType<typeof setTimeout>;
    function close(): void { clearTimeout(timer); channel.port1.close(); }
    function reset(): void { clearTimeout(timer); timer=setTimeout(()=>{close();reject(new Error('Geen antwoord van downloadbeheer. Probeer opnieuw.'));}, 'type' in message && message.type === 'GTBVI_STATUS' ? 10000 : 180000); }
    channel.port1.onmessage = ({data}) => {
      reset();
      if (data.type === 'progress') progress?.(data as Progress);
      else if (data.type === 'error') {close();reject(new Error(data.message));}
      else if (data.type === 'status' || data.type === 'complete') {close();resolve(data.manifest as DownloadManifest);}
    };
    channel.port1.onmessageerror=()=>{close();reject(new Error('Ongeldig antwoord van downloadbeheer.'));};
    reset();
    try { worker.postMessage(message,[channel.port2]); } catch(e) {close();reject(e);}
  });
}
