import { describe, expect, it } from 'vitest';
import { SprintNetworkProbe } from '../../src/services/multiplayer/sprint-network-probe';
import { readFileSync } from 'node:fs';
const sprint = new URL('https://example.test/rest/v1/rpc/gtb_sprint_match_v1');
const lobby = new URL('https://example.test/rest/v1/rpc/gtb_lobby_v1');
const read = { body: JSON.stringify({p_command:{type:'read'}}) };
const leave = { body: JSON.stringify({p_command:{type:'leave'}}) };
function harness() {
  let now = 0;
  const reports: unknown[] = [];
  const probe = new SprintNetworkProbe(() => now, (kind, data) => reports.push({kind,data}));
  return {probe,reports,time: (t: number) => {now=t;}};
}
describe('MP-04d3a passive match measurement', () => {
  it('disabled mode returns the original fetch promise, response and arguments', async () => {
    const {probe,reports}=harness(); probe.begin(false);
    const response=new Response('ok'); const promise=Promise.resolve(response);
    const options={method:'POST'};
    const fetcher: typeof fetch=(input,init)=>{expect(input).toBe(sprint); expect(init).toBe(options); return promise;};
    const wrapped=probe.wrapFetch(fetcher);
    expect(wrapped(sprint,options)).toBe(promise); expect(await promise).toBe(response); expect(reports).toEqual([]);
  });
  it('counts exact RPC fetches, distinguishes reads and leaves bodies/responses intact', async () => {
    const {probe,time}=harness(); const session=probe.begin(true)!;
    const response=new Response('ok'); const fetcher: typeof fetch=async()=>response;
    const wrapped=probe.wrapFetch(fetcher);
    time(1000); expect(await wrapped(sprint)).toBe(response);
    await wrapped(lobby,read); await wrapped(lobby,leave); await wrapped(new URL('https://example.test/auth/v1/token'));
    time(60_000); const s=session.snapshot();
    expect(s.sprint.started).toBe(1); expect(s.sprint.perMinute).toBe(1); expect(s.lobbyRead.started).toBe(1);
    expect(s.sprint.completed).toBe(1); expect(s.sprint.pending).toBe(0);
  });
  it('distinguishes HTTP errors and rejected fetches without swallowing them', async () => {
    const {probe,time}=harness(); const s=probe.begin(true)!;
    const failure=new Error('offline'); const bad=new Response('',{status:503});
    const a=probe.wrapFetch(async()=>{time(1200);return bad;});
    expect(await a(sprint)).toBe(bad);
    const b=probe.wrapFetch(async()=>{time(3400);throw failure;});
    await expect(b(sprint)).rejects.toBe(failure);
    expect(s.snapshot().sprint).toMatchObject({started:2,completed:2,httpErrors:1,transportErrors:1,meanMs:1700,maxMs:2200,slow1000:2,slow2000:1});
  });
  it('uses per-peer telemetry gaps, rejects duplicate or older observations and never reports peer IDs', () => {
    const {probe,time}=harness(); const s=probe.begin(true)!;
    time(100); s.observeTelemetry('secret-a',10000);
    time(200); s.observeTelemetry('secret-b',20000);
    time(300); s.observeTelemetry('secret-a',10000);
    time(400); s.observeTelemetry('secret-a',9999);
    time(1200); s.observeTelemetry('secret-a',11000);
    time(1600); s.observeTelemetry('secret-b',21500);
    time(2000); const snap=s.snapshot();
    expect(snap.telemetry).toEqual({accepted:4,peersSeen:2,firstAfterWatchMs:100,lastSilenceMs:400,maxServerGapMs:1500,maxArrivalGapMs:1400});
    expect(JSON.stringify(snap)).not.toContain('secret');
  });
  it('reports absent telemetry explicitly', () => {
    const {probe,time}=harness(); const s=probe.begin(true)!; time(35_000);
    expect(s.snapshot().telemetry).toMatchObject({accepted:0,peersSeen:0,firstAfterWatchMs:null,lastSilenceMs:35000});
  });
  it('emits at most one progress report per 30s and a single final summary', () => {
    const {probe,time,reports}=harness(); const s=probe.begin(true)!;
    time(29_999); s.observeTelemetry('peer',1); expect(reports).toHaveLength(0);
    time(30_000); s.observeTelemetry('peer',2); s.observeTelemetry('peer',3); expect(reports).toHaveLength(1);
    probe.end(s); probe.end(s); expect(reports).toHaveLength(2); expect(reports[1]).toMatchObject({kind:'summary'});
  });
  it('does not count late responses in another session or resume a stopped session', async () => {
    const {probe,time,reports}=harness(); const old=probe.begin(true)!;
    let finish!: (r: Response)=>void; const wrapped=probe.wrapFetch(()=>new Promise(r=>{finish=r;}));
    const pending=wrapped(sprint); time(100); probe.end(old);
    const current=probe.begin(true)!; finish(new Response()); await pending;
    old.observeTelemetry('peer',2); expect(current.snapshot().sprint.started).toBe(0);
    expect(reports[0]).toMatchObject({kind:'summary',data:{sprint:{started:1,pending:1}}});
  });
  it('ignores a throwing diagnostic logger and preserves fetch results', async () => {
    let now=0; const probe=new SprintNetworkProbe(()=>now,()=>{throw Error('logger');});
    const s=probe.begin(true)!; const response=new Response();
    const wrapped=probe.wrapFetch(async()=>{now=31000;return response;});
    expect(await wrapped(sprint)).toBe(response); expect(s.snapshot().sprint.completed).toBe(1); probe.end(s);
  });
  it('keeps the official status watcher and diagnostic probe connected to adaptive Sprint RPC scheduling', () => {
    const online=readFileSync('src/services/multiplayer/online.ts','utf8');
    const ui=readFileSync('src/ui/multiplayer-sprint.ts','utf8');
    expect(online).toContain('() => MATCH_STATUS_POLL_MS');
    expect(online).toContain('network.observeTelemetry(sample.sender, sample.at)');
    expect(online).toContain('this.options.sprintNetwork?.end(network)');
    // MP-04d3b intentionally replaced the fixed delay. Preserve the normal
    // fallback, the adaptive scheduler and the separate official status poll.
    expect(ui).toContain('let nextDelay = SPRINT_RPC_NORMAL_MS;');
    expect(ui).toContain('nextDelay = rpcPacer.next({');
    expect(ui).toContain('rpcPacer.reset();');
    expect(ui).toContain('if (!stopped) timer=setTimeout(()=>void tick(),nextDelay);');
    expect(ui).toContain('telemetry?.select(b,');
  });
});
