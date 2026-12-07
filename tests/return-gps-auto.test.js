'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const bridge=require('../gps-diary-bridge.js');
const html=fs.readFileSync('index.html','utf8');
const span=(a,b)=>{const from=html.indexOf(a),to=html.indexOf(b,from+1);assert.ok(from>=0&&to>from);return html.slice(from,to);};
const source=span('let returnDistanceVisit=null;','function renderNow(){');
const manual=span(' if(target.dataset.shiftOdo&&s&&!s.endedAt){',' if(target.dataset.waitRegisterAddress');
const ending=span(" if(action==='endShift'){"," if(action==='chooseWaitPlace')");
const number=html.match(/^function number\(v\)\{.*$/m)[0];
const kmOne=html.match(/^function kmOne\(v\)\{.*$/m)[0];
const drain=()=>new Promise(setImmediate);
function fixture({stored='',auto=true,linked=true,base=true,editable=true}={}){
 const shift={id:'shift-test',startingOdo:'0.0',endingOdo:stored,records:[],startedIso:'2026-12-07T09:00:00Z'};
 const runId='run-12345678',store=new Map(),localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))};
 if(base)bridge.recordManual(localStorage,shift.id,100,0,runId);
 let input={value:stored,dataset:{shiftOdo:'end'}},live=shift,reads=0,saveCount=0;
 const pending=[],messages=[],saved=[],synced=[],totalText={textContent:''},total={hidden:true,querySelector:()=>totalText};
 const context={tab:'shift',accountScopeGeneration:1,accountScope:{uid:'synthetic'},getShift:()=>live,canEditNow:()=>editable,
  nativeDiaryGpsEnabled:()=>linked,nativeAutoDistanceEnabled:()=>auto,localStorage,fetch(){},keypadActive:null,document:{activeElement:null},
  window:{TAXIAPP_EXTERNAL_GPS:{...bridge,read:()=>{reads++;return new Promise((resolve,reject)=>pending.push({resolve,reject}));}}},
  appEl:{querySelector:s=>s.includes('odo="end"')?input:s.includes('odo="start"')?{value:shift.startingOdo}:s.includes('return-distance-total')?total:null},
  saveLater:()=>saveCount++,updateElapsedTimer(){},toast:(...m)=>messages.push(m),rebaseNativeTripAfterManual(){},gpsTripUI:{stop(){},correct(){}},suppressManualGpsToast:false,
  model:{activeId:shift.id},confirm:()=>true,stamp:()=> '07:15',shortTime:s=>s,pauseWaiting(){},endBreak(){},
  save(){saved.push(JSON.parse(JSON.stringify(shift)));return Promise.resolve(true);},render(){},
  memberDiary:()=>true,syncUI:{async run(_flag,ids){synced.push(ids);return true;},verifiedRevision:()=>1},console
 };
 vm.createContext(context);vm.runInContext(number+'\n'+kmOne+'\n'+source+'\nfunction edit(e){const s=getShift(),target=e.target;'+manual+'}\nfunction action(action,shift){'+ending+'}',context);
 return {shift,context,runId,localStorage,messages,saved,synced,total,totalText,
  open:()=>context.syncReturnDistanceCapture(),leave(){context.tab='drive';context.syncReturnDistanceCapture();},
  reopen(){context.tab='shift';context.syncReturnDistanceCapture();},
  rerender(){input={value:shift.endingOdo,dataset:{shiftOdo:'end'}};context.syncReturnDistanceCapture();},
  readCount:()=>reads,saveCount:()=>saveCount,field:()=>input,manual(v){input.value=v;context.edit({target:input,type:'input'});},
  respond(km=110,extra={}){pending.shift().resolve({tripKm:km,runId,capturedAt:Date.now()+1,...extra});},
  reject(message){pending.shift().reject(Error(message));},setAuto(v){auto=v;},setLinked(v){linked=v;},setEditable(v){editable=v;},
  switchShift(){live={...shift,id:'other-shift'};},finish(){context.action('endShift',shift);}
 };
}
(async()=>{
 let f=fixture();f.open();f.open();f.rerender();assert.equal(f.readCount(),1);f.respond();await drain();
 assert.equal(f.shift.endingOdo,'10.0');assert.equal(f.field().value,'10.0');assert.equal(f.total.hidden,false);assert.equal(f.totalText.textContent,'10 km');assert.equal(f.saveCount(),1);
 f.leave();f.reopen();assert.equal(f.readCount(),2);f.respond(115);await drain();assert.equal(f.shift.endingOdo,'15.0');
 f.manual('16.3');assert.equal(f.shift.gpsAutoEndingOdo,undefined);f.leave();f.reopen();assert.equal(f.readCount(),2);assert.equal(f.shift.endingOdo,'16.3');
 f.finish();await drain();assert.equal(f.saved[0].endingOdo,'16.3');assert.equal(f.synced.length,1);assert.equal(f.context.model.activeId,null);
 f=fixture({stored:'318.8'});f.open();assert.equal(f.readCount(),0);assert.equal(f.field().value,'318.8');
 f=fixture({auto:false});f.open();assert.equal(f.readCount(),0);let p=f.context.captureReturnDistance(f.shift);f.respond();assert.equal(await p,true);assert.equal(f.shift.endingOdo,'10.0');
 f=fixture({linked:false});f.open();assert.equal(f.readCount(),0);
 f=fixture({editable:false});f.open();assert.equal(f.readCount(),0);
 f=fixture({base:false});f.open();assert.equal(f.readCount(),0);assert.match(f.messages[0][0],/基準が未確定/);assert.equal(f.shift.endingOdo,'');
 f=fixture();f.shift.externalGpsResumeNeedsReview=true;bridge.recordManual(f.localStorage,f.shift.id,100,0,f.runId,true);f.open();assert.equal(f.readCount(),0);assert.equal(f.shift.endingOdo,'');
 f=fixture();f.open();f.manual('12.3');f.manual('');f.respond();await drain();assert.equal(f.shift.endingOdo,'');assert.equal(f.field().value,'');
 f=fixture();f.open();f.context.keypadActive={input:f.field()};f.respond();await drain();assert.equal(f.shift.endingOdo,'');
 f=fixture();f.open();f.setAuto(false);f.respond();await drain();assert.equal(f.shift.endingOdo,'');
 f=fixture();f.open();f.setLinked(false);f.respond();await drain();assert.equal(f.shift.endingOdo,'');
 f=fixture();f.open();f.setEditable(false);f.respond();await drain();assert.equal(f.shift.endingOdo,'');
 f=fixture();f.open();f.context.accountScopeGeneration++;f.respond();await drain();assert.equal(f.shift.endingOdo,'');
 f=fixture();f.open();f.switchShift();f.respond();await drain();assert.equal(f.shift.endingOdo,'');
 f=fixture();f.open();f.leave();f.reopen();f.respond(110);await drain();assert.equal(f.shift.endingOdo,'');f.respond(120);await drain();assert.equal(f.shift.endingOdo,'20.0');
 f=fixture();f.open();f.respond(110,{runId:'new-run-12345678'});await drain();assert.equal(f.shift.endingOdo,'');assert.match(f.messages[0][0],/基準が変わりました/);
 f=fixture();f.open();bridge.recordManual(f.localStorage,f.shift.id,105,5,f.runId);f.respond();await drain();assert.equal(f.shift.endingOdo,'');
 f=fixture();f.open();f.reject('GPS欠測が未補正');await drain();assert.equal(f.shift.endingOdo,'');assert.match(f.messages[0][0],/欠測/);f.open();assert.equal(f.readCount(),1);
 f=fixture();f.open();f.shift.externalGpsSnapshot={at:new Date(Date.now()+2000).toISOString()};f.respond();await drain();assert.equal(f.shift.endingOdo,'');
 f=fixture();f.open();f.shift.externalGpsManualPending=true;f.respond();await drain();assert.equal(f.shift.endingOdo,'');
 f=fixture();f.open();f.manual('318.8');f.finish();f.respond();await drain();assert.equal(f.saved[0].endingOdo,'318.8');assert.equal(f.shift.endingOdo,'318.8');
 f=fixture();f.open();f.finish();assert.equal(f.saved.length,0);assert.match(f.messages[0][0],/入力してください/);f.respond();await drain();assert.equal(f.shift.endingOdo,'');
 assert.match(html,/syncReturnDistanceCapture\(\);\n syncDispatchSourcePopup\(\);/);
 assert.match(html,/if\(action==='gpsShiftEndOdo'&&nativeDiaryGpsEnabled\(\)\)\{void captureReturnDistance\(shift\)/);
 console.log('PASS 入庫GPS自動・手動、再訪更新、手入力優先、欠測・基準変更・権限・遅延・入庫保存の保護');
})().catch(e=>{console.error(e);process.exitCode=1;});
