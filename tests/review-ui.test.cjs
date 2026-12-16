const load = require('./load-source.cjs');
const {createTestDom} = require('./dom-fixture.cjs');
const assert = require('node:assert/strict');
const test = require('node:test');
const {dom,restoreDom} = createTestDom({url:'https://example.test/',pretendToBeVisual:true});
const React = require('react');
const {createRoot} = require('react-dom/client');
const {MemoryRouter} = require('react-router');
const {act,createElement:h} = React;
const root = createRoot(document.getElementById('root'));
const select = selector => document.querySelector(selector);
const change = async (el, value) => act(async()=>{
  if(value!==undefined) el.value=value;
  el.dispatchEvent(new window.Event('change',{bubbles:true}));
});
const click = async label => act(async()=>{
  const button=[...document.querySelectorAll('button')].find(b=>b.textContent===label);
  if (!button || button.disabled) throw Error('Unavailable button '+label);
  button.click();
});
global.fetch=async()=>{throw Error('Unexpected network call')};
async function chart(){
 load('src/pages/components/theme.tsx').useTheme = ()=>({theme:'light',design:'classic'});
 load('src/pages/components/cache/data-loader.tsx').useCachedFetcher=()=>({data:null});
 load('src/pages/components/charts/safe-chart.tsx').default=()=>null;
 const Chart=load('src/pages/components/player/api-player-history-charts.tsx').default;
 const history=['2025-10-01','2025-10-08','2026-10-01'].map((date,i)=>({
   date,seasonKey:date.slice(0,4),week:i+1,weekScores:[101,122,133],weekGames:3,weekPins:356,weekSeries:356
 }));
 function Demo(){
   const [timeframe,onTimeframeChange]=React.useState('career');
   return h(Chart,{timeframe,onTimeframeChange,activeSeason:"2026",historical:{history},importedWeeks:3});
 }
 await act(async()=>root.render(h(Demo)));
 const control=()=>select('#api-player-timeframe');
 assert.equal(control().value,'career');
 await change(control(),'this-season');
 assert.equal(control().value,'this-season');
 assert.match(document.body.textContent,/One week/);
 await change(control(),'career');
 assert.equal(control().value,'career');
}
async function practice(){
 const db=load('src/data/practice/practice-store.ts');
 db.listPracticeSessions=async (source,id)=>{
   if(id==='B')throw Error('simulated read failure');
   return [{id:'rowA',playerId:id,source,playerName:id,date:'2026-10-01',scores:[187]}];
 };
 const History=load('src/pages/components/practice/practice-history.tsx').default;
 for(const id of ['A','B']){
   await act(async()=>root.render(h(MemoryRouter,null,h(History,{source:'frame',playerId:id,playerName:id}))));
   assert.equal(document.body.textContent.includes('187 pins'),id==='A');
   assert.equal(!!select('[role=alert]'),id==='B');
   assert.equal([...document.querySelectorAll('button')].some(b=>b.textContent==='Delete'),id==='A');
 }
}
async function pinfall(){
 const api=load('src/data/league/league-api.ts');
 const github=load('src/data/pinfall/pinfall-github.ts');
 const data=load('src/data/pinfall/pinfall-data.ts');
 const photo=load('src/data/pinfall/pinfall-photo.ts');
 let sent=[];
 github.verifyPinfallToken=async()=>{};
 github.savePinfallEntries=async(_,entries)=>{sent=entries.map(e=>e.playerId)};
 data.publishedPinfall=async()=>({version:1,entries:[]});
 photo.readPinfallPhoto=()=>Array.from({length:3},()=>Array.from({length:10},data.EMPTY_DECK));
 const roster=['A','B'].map(id=>({id,name:id}));
 const scores={playerScores:roster.map(p=>({player:p.id,games:Array.from({length:3},()=>({
    inFrames:Array.from({length:10},(_,i)=>i===9?['X','X','X']:['X']),scratchScore:300
 }))}))};
 const team={id:'team',name:'Pins Go Boom!',roster,matchups:[{week:1,scheduledDate:require('moment')(),scores}]};
 const league={id:'2627-winter-beer',name:'Winter',dataLoc:'fixture',teams:[team],hasData:()=>true};
 api.leagueInfoListFetcher=async()=>({seasons:[{leagues:[league]}]});
 api.leagueDetailsFetcher=async()=>league;
 let draws=0;
 global.createImageBitmap=async()=>({width:590,height:1280,close(){}});
 window.HTMLCanvasElement.prototype.getContext=()=>({drawImage(){draws++},fillRect(){},strokeRect(){},fillText(){}});
 const Input=load('src/pages/pinfall-input.tsx').default;
 await act(async()=>root.render(h(Input,{key:'guest'})));
 await click('Enter scores without a token');
 assert.ok(select('#pinfall-league'));
 assert.equal(select('[type=password]'),null);
 const field=i=>document.querySelectorAll('select')[i];
 await change(field(2),'1');
 const choose = async id=>change(field(3),id);
 const upload=async id=>{
   await choose(id);
   const el=select('#pinfall-image');
   Object.defineProperty(el,'files',{configurable:true,value:[new window.File(['mock'],id+'.png',{type:'image/png'})]});
   await change(el);
 };
 const review = async () => {
   for(const n of [1,2,3]){
     await click('Game '+n);
     await click('Mark game '+n+' reviewed');
   }
   await click('Confirm this bowler');
 };
 const reviewPhoto = async () => {
   await upload('A');
   await click('Read pin diagrams');
   await review();
 };
 const openOwner = async key => {
   await act(async()=>root.render(h(Input,{key})));
   const password=select('[type=password]');
   await act(async()=>{
     Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(password,'mock');
     password.dispatchEvent(new window.Event('input',{bubbles:true}));
   });
   await click('Open input');
   await change(field(2),'1');
 };
 let download;
 window.HTMLAnchorElement.prototype.click=function(){
   download=require('node:buffer').resolveObjectURL(this.href);
 };
 await reviewPhoto();
 await click('Download reviewed scores');
 assert.deepEqual(sent,[]);
 const exported=JSON.parse(await download.text());
 assert.deepEqual(exported.entries.map(e=>e.playerId),['A']);
 await openOwner('owner');
 await reviewPhoto();
 await upload('B');
 const before=draws;
 await choose('A');
 assert.ok(draws>before);
 await choose('B');
 assert.ok(document.body.textContent.includes('B.png'));
 github.savePinfallEntries=async()=>{throw Error('Network failed')};
 await click('Save reviewed data to BLS');
 assert.match(document.body.textContent,/Network failed/);
 github.savePinfallEntries=async(_,entries)=>{sent=entries.map(e=>e.playerId)};
 await click('Save reviewed data to BLS');
 await choose('B');
 assert.deepEqual(sent,['A']);
 assert.ok(document.body.textContent.includes('B.png'));
 await openOwner('import');
 const importer=select('#pinfall-import');
 const entry=exported.entries[0];
 const file={size:download.size,text:async()=>JSON.stringify(exported)};
 Object.defineProperty(importer,'files',{configurable:true,value:[file]});
 entry.week=2;
 await change(importer);
 assert.match(document.body.textContent,/Check the selected night/);
 entry.week=1;
 await change(importer);
 assert.match(document.body.textContent,/Imported scores/);
 assert.equal([...document.querySelectorAll('button')].find(b=>b.textContent==='Confirm this bowler').disabled,true);
 sent=[];
 await review();
 await click('Save reviewed data to BLS');
 assert.deepEqual(sent,['A']);
}
test('chart controls remain available for a single scoring week',chart);
test('failed practice loads never expose the previous player’s delete action',practice);
test('scorekeeper export mode, photo redraw, failed saves, draft preservation and owner import',pinfall);
test.after(async()=>{await act(async()=>root.unmount());restoreDom()});
