// Apply only the reviewed lobby integration to the current local MP-04a source.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const edits = [
  [
    "import { ServerClock, type ServerClockReading } from './server-clock';",
    "import { ServerClock, type ServerClockReading } from './server-clock';\nimport { LobbyRealtime, type LobbyRealtimeOptions } from './lobby-realtime';\nimport { LobbyPoller, lobbyPollDelay } from './lobby-poller';"
  ],
  [
    "  onWatchError: (error: unknown) => void;",
    "  onWatchError: (error: unknown) => void;\n  realtime?: Pick<LobbyRealtimeOptions, 'identify' | 'socketFactory' | 'timers'>;"
  ],
  [
    "  // Temporary polling for lobby only; gameplay will use realtime transport.\n  watch(code: string, listener: (reply: Reply) => void): () => void {\n    const session = this.sessionFor(code);\n    let stopped = false;\n    let timer: ReturnType<typeof setTimeout> | undefined;\n    const poll = async () => {\n      const ticket = session.beginRead();\n      try {\n        if (ticket) {\n          const reply = await this.rpc(code, { type: 'read' });\n          if (!stopped && session.acceptRead(ticket, reply)) {\n            try { listener(reply); } catch (error) { this.options.onWatchError(error); }\n          }\n        }\n      } catch (error) { if (!stopped && ticket && session.isCurrent(ticket)) this.options.onWatchError(error); }\n      finally { if (!stopped) timer = setTimeout(() => void poll(), 1500); }\n    };\n    void poll();\n    return () => { stopped = true; if (timer !== undefined) clearTimeout(timer); };\n  }",
    "  // MP-04b: hints wake the existing validated read path. Gameplay RPCs are unchanged.\n  watch(code: string, listener: (reply: Reply) => void): () => void {\n    const session = this.sessionFor(code);\n    let stopped = false;\n    let readOK = false;\n    let realtime: LobbyRealtime | undefined;\n    const rt = this.options.realtime;\n    const poller = new LobbyPoller(async () => {\n      const ticket = session.beginRead();\n      readOK = false;\n      try {\n        if (ticket) {\n          const reply = await this.rpc(code, { type: 'read' });\n          if (!stopped && session.acceptRead(ticket, reply)) {\n            readOK = reply.room !== null;\n            if (!reply.room) realtime?.stop();\n            try { listener(reply); } catch (error) { this.options.onWatchError(error); }\n          }\n        }\n      } catch (error) { if (!stopped && ticket && session.isCurrent(ticket)) this.options.onWatchError(error); }\n    }, () => lobbyPollDelay(realtime?.proven === true, readOK && session.snapshot()?.phase === 'lobby'), rt?.timers);\n    if (rt) realtime = new LobbyRealtime({\n      url: this.options.url, publicKey: this.options.publicKey, code,\n      accessToken: this.options.accessToken, identify: rt.identify,\n      ...(rt.socketFactory ? { socketFactory: rt.socketFactory } : {}),\n      ...(rt.timers ? { timers: rt.timers } : {}),\n      onHint: () => poller.wake(), onFallback: () => poller.wake(),\n    });\n    poller.start();\n    realtime?.start();\n    return () => { stopped = true; poller.stop(); realtime?.stop(); };\n  }"
  ],
  [
    "return createOnlineLobby(game, onWatchError, { url, publicKey });",
    "return createOnlineLobby(game, onWatchError, { url, publicKey }, true);"
  ],
  [
    "options: IdentityOptions) {",
    "options: IdentityOptions, enableRealtime = false) {"
  ],
  [
    "backend: new SupabaseLobby({ url, publicKey, accessToken, game, onWatchError, fetcher: rpcFetch }),",
    "backend: new SupabaseLobby({ url, publicKey, accessToken, game, onWatchError, fetcher: rpcFetch,\n      ...(enableRealtime ? { realtime: { identify: () => identity.identify() } } : {}) }),"
  ]
];
export function applyEdits(root) {
  const version = JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')).version;
  if (version !== '2.0.1') throw Error('Onverwachte GTBVI-versie: '+version);
  for (const p of ['src/services/multiplayer/lobby-realtime.ts','src/services/multiplayer/lobby-poller.ts','tests/multiplayer/mp04b-lobby-realtime.test.ts'])
    if (!existsSync(resolve(root,p))) throw Error('Ontbrekend bestand: '+p);
  const path = resolve(root,'src/services/multiplayer/online.ts');
  const original = readFileSync(path,'utf8'), eol = original.includes('\r\n')?'\r\n':'\n';
  let src = original.replace(/\r\n/g,'\n');
  if (!src.includes('serverNow(code: string)') || !src.includes('async readMatch(code: string)') || !src.includes('this.observeServerTime(code, reply.now, sentAt, receivedAt)'))
    throw Error('MP-04a/MP-03b integratie ontbreekt; niets aangepast.');
  if (src.includes('// MP-04b:')) {
    if (!edits.every(([,after])=>src.includes(after))) throw Error('MP-04b integratie wijkt af; niets aangepast.');
    return 0;
  }
  for (const [before,after] of edits) {
    if (src.split(before).length !== 2) throw Error('Bronanker ontbreekt of niet uniek: '+before.slice(0,100)+'; niets aangepast.');
    src = src.replace(before,after);
  }
  if (readFileSync(path,'utf8') !== original) throw Error('Bronbestand tussentijds gewijzigd; niets aangepast.');
  try { writeFileSync(path,src.replace(/\n/g,eol),'utf8'); }
  catch(e) {writeFileSync(path,original,'utf8');throw e;}
  return 1;
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {console.log('MP-04b: '+applyEdits(process.cwd())+' bestaande bestanden gewijzigd. Controleer git diff en laat CI testen.');}
  catch(e) {console.error(String(e));process.exitCode=1;}
}
