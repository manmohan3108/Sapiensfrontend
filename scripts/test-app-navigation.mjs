import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transformWithEsbuild } from 'vite';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const source = name => readFile(new URL(`../src/app/${name}`, import.meta.url), 'utf8');
const load = async (text, filename) => {
  const { code } = await transformWithEsbuild(text, filename, { loader:filename.endsWith('tsx') ? 'tsx' : 'ts', jsx:'transform', jsxFactory:'React.createElement', jsxFragment:'React.Fragment' });
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
};
const model = await load(await source('core/navigation/appNavigation.ts'), 'appNavigation.ts');
const { pendingConnectionCount } = await load((await source('core/navigation/connectionRequests.ts')).replace(/^import .*;\r?\n/gm, ''), 'connectionRequests.ts');
assert.equal(pendingConnectionCount({sapien_id:58,requests:[
  {id:1,sapien_id:58,status:'pending'}, {id:1,sapien_id:58,status:'pending'},
  {id:2,sapien_id:58,status:'connected'}, {id:3,sapien_id:58,status:'denied'},
  {id:4,sapien_id:58,status:'cancelled'}, {id:5,sapien_id:58,status:'expired'},
  {id:6,sapien_id:59,status:'pending'}, {id:7,sapien_id:58,status:'needs_attention'},
]}),1,'Only unique pending requests for this Sapien count');
assert.deepEqual(model.appDestinations(false, false).map(item => item.id), ['directory','workspace','companion','integrations','connections']);
assert.deepEqual(model.appDestinations(true, true).map(item => item.id), ['directory','workspace','companion','integrations','connections','analyse','simulations']);
assert.equal(model.appArea('/admin/analyse/working-memory'), 'analyse');
assert.equal(model.appArea('/analyse/working-memory'), 'analyse');
assert.equal(model.destinationAfterSwitch('/analyse/goals'), '/analyse/goals');
assert.equal(model.appArea('/admin/simulations/run-1/world/messages'), 'simulations');
assert.equal(model.destinationAfterSwitch('/admin/analyse/goals'), '/admin/analyse/goals');
assert.equal(model.destinationAfterSwitch('/connections'), '/connections');
assert.equal(model.destinationAfterSwitch('/workspace'), '/workspace');
assert.equal(model.destinationAfterSwitch('/admin/simulations'), '/admin/simulations');
assert.equal(model.destinationAfterSwitch('/admin/simulations/run-1/world/messages', '59', 'New Sapien'), '/admin/simulations?sapienId=59&sapienName=New+Sapien&returnTo=%2Fworkspace', 'A switch must never change a run’s binding');
const lab = new URL(model.simulationLabPath('58','Name & spaces','/admin/analyse/goals'), 'https://example.test');
assert.equal(lab.searchParams.get('sapienId'), '58');
assert.equal(lab.searchParams.get('sapienName'), 'Name & spaces');
assert.equal(lab.searchParams.get('returnTo'), '/admin/analyse/goals');

// Render the actual shared header. Only providers, network hooks and external
// UI primitives are substituted; page links, roles and labels are production code.
globalThis.navTest = { React, model, user:{user_id:'admin1',role:'admin',username:'Admin'}, selected:{id:'58',name:'Sapien 58'}, path:'/workspace', memory:{destinations:new Map(),views:new Map(),scroll:new Map()} };
const shellSource = (await source('components/navigation/AppNavigation.tsx')).replace(/^import .*;\r?\n/gm, '');
const shellPrelude = `
const React = globalThis.navTest.React;
const {useEffect,useRef,useState} = React;
const useAuth = () => ({user:globalThis.navTest.user,logout:()=>{}});
const usePresentation = () => ({adminView:globalThis.navTest.user?.role === 'admin' && !globalThis.navTest.preview,analysisAccess:globalThis.navTest.user?.role === 'admin' ? !globalThis.navTest.preview || !!globalThis.navTest.customerAnalysis : !!globalThis.navTest.user?.analysis_simulation_access});
const AdminPreviewControls = () => null;
const useConnectionRequestCount = () => globalThis.navTest.pendingConnections ?? null;
const {createContext,useContext} = React;
const useWorkspaceChatClock = () => globalThis.navTest.clock;
${(await source('components/workspace/WorkspaceClock.tsx')).replace(/^import .*;\r?\n/gm, '')}
const WorkspaceHeaderControls = () => React.createElement('div', {'aria-label':'Workspace controls'}, 'Pause / More');
const useIsMobile = (breakpoint=768) => (globalThis.navTest.width ?? 1920) < breakpoint;
const PersonalAssistantMenu = ({sapien,navigation}) => React.createElement('aside', {'data-workspace-menu':sapien?.id}, navigation);
const useSapiensStore = select => select({currentSapiens:globalThis.navTest.selected});
const useLocation = () => ({pathname:globalThis.navTest.path,search:''});
const useNavigationMemory = () => globalThis.navTest.memory;
const useNavigationScroll = () => {};
const useSelectSapien = () => ({select:()=>{},busy:null,error:'',clearError:()=>{}});
const {appArea,appDestinations,destinationAfterSwitch,simulationLabPath} = globalThis.navTest.model;
const selectionStorage = {read:()=>null};
const Link = ({to,children,...props}) => React.createElement('a',{href:to,...props},children);
const Icon = () => React.createElement('svg');
const ChevronDown=Icon,LayoutGrid=Icon,Loader2=Icon,LogOut=Icon,Menu=Icon,Search=Icon,X=Icon,SapiensBrandMark=Icon,ThemeToggle=Icon;
const Dialog = new Proxy({}, {get:()=>()=>null});
`;
const { AppNavigationFrame } = await load(shellPrelude + shellSource, 'AppNavigation.tsx');
const render = () => renderToStaticMarkup(React.createElement(AppNavigationFrame, null, React.createElement('p',null,'Page content')));
globalThis.navTest.clock = { simulation:false, now:new Date('2026-12-16T07:30:00Z') };
let html = render();
assert.match(html, /app-workspace-bar[\s\S]*Sapien 58[\s\S]*Local time[\s\S]*Workspace controls/);
globalThis.navTest.clock = { simulation:true, now:new Date('2030-01-01T10:00:00Z'), paused:true };
assert.match(render(), /Simulated time · Paused[\s\S]*2030-01-01T10:00:00.000Z/);
globalThis.navTest.clock = { simulation:true, now:null };
assert.match(render(), /Simulated time[\s\S]*Unavailable/);
assert(!render().includes('<time '), 'Missing run must not display a wall clock');
globalThis.navTest.clock = { simulation:false, now:new Date('2026-12-16T07:30:00Z') };
globalThis.navTest.path='/connections';
assert(!render().includes('Local time'));
globalThis.navTest.path='/workspace';
globalThis.navTest.pendingConnections=3;
assert(render().includes('3 pending connection requests requiring your action'));
assert(render().includes('class="app-request-badge"'));
globalThis.navTest.pendingConnections=0;
assert(!render().includes('class="app-request-badge"'));
globalThis.navTest.pendingConnections=null;
for (const label of ['Your Sapiens','Workspace','Connections','Analyse','Simulations','Sapien 58','Page content']) assert(html.includes(label), label);
assert.match(html, /href="\/workspace" aria-current="page"/);
assert.match(html, /<header[\s\S]*aria-label="Workspace controls"[\s\S]*<\/header>/, 'Workspace actions share the header');
globalThis.navTest.memory.destinations.set('admin:58:analyse', '/admin/analyse/goals');
assert(render().includes('href="/admin/analyse/goals"'), 'Return to the last Analyse section');
globalThis.navTest.user = {user_id:'customer1',role:'customer'};
html = render();
assert(!html.includes('href="/admin'), 'Customers never see admin destinations');
assert(html.includes('href="/home"'));
globalThis.navTest.user = {user_id:'admin1',role:'admin'};
globalThis.navTest.preview = true;
html = render();
assert(html.includes('href="/home"'));
assert(!html.includes('href="/admin/analyse'));
globalThis.navTest.customerAnalysis = true;
assert(render().includes('href="/analyse"'), 'Customer preview uses its own Analyse destination');
globalThis.navTest.preview = false;
assert(render().includes('href="/admin/analyse/goals"'), 'Admin navigation memory is separate');
for (const user of [
  {user_id:'admin1',role:'admin'},
  {user_id:'customer1',role:'customer'},
  {user_id:'customer2',role:'customer',analysis_simulation_access:true},
]) {
  globalThis.navTest.user=user;
  for (const width of [320,390,767,768,1024,1099,1100,1440,1920]) {
    globalThis.navTest.width=width;
    html=render();
    assert.equal((html.match(/<header/g)||[]).length,1,'One main navigation header');
    assert.equal((html.match(/aria-label="Workspace controls"/g)||[]).length,1,'Only one activity control owner');
    assert(!html.includes('data-workspace-menu="58"'),'Mobile menu does not mount duplicate activity controls');
    const header=html.slice(html.indexOf('<header'),html.indexOf('</header>'));
    assert(header.includes('aria-label="Main navigation"'),`Visible header navigation at ${width}`);
    assert.equal(header.includes('>Analyse</a>'),user.role==='admin'||!!user.analysis_simulation_access);
    assert.equal(header.includes('>Simulations</a>'),user.role==='admin'||!!user.analysis_simulation_access);
    assert(html.includes('<em> #58</em>'),'ID remains separate from the truncated name');
    assert.equal(html.includes('data-preview-controls="true"'),user.role==='admin');
    if(user.role==='customer') assert(!html.includes('href="/admin/analyse'),'Customer routes remain separate');
  }
}
globalThis.navTest.width=1920;
globalThis.navTest.user={user_id:'admin1',role:'admin'};

globalThis.navTest.selected = null;
assert(render().includes('Choose a Sapiens'), 'No-selection state offers a picker');
globalThis.navTest.user = {user_id:'admin1',role:'admin'};
globalThis.navTest.path = '/admin/simulations/run-1/world/messages';
assert(render().includes('App Sapien'), 'The app selection is distinguished from the bound simulation identity');

// Exercise the real selection hook, including response races, without changing data.
globalThis.selectTest = { version:1, current:{id:'58'}, selections:[], destinations:[], confirms:[], cleanups:[], list:async()=>[{id:'58'},{id:'59'}] };
const selectionSource = (await source('components/navigation/useSelectSapien.ts')).replace(/^import .*;\r?\n/gm, '');
const selectionPrelude = `
const t=globalThis.selectTest;
const useRef = value => ({current:value});
const useState = value => [value,()=>{}];
const useEffect = effect => {const cleanup=effect();if(cleanup)t.cleanups.push(cleanup);};
const useNavigate = () => path => t.destinations.push(path);
const resourceSession = {get version(){return t.version;}, confirm:id=>t.confirms.push(id)};
const sapiensService = {listSapiens:()=>t.list()};
const useSapiensStore = {getState:()=>({currentSapiens:t.current,setCurrentSapiens:(value,verified)=>{t.current=value;t.selections.push({value,verified});}})};
`;
const { useSelectSapien } = await load(selectionPrelude + selectionSource, 'useSelectSapien.ts');
const t=globalThis.selectTest;
assert.equal(await useSelectSapien().select('58','/workspace'), true);
assert.equal(t.selections.length,0,'Opening the current Sapien retains its conversation');
assert.deepEqual(t.confirms,['58']);
assert.equal(await useSelectSapien().select('59','/admin/analyse/goals'),true);
assert.equal(t.selections[0].verified,true,'Switch only after a fresh filtered directory check');
assert.equal(t.destinations.at(-1),'/admin/analyse/goals');
const count=t.destinations.length;
assert.equal(await useSelectSapien().select('missing','/workspace'),false);
assert.equal(t.destinations.length,count);
let resolveList;
t.list = () => new Promise(resolve=>{resolveList=resolve;});
const stale=useSelectSapien().select('58','/workspace'); t.version++;
resolveList([{id:'58'}]); assert.equal(await stale,false);
assert.equal(t.destinations.length,count,'A response from an earlier selection cannot navigate');
const hook=useSelectSapien();
const unmounted=hook.select('58','/workspace'); t.cleanups.at(-1)();
resolveList([{id:'58'}]); assert.equal(await unmounted,false);
assert.equal(t.destinations.length,count,'A response from an unmounted/account-changed picker cannot navigate');

t.list = async () => { throw new Error('Network unavailable'); };
const retry=useSelectSapien();
assert.equal(await retry.select('58','/workspace'),false);
t.list = async () => [{id:'58'}];
assert.equal(await retry.select('58','/workspace'),true,'A failed check must allow retry');

// Simulation routes restore URL/persisted identities only from an account-filtered
// directory, and a late response cannot replace a newer manual selection.
globalThis.restoreTest = { version:1, current:null, selected:[], confirmed:[], cleared:[], listCalls:0, states:[] };
const restoreSource = (await source('components/navigation/useRestoreSapienSelection.ts')).replace(/^import .*;\r?\n/gm, '');
const restorePrelude = `
const t=globalThis.restoreTest;
const useCallback=fn=>fn;
const useState=value=>[value,next=>t.states.push(typeof next==='function'?next(value):next)];
const useEffect=effect=>{effect();};
const resourceSession={get version(){return t.version;},isVerified:id=>t.verified===id,select:id=>{t.version++;t.resource=id;},confirm:id=>{t.verified=id;t.confirmed.push(id);}};
const selectionStorage={read:()=>t.saved??null,save:id=>{t.saved=id;t.cleared.push(id);}};
const sapiensService={listSapiens:()=>{t.listCalls++;return t.list();}};
const useSapiensStore=select=>select({currentSapiens:t.current});
useSapiensStore.getState=()=>({currentSapiens:t.current,setCurrentSapiens:(value,verified)=>{t.current=value;t.selected.push({value,verified});resourceSession.select(value.id);if(verified)resourceSession.confirm(value.id);}});
`;
const {useRestoreSapienSelection}=await load(restorePrelude+restoreSource,'useRestoreSapienSelection.ts');
const rt=globalThis.restoreTest;
useRestoreSapienSelection('71',{available:[{id:'71',name:'Rashi'}],ready:true});
await Promise.resolve();
assert.equal(rt.current?.id,'71','A verified Simulation URL identity restores the shared selection');
assert.equal(rt.selected[0]?.verified,true);
assert.equal(rt.listCalls,0,'Simulation Lab reuses its loaded account directory');
rt.current={id:'71',name:'Rashi'};rt.saved='99';
useRestoreSapienSelection('99',{available:[],ready:true});
await Promise.resolve();
assert.equal(rt.current.id,'71','An inaccessible URL identity cannot replace a valid selection');
assert.equal(rt.saved,'71','An inaccessible persisted identity falls back to the valid current selection');
let resolveRestore;
rt.list=()=>new Promise(resolve=>{resolveRestore=resolve;});
const selectedBefore=rt.selected.length;
useRestoreSapienSelection('72');
rt.version++;
resolveRestore([{id:'72',name:'Later'}]);
await Promise.resolve();
assert.equal(rt.selected.length,selectedBefore,'A stale restoration cannot overwrite a newer selection');

// Remembered controls retain stable initial values and stay scoped by Sapien/account.
globalThis.memoryTest = {views:new Map()};
const stateSource = (await source('components/navigation/NavigationState.tsx')).replace(/^import .*;\r?\n/gm, '');
const statePrelude = `
const createContext=()=>({});
const useContext=()=>globalThis.memoryTest;
const useState=()=>[null,()=>{}];
const useCallback=fn=>fn;
`;
const {useRememberedState}=await load(statePrelude+stateSource,'NavigationState.tsx');
const [initial,setTags]=useRememberedState('58:tags',[]);
assert.equal(useRememberedState('58:tags',[])[0],initial,'Array identity must remain stable to avoid repeated data effects');
setTags(tags=>[...tags,'work']);
assert.deepEqual(useRememberedState('58:tags',[])[0],['work']);
assert.deepEqual(useRememberedState('59:tags',[])[0],[],'Another Sapien starts with its own filters');
globalThis.memoryTest={views:new Map()};
assert.deepEqual(useRememberedState('58:tags',[])[0],[],'New account memory contains no previous filters');
delete globalThis.memoryTest;
delete globalThis.navTest; delete globalThis.selectTest; delete globalThis.restoreTest;
console.log('App navigation passed: role menus, selected/empty/run states, remembered destinations, verified switching, retained conversations, and stale-response protection.');
