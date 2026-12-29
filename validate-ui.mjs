import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// No real network, browser state, or farm data. Exercise the production renderer,
// event registrations and model in an isolated VM. This does not replace browser QA.
const root=dirname(fileURLToPath(import.meta.url));
const read=name=>readFileSync(join(root,name),'utf8');
const appSource=read('app.js'),css=read('style.css');
const handlers=new Map(),windowHandlers=new Map(),storage=new Map(),nodes=new Map();
let fetches=[],fetchOverride=null;
class Element {
 constructor(id='',tag='DIV'){this.id=id;this.tagName=tag;this.innerHTML='';this.textContent='';this.attributes=new Map();this.dataset={};this.open=false;this.isConnected=true;this.listeners={};const classes=new Set();this.classList={add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c),toggle:(c,on)=>{const val=on??!classes.has(c);val?classes.add(c):classes.delete(c);return val}}}
 setAttribute(k,v){this.attributes.set(k,String(v))}
 getAttribute(k){return this.attributes.get(k)??null}
 removeAttribute(k){this.attributes.delete(k)}
 querySelector(sel){return sel.startsWith('#')?nodes.get(sel.slice(1))||null:new Element()}
 querySelectorAll(){return []}
 addEventListener(type,fn){(this.listeners[type]??=[]).push(fn)}
 focus(){document.activeElement=this}
 scrollIntoView(){}
 showModal(){assert.equal(this.open,false,'dialog opened twice');this.open=true}
 close(){if(!this.open)return;this.open=false;for(const fn of this.listeners.close||[])fn({target:this})}
}
for(const id of ['app','modal','toast','sync-status','privacy-hint','today-actions','main-content','fw-inspector-title','fw-inspector-content'])nodes.set(id,new Element(id,id==='modal'?'DIALOG':'DIV'));
const body=new Element('body','BODY');
body.append=el=>{nodes.set(el.id,el)};
const document={
 body,documentElement:{lang:'en'},activeElement:body,title:'',
 querySelector:sel=>sel.startsWith('#')?nodes.get(sel.slice(1))||null:null,
 querySelectorAll:()=>[],createElement:tag=>new Element('',tag.toUpperCase()),
 createTreeWalker:()=>({nextNode:()=>false}),
 addEventListener:(type,fn,opts)=>{if(!handlers.has(type))handlers.set(type,[]);handlers.get(type).push({fn,capture:opts===true})}
};
const sandbox={console,document,location:{hash:''},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},navigator:{onLine:true},
 fetch:async (url,options)=>{fetches.push({url,options});return fetchOverride?fetchOverride(url,options):{status:401,ok:false}},
 setTimeout:()=>0,clearTimeout:()=>{},requestAnimationFrame:fn=>fn(),NodeFilter:{SHOW_TEXT:4},
 FormData:class{constructor(form){this.fields=form.fields}get(k){return this.fields[k]??null}[Symbol.iterator](){return Object.entries(this.fields)[Symbol.iterator]()}},
 confirm:()=>true,scrollTo:()=>{},addEventListener:(type,fn)=>{(windowHandlers.get(type)||windowHandlers.set(type,[]).get(type)).push(fn)},matchMedia:()=>({matches:false}),Intl,Date,URL,URLSearchParams,Math
};
sandbox.window=sandbox;sandbox.globalThis=sandbox;
const ctx=vm.createContext(sandbox);
const run=script=>vm.runInContext(script,ctx);
for(const file of ['engine.js','i18n.js','app.js'])vm.runInContext(read(file),ctx,{filename:file});
await new Promise(resolve=>setImmediate(resolve));
const html=()=>nodes.get('app').innerHTML;
const route=name=>{sandbox.location.hash='#'+name;run('render()');return html()};
const submit=(id,fields)=>{const form={id,fields,elements:{area:{value:fields.area},areaUnit:{value:fields.areaUnit},date:{},stage:{}},reset(){}};let prevented=false;const event={target:form,preventDefault(){prevented=true}};
 for(const {fn} of (handlers.get('submit')||[]).slice().sort((a,b)=>Number(b.capture)-Number(a.capture)))fn(event);assert.equal(prevented,true,id+' submission not intercepted')};
const count=(text,pattern)=>[...text.matchAll(pattern)].length;
const model=run('JSON.stringify(plan.best)');
assert.match(html(),/SAMPLE PROFILE/);
assert.equal(count(html(),/data-status="done"/g),3,'all active checks must be present');
assert.ok(html().indexOf('Today on your farm')<html().indexOf('Season resources'));
assert.match(html(),/privacy-hint/);
assert.match(html(),/field-strip-segment/);
assert.match(html(),/--share:65\.0000%/);
assert.match(html(),/--share:35\.0000%/);
assert.match(html(),/1\.30 hectares/);
assert.equal(fetches.length,1,'one initial account request');
assert.equal(run('JSON.stringify(plan.best)'),model,'rendering must not recalculate or mutate a plan');
assert.equal(nodes.get('fw-inspector').open,false);
let tested=0;
for(const name of ['overview','farm','profile','planner','resources','weather','finance','journal','portfolio','subscriptions','evidence']){
 const out=route(name);assert.match(out,/<h1>/);assert.match(out,/id="main-content"/);assert.doesNotMatch(out,/undefined|NaN/);tested++;
}
route('billing');assert.equal(sandbox.location.hash,'finance');
route('operator');assert.equal(sandbox.location.hash,'overview','guest must not access operator tools');
run("canManage=true;accessChecked=true");
assert.match(route('operator'),/Business workspace/);
run('canManage=false');
route('overview');
run("updateActionStatus('soil','done')");
assert.equal(count(html(),/data-status="done"/g),2);
assert.match(html(),/Show again/);
run("updateActionStatus('risk','snooze')");
assert.equal(count(html(),/data-status="done"/g),1);
run("updateActionStatus('soil','restore');updateActionStatus('risk','restore')");
assert.equal(count(html(),/data-status="done"/g),3);
run("let testTrigger={isConnected:true,focus(){globalThis.restoredFocus=true}}; openCropInspector(0,testTrigger)");
assert.equal(nodes.get('fw-inspector').open,true);
assert.match(nodes.get('fw-inspector-content').innerHTML,/Planning assumptions/);
run("closeFwOverlays()");
assert.equal(nodes.get('fw-inspector').open,false);
assert.equal(sandbox.restoredFocus,true);
route('farm');run('edit()');
assert.match(nodes.get('modal').innerHTML,/name="region"/);
assert.match(nodes.get('modal').innerHTML,/name="areaUnit"/);
submit('farm-form',{name:'Test field',region:'Test district',area:'4.9421',areaUnit:'acre',budget:'160000',water:'6200',soil:'Unknown',evidence:'missing',risk:'60',stage:'before'});
assert.ok(Math.abs(run('state.area')-2)<0.0001,'acre conversion once');
assert.equal(run('state.farmDetailsComplete'),true);
assert.doesNotMatch(route('overview'),/SAMPLE PROFILE/);
route('planner');run('savePlan()');
submit('save-form',{planName:'Test plan'});
assert.equal(JSON.parse(storage.get('fw-plans')).length,1,'no duplicate plan');
route('finance');run('billForm()');
submit('bill-form',{supplier:'Test supplier',category:'Other',amount:'1000',dueDate:'2026-12-29'});
let bills=JSON.parse(storage.get('fw-bills'));assert.equal(bills.length,1,'no duplicate bill');
run('paymentForm(bills[0].id)');
submit('payment-form',{billId:bills[0].id,amount:'150',date:'2026-12-29',method:'Cash',reference:''});
bills=JSON.parse(storage.get('fw-bills'));assert.equal(bills[0].payments.length,1);assert.equal(bills[0].payments[0].amount,150);
route('journal');
submit('journal-form',{date:run('localDateKey()'),stage:'before',cost:'100',water:'30',yieldQ:'0',price:'0',note:'Sample entry'});
assert.equal(JSON.parse(storage.get('fw-field-log')).length,1);
route('finance');
submit('economics-form',{'price-0':'5700','price-1':'2600','price-2':'1500','cost-0':'36000','cost-1':'46000','cost-2':'150000',source:'Test quote',date:'2026-12-29'});
assert.equal(JSON.parse(storage.get('fw-context')).economicsSource,'Test quote');
run("prefs.language='mr';render()");
assert.equal(document.documentElement.lang,'mr-IN');assert.notEqual(run("translateUI('checks left')"),'checks left');
run("prefs.language='hi';render()");
assert.equal(document.documentElement.lang,'hi-IN');assert.notEqual(run("translateUI('How estimates work')"),'How estimates work');
run("prefs.language='en';prefs.largeText=true;render()");
assert.equal(body.classList.contains('large-text'),true);
// Experience 2.0: preferences change section order, not farm data.
run("prefs.largeText=false;render()");route('overview');
const beforePersonalization=run('JSON.stringify(state)');
run('personalizeHome()');assert.match(nodes.get('modal').innerHTML,/name="homeFocus"/);
submit('personalize-home-form',{homeFocus:'records'});
assert.ok(html().indexOf('id="overview-records"')<html().indexOf('id="overview-today"'));
assert.equal(JSON.parse(storage.get('fw-prefs')).homeFocus,'records');
assert.equal(run('JSON.stringify(state)'),beforePersonalization);
run("personalizeHome()");submit('personalize-home-form',{homeFocus:'plan'});
assert.ok(html().indexOf('id="overview-plan"')<html().indexOf('id="overview-records"'));
run("personalizeHome()");submit('personalize-home-form',{homeFocus:'today'});
assert.ok(html().indexOf('id="overview-today"')<html().indexOf('class="panel season-journey"'));
const previousStage=run('state.stage');
run("previewJourney('growing')");
assert.equal(run('state.stage'),previousStage);assert.match(html(),/data-journey-preview="growing" aria-pressed="true"/);
assert.match(html(),/aria-current="step"/);
run("setJourneyStage('growing')");assert.equal(run('state.stage'),'growing');
assert.equal(JSON.parse(storage.get('fw-context')).stage,'growing');
assert.match(html(),/Check field moisture before irrigating/);
run("setJourneyStage('before')");
// A hypothetical preview must not persist or alter the existing coordinates.
route('planner');const beforeScenario=run('JSON.stringify(state)'),beforePersisted=storage.get('fw-context'),beforeArea=run('state.area');
const formArea=run("(state.areaUnit==='acre'?state.area*areaFactor:state.area).toFixed(2)");
submit('scenario-form',{area:formArea,budget:'300000',water:'8000',risk:'60'});
assert.equal(run('JSON.stringify(state)'),beforeScenario);
assert.equal(storage.get('fw-context'),beforePersisted);
assert.equal(run('currentScenario().context.area'),beforeArea);
assert.equal(run('!!currentScenario().result.best'),true);
assert.match(html(),/Preview only · not saved/);
assert.doesNotMatch(run('scenarioResult(currentScenario())'),/data-crop-index/);
run('applyScenario()');assert.equal(run('state.budget'),300000);
assert.equal(JSON.parse(storage.get('fw-context')).water,8000);
assert.equal(run('currentScenario()'),null);
submit('scenario-form',{area:formArea,budget:'0',water:'0',risk:'60'});
assert.match(html(),/No feasible mix under these limits/);
run('applyScenario()');assert.equal(run('state.budget'),300000);
submit('scenario-form',{area:formArea,budget:'300000',water:'8000',risk:'60'});
run("state={...state,stage:'growing'};plan=FW.optimize(state)");
assert.equal(run('currentScenario()'),null,'changed farm data invalidates draft');
run("state={...state,stage:'before'};plan=FW.optimize(state);scenarioDraft=null");
// A blank amount is different from a measured zero. Notes can be searched.
route('journal');const today=run('localDateKey()');
submit('journal-form',{date:today,stage:'growing',cost:'0',water:'',yieldQ:'',price:'',note:'Zero measured'});
let records=JSON.parse(storage.get('fw-field-log'));assert.equal(records.length,2);
assert.deepEqual(records[0].observedFields,['cost']);assert.equal(records[0].cost,0);
assert.equal(run('activityTotals(fieldLog).cost.count'),2);
assert.equal(run('activityTotals(fieldLog).water.count'),1);
assert.match(run('diaryFacts(fieldLog[0])'),/₹0 spent/);
assert.doesNotMatch(run('diaryFacts(fieldLog[0])'),/m³ water/);
assert.match(html(),/All saved entries may cover different dates or seasons/);
submit('journal-filter-form',{period:'week',stage:'growing',query:'zero measured'});
assert.equal(run('filteredDiary().length'),1);
assert.match(html(),/Zero measured/);assert.doesNotMatch(html(),/Sample entry/);
submit('journal-form',{date:'2099-01-01',stage:'before',cost:'5',note:'Future entry'});
assert.equal(JSON.parse(storage.get('fw-field-log')).length,2);
run('removeDiaryEntry(fieldLog[0].id)');assert.equal(run('state.fieldObservationCount'),1);
assert.equal(JSON.parse(storage.get('fw-field-log')).length,1);
assert.match(html(),/No records match these filters/);
assert.match(run('diaryRows(Array.from({length:31},(_,i)=>({...fieldLog[0],id:String(i)})))'),/Show more records/);
// No external requests: synthetic response checks matching place, recorded zero,
// missing fields, stale/offline display, failure and cache removal.
run("state={...state,region:'Test district',profileComplete:true};plan=FW.optimize(state)");route('weather');
fetchOverride=async url=>{
 if(url.includes('geocoding-api.open-meteo.com'))return {ok:true,json:async()=>({results:[{name:'Test district',admin1:'Maharashtra',latitude:18,longitude:73}]})};
 if(url.includes('api.open-meteo.com'))return {ok:true,json:async()=>({current:{temperature_2m:22,weather_code:1,wind_speed_10m:6,precipitation:0,time:today+'T10:00'},daily:{time:[today],temperature_2m_max:[25],temperature_2m_min:[15]},hourly:{time:[today+'T12:00'],temperature_2m:[24]}})};
 return {status:401,ok:false};
};
await run('loadWeather()');assert.equal(run('matchingWeather().data.current.temperature_2m'),22);
assert.equal(JSON.parse(storage.get('fw-weather-cache-v1')).query,'Test district');
assert.match(html(),/22°C/);assert.match(html(),/Fetched/);assert.doesNotMatch(html(),/NaN|undefined/);
sandbox.navigator.onLine=false;assert.match(route('overview'),/Cached forecast · may be outdated/);
assert.match(html(),/22°C/);sandbox.navigator.onLine=true;
run("state={...state,region:'Other district'}");assert.doesNotMatch(route('overview'),/22°C/);
assert.equal(run('matchingWeather()'),null);assert.match(route('weather'),/Clear cached forecast/);
run("state={...state,region:'Test district'}");route('weather');
fetchOverride=async()=>({ok:false,status:503});await run('loadWeather()');
assert.match(html(),/Location lookup unavailable/);assert.match(html(),/22°C/);
run('clearWeather()');assert.equal(storage.has('fw-weather-cache-v1'),false);
assert.equal(run('matchingWeather()'),null);fetchOverride=null;
for(const language of ['mr','hi']){
 run("prefs.language="+JSON.stringify(language));
 for(const label of ['Make the home view yours','Your season journey','Preview changes','Plan and recorded activity','Cached forecast · may be outdated'])
  assert.notEqual(run("translateUI("+JSON.stringify(label)+")"),label,language+' translation for '+label);
}
run("prefs.language='en';state={...state,profileComplete:false};render()");
run("state={...state,budget:0,water:0};plan=FW.optimize(state)");
assert.match(route('overview'),/constraints need a second look/);
assert.match(html(),/Today on your farm/,'daily actions remain available for an infeasible model');
assert.doesNotMatch(css,/today-action-list>\.farmer-action:nth-of-type\(n\+3\)\{display:none/);
assert.doesNotMatch(css,/#privacy-hint\{display:none/);
assert.match(css,/dialog\.fw-inspector:not\(\[open\]\)\{display:none\}/);
assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
function lum(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)}
function ratio(a,b){const values=[lum(a),lum(b)].sort((a,b)=>b-a);return (values[0]+.05)/(values[1]+.05)}
for(const [a,b] of [['#53665a','#fffefa'],['#53665a','#f5f2e9'],['#214d3c','#fffefa'],['#75470d','#fbf1dd'],['#53665a','#eaf1e8']]){
 const result=ratio(a,b);assert.ok(result>=4.5,`${a}/${b}: ${result}`);console.log(`Text contrast ${a} on ${b}: ${result.toFixed(2)}:1`);
}
console.log(`UI logic checks passed: ${tested} farmer routes + operator access, crop mix, daily checks, modal lifecycle, locale, model invariance, isolated record submissions, personalization, season stage, preview/apply isolation, diary filtering and observed-zero semantics, mock weather/cache and accessibility CSS invariants. No real network or browser layout was tested.`);
