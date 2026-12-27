// A5: dependency-light smoke tests of the real TS modules. Run: node tests/a5-smoke.cjs
// With TypeScript installed globally only, NODE_PATH=$(npm root -g) node tests/a5-smoke.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
// Compile source in memory; no browser, BLE device or IndexedDB implementation required.
Module._extensions['.ts'] = (module, filename) => {
  const out = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText;
  module._compile(out, filename);
};
const load = name => require(path.resolve(__dirname, '../src', name));
const {GameSession} = load('core/session.ts');
const {ManualClock} = load('core/clock.ts');
const {VaultCadenceModel} = load('games/vault/cadence-model.ts');
const {VaultCombinationModel} = load('games/vault/combination-model.ts');
const {addRideMetrics, withoutFinalAwards, resultStatus, resultRows, metricText, vaultSample} = load('ui/ride-result.ts');
const {saveRide} = load('services/storage/rides.ts');
const {trainingModule} = load('services/training/module.ts');
const {createRouteRideModule} = load('services/routes/ritmodule.ts');
const frame={power:180,cadence:85,speed:30,heartRate:140};
let passed=0;
async function test(name, fn) { await fn(); console.log('PASS '+name); passed++; }
function makeLease(){ return {active:true,setTargetPower(){},setSimulation(){},touch(){},release(){this.active=false;}}; }
function setup(module, params={}) {
  const clock=new ManualClock(100000); let releases=0;
  const device={snapshot:()=>frame,touch(){},onDisconnect:()=>()=>{},requestControl:()=>makeLease(),releaseOwner(){releases++;}};
  const session=new GameSession({device,clock,log(){},sessionId:'a5-test'});
  session.open(module,params);session.beginCountdown(clock.now());session.tick();
  return {session,advance(s){for(let i=0;i<s*2;i++){clock.advance(500);session.tick();}},releases:()=>releases};
}
(async()=>{
  for(const [name,C] of [['cadans',VaultCadenceModel],['combinatie',VaultCombinationModel]]) {
    await test('Kluis '+name+' toont dezelfde doelcadans in warming-up en eerste stap',()=>{
      const model=new C(200,()=>.4);model.tick(3,150,85);
      assert.equal(model.phase,'warmup');assert.ok(model.target>=65);const target=model.target;
      for(let i=0;i<30;i++)model.tick(1,150,target);
      assert.equal(model.phase,'countdown');assert.equal(model.target,target);assert.equal(model.progress,0);assert.equal(model.step,0);
      for(let i=0;i<7;i++)model.tick(1,150,target);
      assert.equal(model.phase,'vault');assert.equal(model.target,target);assert.equal(model.opening,0);assert.equal(model.money,0);
      model.tick(1,150,target);assert.equal(model.progress,1);
    });
    await test('Kluis '+name+' wisselt code bij keuze andere moeilijkheid',()=>{
      const model=new C(200,()=>0);model.select(3);model.tick(3,150,85);
      assert.equal(model.target,55);assert.equal(model.code.length,5);
      model.advance(30);assert.equal(model.difficulty,3);assert.equal(model.target,55);
    });
  }
  for(const name of ['sprint8','ftp-test','vluchten','speed','achtervolging','free-ride']){
    await test(name+' Stop levert werkelijke tijd op en geeft lease eenmaal vrij',()=>{
      const imported=load('games/'+name+'/game.ts');const module=imported.default??imported.freeRideModule;
      const t=setup(module,{ftp:200,kg:75});t.advance(15);
      const result=t.session.finish('user');assert.ok(result);assert.equal(result.gameId,name);assert.ok(result.durationS>=10);assert.ok(result.samples.length>0);
      const partial=withoutFinalAwards(result);assert.ok(partial.partial);assert.ok(!partial.metrics.some(m=>['ftp','score','geld','titel','uitkomst'].includes(m.name.toLowerCase())));
      assert.equal(t.session.state,'closed');assert.equal(t.session.finish('user'),result);assert.equal(t.releases(),1);
      if(name==='ftp-test')assert.equal(result.metrics.find(m=>m.name==='laatste stap').value,0);
    });
  }
  await test('Eigen Route bewaart werkelijk gereden voortgang en geschatte stijging',()=>{
    const route={id:'a',name:'A5',bron:'gpx',fileName:null,distanceM:2000,ascentM:100,descentM:0,profile:{d:[0,2000],e:[0,100]},geo:null,maxGradePct:5};
    const t=setup(createRouteRideModule(route),{ftp:200,kg:75});t.advance(15);
    const result=t.session.finish('user');const val=n=>result.metrics.find(m=>m.name===n).value;
    assert.ok(val('voortgang')>0&&val('voortgang')<100);assert.ok(val('gereden stijging (profiel)')>0&&val('gereden stijging (profiel)')<100);
  });
  await test('Training bewaart voltooide segmenten, voortgang en feedback',()=>{
    const t=setup(trainingModule({name:'Test',segments:[{mode:'erg',seconds:10,target:60},{mode:'erg',seconds:30,target:90}]},'maya'),{ftp:200});t.advance(15);
    const result=t.session.finish('user');assert.equal(result.metrics.find(m=>m.name==='voltooide segmenten').value,1);assert.equal(result.metrics.find(m=>m.name==='voortgang').value,37.5);assert.match(result.coachFeedback,/Training gestopt/);
  });
  const base={gameId:'ftp-test',startedAt:100000,durationS:15,metrics:[{name:'FTP',value:200,unit:'W'}],samples:[vaultSample(1,frame,10),vaultSample(2,{...frame,power:200,heartRate:null},20)]};
  await test('Deelresultaat toont alleen gemeten data en geen ongeldige FTP',()=>{
    const r=addRideMetrics(withoutFinalAwards(base));const val=n=>r.metrics.find(m=>m.name===n)?.value;
    assert.equal(val('gem. vermogen'),190);assert.equal(val('gem. hartslag'),140);assert.equal(val('afstand'),.02);assert.equal(val('FTP'),undefined);assert.equal(resultRows(r)[0].name,'Rijtijd');assert.equal(metricText({name:'duur',value:65,unit:'s'}),'01:05');
    assert.equal(resultStatus({title:'FTP',result:r,completed:false,reason:'user'}),'GESTOPT');assert.equal(resultStatus({title:'FTP',result:r,completed:false,reason:'disconnect'}),'VERBINDING VERLOREN');
    assert.equal(resultStatus({title:'FTP',result:r,completed:false,reason:'finished'}),'GEEN GELDIG FTP-RESULTAAT');
  });
  await test('Opslag behoudt 10 s-grens, onvoltooide status en een unieke sessie-id',async()=>{
    const data=new Map();const repo={put:async r=>data.set(r.id,r)};
    const input={sessionId:'a',profileId:'p',title:'FTP',result:withoutFinalAwards(base),completed:false,settings:{}};
    assert.equal((await saveRide(repo,input)).status,'afgebroken');await saveRide(repo,input);assert.equal(data.size,1);
    assert.ok(!data.get('a').metrics.some(m=>m.name==='FTP'));
    assert.deepEqual(await saveRide(repo,{...input,sessionId:'b',result:{...base,durationS:5}}),{saved:false,reason:'te kort'});
  });
  console.log(`${passed} A5 smoke tests passed.`);
})().catch(err=>{console.error(err);process.exitCode=1;});
