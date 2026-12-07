'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const bridge=require('../gps-diary-bridge.js'),highway=require('../highway-sections.js');
const html=fs.readFileSync('index.html','utf8');
const start=html.indexOf('function rebaseNativeTripAfterManual('),end=html.indexOf('function handleInput(e)',start);
const source=html.slice(start,end);
function fixture(mode='実'){
 const store=new Map(),localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))};
 const runId='run-12345678',seg={mode,entryKm:'',exitKm:'',entryTime:'',exitTime:''};
 const draft={id:'record',raw:{},meta:{highwaySections:[seg]}},shift={id:'shift',draft};
 bridge.recordManual(localStorage,shift.id,100,0,runId);
 const pending=[],notices=[];let auto=true,enabled=true,live=shift;
 const context=vm.createContext({canEditNow:()=>true,nativeAutoDistanceEnabled:()=>auto,nativeDiaryGpsEnabled:()=>true,distanceEnabled:()=>enabled,
  accountScopeGeneration:1,accountScope:{uid:'driver'},getShift:()=>live,localStorage,fetch(){},number:v=>String(v).trim()===''?null:Number(v),
  window:{TAXIAPP_EXTERNAL_GPS:{...bridge,read:()=>new Promise(resolve=>pending.push(resolve))},TAXIAPP_HIGHWAY_SECTIONS:highway},
  nativeDistanceBase:(s,g)=>{if(s.externalGpsManualPending||s.externalGpsDeparturePending)throw Error('基準未確定');return bridge.baseline(localStorage,s.id)},
  appEl:{querySelectorAll:()=>[]},document:{activeElement:null},stamp:()=> '12:00',saveLater(){},updateElapsedTimer(){},showHighwayCaptureConfirm(){},toast:(...x)=>notices.push(x)});
 vm.runInContext(source,context);
 const cap=(key,automatic=false)=>context.captureHighwayDistance(shift,draft,seg,key,automatic);
 const respond=(tripKm,at=Date.now()+1000,run=runId)=>pending.shift()({tripKm,runId:run,capturedAt:at,gapCount:0,unresolvedGap:false});
 return {context,shift,draft,seg,cap,respond,localStorage,runId,pending,notices,disableAuto:()=>auto=false,disableDistance:()=>enabled=false,switchDuty:()=>live={id:'other'}};
}
(async()=>{
 for(const mode of ['実','空']){
  const f=fixture(mode);
  let p=f.cap('entryKm',true);f.respond(110);assert.equal(await p,true);assert.equal(f.seg.entryKm,'10.0');
  f.seg.entryKm='10.5';f.context.correctHighwayCheckpoint(f.shift,f.draft,f.seg,'entryKm','10.5');
  f.seg.entryKm='10.6';f.context.correctHighwayCheckpoint(f.shift,f.draft,f.seg,'entryKm','10.6');
  p=f.cap('exitKm');f.respond(120,Date.now()+2000);assert.equal(await p,true);
  assert.equal(f.seg.exitKm,'20.6');assert.equal(highway.entryDistance(f.seg),10);assert.equal(highway.aggregate([f.seg])[mode].exemptKm,7.5);
  const base=bridge.baseline(f.localStorage,f.shift.id);
  f.seg.entryKm='9.7';f.context.correctHighwayCheckpoint(f.shift,f.draft,f.seg,'entryKm','9.7');
  assert.equal(JSON.stringify(bridge.baseline(f.localStorage,f.shift.id)),JSON.stringify(base),'old endpoint edit must not rebase live trip');
 }
 const f=fixture();f.disableAuto();assert.equal(await f.cap('entryKm',true),false);assert.equal(f.pending.length,0);
 let p=f.cap('entryKm');f.respond(110);assert.equal(await p,true,'manual GPS remains available with auto off');
 const g=fixture();p=g.cap('entryKm');g.context.invalidateHighwayGps(g.seg,'entryKm');g.seg.entryKm='12.3';g.respond(110);
 assert.equal(await p,false);assert.equal(g.seg.entryKm,'12.3');
 const h=fixture();p=h.cap('entryKm');h.shift.externalGpsDeparturePending=true;h.respond(110);assert.equal(await p,false);
 const i=fixture();p=i.cap('entryKm');i.respond(110,Date.now(),'restarted-run');assert.equal(await p,false);
 const j=fixture();p=j.cap('entryKm');j.switchDuty();j.respond(110);assert.equal(await p,false);
 const k=fixture();k.seg.entryKm='12.0';k.context.correctHighwayCheckpoint(k.shift,k.draft,k.seg,'entryKm','12.0');
 assert.equal(k.shift.externalGpsManualPending,true);k.respond(112);await new Promise(setImmediate);
 assert.equal(k.shift.externalGpsManualPending,false);p=k.cap('exitKm');k.respond(122);assert.equal(await p,true);assert.equal(k.seg.exitKm,'22.0');
 const l=fixture();l.disableDistance();assert.equal(await l.cap('entryKm'),false);
 console.log('PASS 高速GPS・手入力補正・入口出口差分・実空・ON/OFF・再起動・遅延保護');
})().catch(e=>{console.error(e);process.exitCode=1});
