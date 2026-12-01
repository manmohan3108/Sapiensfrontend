import { FormattedText } from './load-formatted-text.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transformWithEsbuild } from 'vite';
import * as React from 'react';
import * as Icons from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';

// No server or API calls. Exercise production render trees and handlers with
// isolated saved-record fixtures and a small state harness.
const h = {
  values: [], refs: [], cursor: 0, refCursor: 0, params: new URLSearchParams(),
  reset(values = []) { this.values = values; this.refs = []; this.params = new URLSearchParams(); this.begin(); },
  begin() { this.cursor = 0; this.refCursor = 0; },
  useState(initial) { const i = h.cursor++; if (!(i in h.values)) h.values[i] = typeof initial === 'function' ? initial() : initial; return [h.values[i], value => { h.values[i] = typeof value === 'function' ? value(h.values[i]) : value; }]; },
  useRef(initial) { const i = h.refCursor++; return h.refs[i] ||= { current: initial }; },
};
globalThis.analyseTest = { React, Icons, h, AutoFilterForm: ({resetKey,...props})=>React.createElement('form',props) };
const strip = text => text.replace(/^import[\s\S]*?;\r?\n/gm, '');
globalThis.analyseTest.FormattedText = FormattedText;
async function load(path, prelude = '', extra = '') {
  const source = await readFile(new URL('../src/app/' + path, import.meta.url), 'utf8');
  const icons = [...source.matchAll(/import \{([^}]+)\} from 'lucide-react'/g)].map(match => `const {${match[1]}} = globalThis.analyseTest.Icons;`).join('\n');
  const { code } = await transformWithEsbuild(`const FormattedText=globalThis.analyseTest.FormattedText;
const React = globalThis.analyseTest.React;\n${icons}\n${prelude}\n${strip(source)}\n${extra}`, path, { loader:'tsx', jsx:'transform', jsxFactory:'React.createElement', jsxFragment:'React.Fragment' });
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
}
const hooks = `const {h} = globalThis.analyseTest;
const useState=h.useState, useRef=h.useRef, useEffect=()=>{}, useMemo=fn=>fn(), useCallback=fn=>fn;
const useSearchParams=()=>[h.params, value=>{h.params=typeof value==='function'?value(h.params):value;}];
const useNavigate=()=>()=>{};
const useSapiensStore=select=>select({currentSapiens:{id:'58',name:'Sapien 58'}});
const Link=({to,children,...props})=>React.createElement('a',{href:to,...props},children);
const Dialog=({open,children})=>open?children:null, DialogContent=({children})=>children, DialogTitle=({children})=>children, DialogDescription=({children})=>children;
const AutoFilterForm=globalThis.analyseTest.AutoFilterForm;
const AnalyseControls=globalThis.analyseTest.Controls;
`;
const { AnalyseControls: Controls } = await load('components/analyse/AnalyseControls.tsx', 'const {useState,useId}=React;');
globalThis.analyseTest.Controls = Controls;
const { AnalyseControls: ControlledToolbar } = await load('components/analyse/AnalyseControls.tsx', 'const useState=globalThis.analyseTest.h.useState; const useId=()=>"filters";');
const children = node => React.isValidElement(node) ? React.Children.toArray(node.props.children) : [];
function all(node) { if (Array.isArray(node)) return node.flatMap(all); if (!React.isValidElement(node)) return []; return [node, ...children(node).flatMap(all)]; }
const find = (tree, predicate) => { const node = all(tree).find(predicate); assert(node, 'Expected UI control'); return node; };
const html = tree => renderToStaticMarkup(tree);
const primaryNames = toolbar => all(toolbar.props.primary).filter(n=>n.type==='input'||n.type==='select').map(n=>n.props.name||n.props['aria-label']||n.props.placeholder);

const {ANALYSE_GROUPS, ANALYSE_DEVELOPMENT_DESCRIPTIONS}=await load('components/analyse/AnalyseShell.tsx',hooks);
globalThis.analyseTest.groups=ANALYSE_GROUPS;
globalThis.analyseTest.developmentDescriptions=ANALYSE_DEVELOPMENT_DESCRIPTIONS;
const {AnalyseOverview}=await load('components/analyse/AnalyseOverview.tsx',hooks+'const ANALYSE_GROUPS=globalThis.analyseTest.groups; const ANALYSE_DEVELOPMENT_DESCRIPTIONS=globalThis.analyseTest.developmentDescriptions;');
let overviewAction='';
const overview=AnalyseOverview({go:id=>overviewAction=id,hrefFor:id=>id==='simulation'?'/admin/simulations?sapienId=58&returnTo=%2Fadmin%2Fanalyse':'/admin/analyse/'+id});
const overviewHtml=html(overview);
assert.equal((overviewHtml.match(/<a /g)||[]).length,ANALYSE_GROUPS.flatMap(group=>group.items).filter(item=>item.id!=='usage').length,'Every overview destination except the usage dialog is a native link');
assert.equal((overviewHtml.match(/<button /g)||[]).length,1,'Only the usage dialog is a button');
assert.equal(all(overview).filter(n=>n.type==='h2').length,ANALYSE_GROUPS.length);
for(const group of ANALYSE_GROUPS)for(const item of group.items)assert(overviewHtml.includes(item.label.replaceAll('&','&amp;')));
find(overview,n=>n.type==='button').props.onClick();assert.equal(overviewAction,'usage');
assert(overviewHtml.includes('sapienId=58'));assert(!overviewHtml.includes('notebook-figure'));

const {AnalyseIntroduction, introductions}=await load('components/analyse/AnalyseIntroduction.tsx',hooks+'const useId=()=>"introduction";', 'export { introductions };');
for(const [section, content] of Object.entries(introductions)) {
  h.reset();
  let introduction=AnalyseIntroduction({section});
  const preview=find(introduction,node=>node.props.className==='analyse-explanation-preview');
  assert(html(preview).includes((content.compactPreview||content.lead).replaceAll('&','&amp;')));
  let toggle=find(introduction,node=>node.type==='button');
  assert.equal(toggle.props['aria-expanded'],false);
  assert.equal(find(introduction,node=>node.props.id==='introduction').props.hidden,true);
  toggle.props.onClick();h.begin();introduction=AnalyseIntroduction({section});
  const expanded=find(introduction,node=>node.props.id==='introduction');
  assert.equal(expanded.props.hidden,false);
  assert(html(expanded).includes(content.summary.replaceAll('&','&amp;')),`Full explanation preserved for ${section}`);
  for(const detail of content.details) assert(html(expanded).includes(detail.replaceAll('&','&amp;')),`Detail preserved for ${section}`);
  find(introduction,node=>node.type==='button').props.onClick();h.begin();
  assert.equal(find(AnalyseIntroduction({section}),node=>node.props.id==='introduction').props.hidden,true);
}

h.reset(); let refreshes=0, removed=0;
const props={summary:'All sources',primary:React.createElement('input',{'aria-label':'Search',defaultValue:'query'}),children:React.createElement('input',{name:'source',defaultValue:'teams'}),onRefresh:()=>refreshes++,filters:[{label:'Source: Teams',onRemove:()=>removed++}]};
const toolbar=()=>{h.begin();return ControlledToolbar(props);};
let tree=toolbar();
assert.equal(find(tree,n=>n.props.id==='filters').props.hidden,true);
assert.equal(find(tree,n=>n.props['aria-label']==='Search').props.defaultValue,'query');
assert.equal(find(tree,n=>n.props.name==='source').props.defaultValue,'teams','Folded inputs stay mounted for form submission');
find(tree,n=>n.props['aria-controls']==='filters').props.onClick();
assert.equal(find(toolbar(),n=>n.props.id==='filters').props.hidden,false);
find(tree,n=>n.props.className==='analyse-controls-refresh').props.onClick();
find(tree,n=>n.props['aria-label']==='Remove Source: Teams filter').props.onClick();
assert.equal(refreshes,1);assert.equal(removed,1);
for(const button of all(tree).filter(n=>n.type==='button'))assert.equal(button.props.type,'button','Toolbar controls never submit enclosing filter forms');

const jobs=await load('components/analyse/EngineJobsInspection.tsx',hooks,'export {JobList};');
const defaults={days:7,engine_name:'',status:'',limit:50};
const jobPage={total:1,filters:defaults,limit:50,summary:[{engine_name:'awareness',status:'failed',count:1,retried:1}],jobs:[{id:'job-1',engine_name:'awareness',action:'Review new input',status:'failed',retries:1,max_retries:3,has_error:true,eligibility:'terminal',origin:{source:'conversation'}}]};
h.reset([{...defaults},{filters:{...defaults},cursors:[null],revision:0},jobPage,null,false,[]]);
const renderJobs=()=>{h.begin();return jobs.JobList({sapienId:'58',initialEngine:'',initialJob:''});};
tree=renderJobs();let controls=find(tree,n=>n.type===Controls);
assert.equal(all(controls.props.primary).filter(n=>n.type==='input'||n.type==='select').length,3,'Time, engine and status remain visible');
assert(html(tree).indexOf('Review new input')<html(tree).indexOf('Window summary'),'Records precede aggregate breakdown');
const status=find(controls.props.primary,n=>n.type==='select');status.props.onChange({target:{value:'failed'}});
assert.equal(h.values[1].filters.status,'','Draft edits must not change applied filters');
tree=renderJobs();find(tree,n=>n.type==='form'||n.type===globalThis.analyseTest.AutoFilterForm).props.onSubmit({preventDefault(){}});
assert.equal(h.values[1].filters.status,'failed');assert.deepEqual(h.values[1].cursors,[null]);
for (const variant of [{...jobPage,jobs:[],summary:[],total:0},null]) {h.reset([{...defaults},{filters:{...defaults},cursors:[null],revision:0},variant,null,!variant,[]]); assert(html(renderJobs()).includes('Creation window'));}

// Auto-filter submission preserves Motor scope and validates typed date ranges.
const motor=await load('components/analyse/MotorInspection.tsx',hooks+'const useLocation=()=>({pathname:"/admin/analyse/motor"}); const useNavigationMemory=()=>({scroll:new Map()});','export {MotorView};');
h.reset();
const motorTree=motor.MotorView({sapienId:'58'});
const motorForm=find(motorTree,n=>n.type===globalThis.analyseTest.AutoFilterForm);
const OriginalFormData=globalThis.FormData;
globalThis.FormData=class {constructor(values){this.values=values;}get(key){return this.values[key]??null;}};
const applyMotor=values=>motorForm.props.onSubmit({preventDefault(){},currentTarget:values});
applyMotor({status:'error',environment:'live'});
assert.equal(h.params.get('motor_status'),'error');assert.equal(h.params.get('motor_scope'),'');
assert.equal(h.params.get('motor_offset'),null);
const appliedMotor=h.params.toString();
applyMotor({since:'2026-11-',environment:'live'});assert.equal(h.params.toString(),appliedMotor);
applyMotor({since:'2026-11-03T00:00:00Z',until:'2026-11-01T00:00:00Z'});assert.equal(h.params.toString(),appliedMotor);
applyMotor({environment:'simulation',run:''});assert.equal(h.params.toString(),appliedMotor);
globalThis.FormData=OriginalFormData;
console.log('Engine Jobs and Motor filter submission, scope and validation checks passed.');

const tools=await load('components/analyse/ToolLearningInspection.tsx',hooks,'export {Lessons, LessonPreview, Detail, ServiceSelector, serviceName, toolName};');
h.reset(['',0,undefined]);
tree=tools.ToolLearningInspection({sapienId:'58'});controls=find(tree,n=>n.type===Controls);
assert(primaryNames(controls).includes('q'));assert(primaryNames(controls).includes('scopeChoice'));
assert(!all(controls.props.children).some(n=>n.props.name==='server'),'Service selection replaces the duplicate exact-server filter');
const form=find(tree,n=>n.type==='form'||n.type===globalThis.analyseTest.AutoFilterForm);
const NativeFormData=globalThis.FormData;
globalThis.FormData=class {constructor(values){this.values=values;}get(key){return this.values[key]??null;}};
form.props.onSubmit({preventDefault(){},currentTarget:{q:'calendar',scopeChoice:'live',sort:'updated_at',direction:'desc'}});
assert.equal(h.params.get('scope'),'','An empty scope means normal/live, not all scopes');assert.equal(h.params.get('q'),'calendar');
h.params=new URLSearchParams();
form.props.onSubmit({preventDefault(){},currentTarget:{scopeChoice:'run',run:''}});
assert.equal(h.params.toString(),'');assert.match(h.values[0],/run ID/,'Invalid run selection remains a visible validation error');
globalThis.FormData=NativeFormData;

// The actual service catalogue walks every page, not the current filtered list.
let serviceCalls=[];
globalThis.analyseTest.toolApi={get:async (url,{signal}={})=>{
  assert(signal);serviceCalls.push(url);
  const query=new URL(url,'https://example.test').searchParams;
  assert.equal(query.get('sort'),'server');assert.equal(query.has('scope'),false);assert.equal(query.has('q'),false);
  assert.equal(query.has('server'),false);
  const offset=Number(query.get('offset'));
  return {data:{items:offset===0?[{server:'jira'}]:offset===25?[{server:'jira'}]:[{server:'teams'}],next_offset:offset===0?25:offset===25?50:null}};
}};
const {toolLearningService:toolApi}=await load('core/services/toolLearningService.ts','const apiClient=globalThis.analyseTest.toolApi;');
assert.deepEqual(await toolApi.services('58',new AbortController().signal),['jira','teams']);
assert.equal(serviceCalls.length,3,'Teams on the last page is discovered');
const catalogue={key:'58/services/0',attempt:0,data:['jira','teams']};
let chosenService;
h.reset([0,catalogue]);
tree=tools.ServiceSelector({sapienId:'58',version:0,selected:'jira',visibleServices:['jira'],onSelect:value=>chosenService=value});
assert(html(tree).includes('Microsoft Teams'),'Teams remains visible while only Jira results are displayed');
find(tree,n=>n.type==='button'&&n.props.children?.[0]==='Microsoft Teams').props.onClick();assert.equal(chosenService,'teams');
find(tree,n=>n.type==='button'&&n.props.children==='All services').props.onClick();assert.equal(chosenService,null);
h.reset(['',0,undefined]);h.params=new URLSearchParams('server=jira&q=channel&scope=run-2&offset=25&profile=old');
tree=tools.ToolLearningInspection({sapienId:'58'});
find(tree,n=>n.type===tools.ServiceSelector).props.onSelect('teams');
assert.equal(h.params.get('server'),'teams');assert.equal(h.params.get('offset'),null);assert.equal(h.params.get('profile'),null);
assert.equal(h.params.get('q'),'channel');assert.equal(h.params.get('scope'),'run-2');
globalThis.FormData=class {constructor(values){this.values=values;}get(key){return this.values[key]??null;}};
h.begin();tree=tools.ToolLearningInspection({sapienId:'58'});
find(tree,n=>n.type==='form'||n.type===globalThis.analyseTest.AutoFilterForm).props.onSubmit({preventDefault(){},currentTarget:{q:'reply',scopeChoice:'live'}});
assert.equal(h.params.get('server'),'teams','Applying filters preserves the selected service');
globalThis.FormData=NativeFormData;
assert(!html(tree).includes('Group by'));
h.reset([0,{key:'58/services/0',attempt:0,error:{message:'Failure'}}]);
tree=tools.ServiceSelector({sapienId:'58',version:0,selected:'jira',visibleServices:['jira'],onSelect(){}});
assert(html(tree).includes('Could not load the full service list'));
find(tree,n=>n.type==='button'&&n.props.children==='Retry service list').props.onClick();assert.equal(h.values[0],1);
// A later-page failure must not be mistaken for a complete Jira-only catalogue.
globalThis.analyseTest.toolApi.get=async url=>{
  if(new URL(url,'https://example.test').searchParams.get('offset')==='0')return {data:{items:[{server:'jira'}],next_offset:25}};
  throw new Error('Second page failed');
};
await assert.rejects(()=>toolApi.services('58',new AbortController().signal),/Second page failed/);
globalThis.analyseTest.toolApi.get=async()=>({data:{items:[],next_offset:0}});
await assert.rejects(()=>toolApi.services('58',new AbortController().signal),/finish reading/);
const cancelled=new AbortController();cancelled.abort();
await assert.rejects(()=>toolApi.services('58',cancelled.signal),{name:'AbortError'});
const midScan=new AbortController();let midScanCalls=0;
globalThis.analyseTest.toolApi.get=async()=>{midScanCalls++;midScan.abort();return {data:{items:[{server:'jira'}],next_offset:25}};};
await assert.rejects(()=>toolApi.services('58',midScan.signal),{name:'AbortError'});
assert.equal(midScanCalls,1,'Leaving the page stops further catalogue requests');
h.reset([0,catalogue]);
assert(!html(tools.ServiceSelector({sapienId:'59',version:0,selected:null,visibleServices:[],onSelect(){}})).includes('Microsoft Teams'),'A new Sapien never shows the previous catalogue');

// Lesson wording is saved evidence, not inferred from documentation or counts.
assert.equal(tools.serviceName('microsoft-teams'),'Microsoft Teams');
assert.equal(tools.serviceName('custom-jira-proxy'),'custom-jira-proxy','Unknown server IDs must not be assigned a guessed provider');
assert.equal(tools.toolName('read_channel_messages'),'Read channel messages');
const learned=html(tools.Lessons({lessons:[{guidance:'Use the channel ID, not its display name.',conditions:'When reading channel messages.',uncertainty:'Private channels were not tested.',evidence_ids:['ev-1','[truncated]'],confidence:0.8}],onEvidence(){}}));
assert(learned.includes('Use the channel ID, not its display name.'));
assert(learned.includes('Private channels were not tested.'));
assert(!learned.includes('Not recorded'),'Missing lesson fields do not add placeholder clutter');
assert(learned.includes('not measured success'));
let openedEvidence='';
tree=tools.Lessons({lessons:[{guidance:'Saved guidance',evidence_ids:['ev-1','[truncated]']}],onEvidence:id=>openedEvidence=id});
find(tree,n=>n.type==='button').props.onClick();assert.equal(openedEvidence,'ev-1');
assert.equal(all(tree).filter(n=>n.type==='button').length,1,'Truncated reference markers cannot open evidence');
for(const [profile,expected] of [
  [{lesson_count:2},'View 2 saved lessons'],
  [{lesson_count:0},'No learned guidance yet'],
  [{lesson_count:1,lessons:[{guidance:'Use the issue key.'}]},'Use the issue key.'],
]) assert(html(tools.LessonPreview({profile})).includes(expected));
const profile={id:'profile-1',server:'teams',tool:'read_channel_messages',scope:'',revision:2,lesson_count:1,updated_at:null,description:'Long tool documentation'};
h.reset(['',0,{key:'58?limit=25',attempt:0,data:{items:[{...profile,lessons:[{guidance:'Use the channel ID.'}]}],total:1,offset:0,limit:25,next_offset:null,configured_mode:'active',as_of:null}}]);
tree=tools.ToolLearningInspection({sapienId:'58'});
assert(html(tree).includes('Use the channel ID.'));assert(html(tree).includes('Microsoft Teams'));
find(tree,n=>n.type==='button'&&n.props.className?.includes('analyse-learning-row')).props.onClick({currentTarget:{focus(){}}});
assert.equal(h.params.get('profile'),'profile-1','Opening saved learning preserves the profile selection route');
h.reset(['lessons','',0,{key:'58/profile-1',attempt:0,data:{profile,evidence:[]}}]);
tree=tools.Detail({sapienId:'58',profileId:'profile-1',close(){}});
const detailHtml=html(tree);
assert(detailHtml.includes('Microsoft Teams'));assert(detailHtml.includes('Exact tool:'));
assert(detailHtml.includes('their text is not included'),'Unavailable lesson text must not be called no learning');
assert(detailHtml.indexOf('What it learned')<detailHtml.indexOf('Tool documentation'));
assert(all(tree).some(n=>n.type==='details'&&html(n).includes('Long tool documentation')),'Documentation is secondary to learning');

// The detail view keeps source evidence accessible, with an explicit return path.
const evidenceRecord={id:'ev-1',available:true,content:'Channel ID was required.',provenance:{server:'teams',tool:'read_channel_messages'}};
h.reset(['lessons','',0,{key:'58/profile-1',attempt:0,data:{profile:{...profile,lessons:[{guidance:'Use the channel ID.'}]},evidence:[evidenceRecord]}}]);
const renderToolDetail=()=>{h.begin();return tools.Detail({sapienId:'58',profileId:'profile-1',close(){}});};
tree=renderToolDetail();
find(tree,n=>n.type==='button'&&n.props.children==='Evidence').props.onClick();
assert(html(renderToolDetail()).includes('Channel ID was required.'));
tree=renderToolDetail();find(tree,n=>n.type==='button'&&n.props.children==='What it learned').props.onClick();
assert(html(renderToolDetail()).includes('Use the channel ID.'));
assert.equal(find(renderToolDetail(),n=>n.type==='button'&&n.props.children==='What it learned').props['aria-pressed'],true);
for(const [query,total,expected] of [
  ['',0,'No saved tool learning yet'],['q=missing',0,'No tools match these filters'],['offset=25',2,'No tools on this page'],
]) {
  const queryKey=query?query+'&limit=25':'limit=25';
  h.reset(['',0,{key:'58?'+queryKey,attempt:0,data:{items:[],total,offset:query.includes('offset')?25:0,limit:25,next_offset:null,configured_mode:'active',as_of:null}}]);
  h.params=new URLSearchParams(query);
  tree=tools.ToolLearningInspection({sapienId:'58'});
  assert(html(tree).includes(expected));
}
h.reset(['',0,{key:'58?limit=25',attempt:0,error:{status:503,message:'Unavailable'}}]);
assert(html(tools.ToolLearningInspection({sapienId:'58'})).includes('Stored-data inspection is unavailable'));

const usage=await load('components/workspace/LlmUsageDialog.tsx',hooks,'export {UsageKindSection};');
h.reset();
tree=usage.UsageKindSection({kind:'llm',sapienId:'58',sapienName:'Sapien 58',compactDetails:true,onRetry(){},state:{loading:false,errors:[],global:null,sapien:{today:'2026-10-26',today_total:4,today_by_tier:{},today_by_purpose:{conversation:4},history:[{date:'2026-10-26',total:4}]}}});
const usageHtml=html(tree);
assert(usageHtml.indexOf('Recent daily per-sapien usage')>usageHtml.indexOf('</details>'),'Daily history stays outside the collapsed purpose breakdown');
assert(usageHtml.includes('UTC date'));

const wmPresentation=await load('components/analyse/workingMemoryPresentation.ts',`const sourceName=value=>({awareness_thought:'Recorded understanding',teams:'Teams',jira:'Jira'}[value]||value||'Source not supplied');`);
globalThis.analyseTest.wmPresentation=wmPresentation;
const memory=await load('components/analyse/WorkingMemoryAnalysis.tsx',hooks+`
const {activationBuckets,activationLabel,matchesMemory,memoryDate,memoryKind,memoryOrigin,memoryTimes}=globalThis.analyseTest.wmPresentation;
const sourceName=value=>value;
const useRememberedState=(_key,initial)=>h.useState(initial);
Dialog.Root=Dialog; Dialog.Portal=()=>null; Dialog.Overlay=()=>null; Dialog.Content=({children})=>children;
Dialog.Title=({children})=>children; Dialog.Description=({children})=>children; Dialog.Close=({children})=>children;
const DiagnosticDisclosure=({title,children})=>React.createElement('details',null,React.createElement('summary',null,title),children);
`, 'export {MemoryDetails, SnapshotDetails};');
const snapshot={wm:{entries:[{id:'memory-1',content:'Team prefers morning reviews',memory_source:'memory_unit',activation:0.7,tags:['team'],references:[]}]},sources:[],tags:[{value:'team',count:1}],references:[],summary:{}};
const memoryKey=JSON.stringify([58,'',['team'],'all',[],'activation']);
h.reset([false,{key:memoryKey,data:snapshot,loading:false},'', '',['team'],'all',[],'activation',null]);
tree=memory.WorkingMemoryAnalysis({sapienId:58,openEngram(){}});controls=find(tree,n=>n.type===Controls);
assert(primaryNames(controls).includes('memorySearch'));
assert(html(tree).includes('Team prefers morning reviews'));
assert(!html(tree).includes('Embedding cached'),'Embedding diagnostics do not occupy the list');
assert(!html(tree).includes('Snapshot statistics'),'Snapshot analysis is opened separately');
controls.props.filters[0].onRemove();assert.deepEqual(h.values[4],[],'Removing a visible tag clears its actual filter');

// Recorded timestamps are independent of age_seconds and the browser clock.
const jiraMemory={id:'jira-memory',memory_source:'awareness_thought',content:'Ben says staging needs a deployed version.',activation:0.48,age_seconds:null,last_used_at:'2026-11-13T16:41:12+00:00',metadata:{origin:{type:'jira',actor_name:'Ben Carter',issue_key:'SD-4',simulation_run_id:'run-1'},created_at:'2026-11-13T16:37:28+00:00'},provenance:{}};
const teamsMemory={...jiraMemory,id:'teams-memory',metadata:{origin:{type:'teams',actor_name:'Ben Carter',name:'channel:project:message-298',channel_id:'project',thread_id:'message-298',actor_ref:'simulation:run-1:teams:ben'},created_at:'2026-11-14T01:32:04+00:00'}};
assert.equal(wmPresentation.memoryTimes(jiraMemory).created,jiraMemory.metadata.created_at);
assert.equal(wmPresentation.memoryTimes({...jiraMemory,created_at:'2026-11-12T01:00:00Z'}).created,'2026-11-12T01:00:00Z','Explicit created time takes precedence');
for(const age of [null,undefined,0,NaN,-1])assert.equal(wmPresentation.memoryTimes({...jiraMemory,age_seconds:age}).activated,jiraMemory.last_used_at);
assert.equal(wmPresentation.memoryTimes({last_used_at:'bad',age_seconds:null}).activated,undefined);
assert.equal(wmPresentation.memoryTimes({last_used_at:'2026-11-13T10:00:00'}).activated,undefined,'Timezone-less timestamps are not silently interpreted');
assert.equal(wmPresentation.memoryTimes({last_used:0}).activated,'1970-01-01T00:00:00.000Z');
assert.equal(wmPresentation.memoryDate(undefined),'Not recorded');
assert.equal(wmPresentation.activationLabel({activation:null,score:null}),'Not recorded');
assert.equal(wmPresentation.memoryOrigin(jiraMemory).place,'SD-4');
assert.equal(wmPresentation.memoryOrigin(teamsMemory).service,'Teams');
assert.equal(wmPresentation.memoryOrigin(teamsMemory).simulation,true);
assert.equal(wmPresentation.memoryOrigin({metadata:null,provenance:'legacy'}).person,undefined);
for(const query of ['Ben Carter','jira','SD-4','Recorded understanding'])assert(wmPresentation.matchesMemory(jiraMemory,query));
assert(wmPresentation.matchesMemory(teamsMemory,'message-298'));
assert(!wmPresentation.matchesMemory(jiraMemory,'unrelated'));
const bucketCounts=wmPresentation.activationBuckets([{}, {activation:null},{activation:0},{activation:0.1},{activation:1},{activation:1.1}]).map(x=>x.count);
assert.equal(bucketCounts.reduce((a,b)=>a+b,0),3,'Unknown/out-of-range activation is not counted as zero or double counted at boundaries');
const wmDetailHtml=html(memory.MemoryDetails({entry:jiraMemory,focused:true,openEngram(){}}));
assert(wmDetailHtml.indexOf('Ben Carter')<wmDetailHtml.indexOf('Activation and time'));
assert(wmDetailHtml.includes('Jira'));assert(wmDetailHtml.includes('SD-4'));assert(wmDetailHtml.includes('From record metadata'));
assert(wmDetailHtml.includes('not necessarily Sapiens'));assert(!wmDetailHtml.includes('0s ago'));assert(!wmDetailHtml.includes('Not applicable'));
const ordinaryHtml=html(memory.MemoryDetails({entry:{id:'missing',memory_source:'unknown'},focused:false,openEngram(){}}));
assert(ordinaryHtml.includes('Content was not supplied'));assert(ordinaryHtml.includes('Origin not supplied'));assert(ordinaryHtml.includes('Not recorded'));
let openedEngram=false;
find(memory.MemoryDetails({entry:snapshot.wm.entries[0],focused:false,openEngram(){openedEngram=true;}}),node=>node.type==='button').props.onClick();assert(openedEngram);
for(const [query,entries,expected] of [['nothing',[jiraMemory],'No matching memories'],['',[],'No Working Memory records returned']]) {
  h.reset([false,{key:JSON.stringify([62,'',[],'all',[],'activation']),data:{wm:{entries}},loading:false},query]);
  assert(html(memory.WorkingMemoryAnalysis({sapienId:62,openEngram(){}})).includes(expected));
}
h.reset([false,{key:memoryKey,data:snapshot,loading:false}]);
assert(!html(memory.WorkingMemoryAnalysis({sapienId:62,openEngram(){}})).includes('Team prefers morning reviews'),'A previous Sapien snapshot cannot leak while the new request starts');

globalThis.analyseTest.recordRows=await load('components/analyse/recordRowInteraction.ts');
globalThis.analyseTest.questionTrace=await load('components/workspace/awarenessTrace.ts');
globalThis.analyseTest.questionDocuments=await load('components/analyse/feedbackEvidence.ts');
globalThis.analyseTest.questionPresentation=await load('components/analyse/questioningPresentation.ts','const {traceObject:object,traceText:text}=globalThis.analyseTest.questionTrace; const {feedbackDocumentText}=globalThis.analyseTest.questionDocuments;');
globalThis.analyseTest.questionClock=await load('components/analyse/awarenessPresentation.ts','const {activityView,traceObject,traceText}=globalThis.analyseTest.questionTrace;');
globalThis.analyseTest.questionDiagnostics=await load('components/analyse/DiagnosticPrimitives.tsx','const {useState,useId}=React;');
const questionDetail=await load('components/analyse/QuestioningDetail.tsx','const {useId}=React; const Link=({to,children})=>React.createElement("a",{href:to},children); const {DiagnosticBadge,DiagnosticDisclosure}=globalThis.analyseTest.questionDiagnostics; const {absoluteTime}=globalThis.analyseTest.questionClock; const {questionSourceLabel,questionStateLabel,questioningView}=globalThis.analyseTest.questionPresentation;');
globalThis.analyseTest.questionDetail=questionDetail;
globalThis.analyseTest.questionNavigation={scroll:new Map()};
globalThis.analyseTest.inquiryService={};
const inquiryPrelude=hooks+'const InquiryContext=()=>null; const {QuestioningDetail}=globalThis.analyseTest.questionDetail; const {absoluteTime}=globalThis.analyseTest.questionClock; const {questionQuery,updateQuestionQuery,questionSourceLabel,questionStateLabel}=globalThis.analyseTest.questionPresentation; const {hasSelectedRecordText,openRecordFromRow}=globalThis.analyseTest.recordRows; const useLocation=()=>({pathname:"/admin/analyse/questioning"}); const useNavigationMemory=()=>globalThis.analyseTest.questionNavigation; const inquiryService=globalThis.analyseTest.inquiryService;';
const inquiries=await load('components/analyse/InquiryInspection.tsx',inquiryPrelude,'export {InquiryList,RecordDetail};');
h.reset();tree=inquiries.InquiryList({sapienId:'58',kind:'curiosity',initialSource:''});
controls=find(tree,n=>n.type===Controls);
assert(all(controls.props.primary).some(n=>n.type==='select'),'Inquiry assessment filter remains immediately available');

// Questioning: reduced Sapien 66 record shapes observed in the live reader.
const qp=globalThis.analyseTest.questionPresentation;
const originalQuestion='Has Ravi provided a defined escalation path since I asked him about it?';
const questionItem={id:'question-66',question:originalQuestion,source:'awareness_engine',source_handle:'awareness:source',state:'answered',simulation_run_id:'simulation-66',created_at:'2026-11-03T15:29:01Z',job_id:'job-66',context:{},outcome:{
  assessment:{understanding:'No defined escalation path was found in the messages checked. Other conversations remain unknown.',reason:'The retrieved messages do not define a path.',evidence_refs:['action-66'],state:'completed'},
  evidence:[{id:'action-66',kind:'action',server:'teams',tool:'list-chat-messages',source:'teams.list-chat-messages',content:'[Derived summary; original retained, details may be omitted]\nThe recorded chat discusses assignment and readiness.',content_kind:'derived_summary',result_detail_truncated:true,is_error:false,observed_at:'2026-11-04T16:00:00Z'},
    {id:'question:question-66',kind:'original_impression',source:'questioning',content:originalQuestion}],
  context:[{id:'memory-66',kind:'internal_understanding',source:'working_memory',content:'Rashi previously asked Ravi about escalation boundaries.'}]}};
let questionView=qp.questioningView(questionItem);
assert.equal(questionView.cited.length,1);assert.equal(questionView.additional.length,1);
assert.equal(questionView.cited[0].timeLabel,'Observed');assert.equal(questionView.cited[0].derived,true);assert.equal(questionView.cited[0].partial,true);
assert(!questionView.cited[0].body.startsWith('[Derived'));
const questionHtml=html(React.createElement(questionDetail.QuestioningDetail,{item:questionItem,asOf:'2026-10-31T10:00:00Z'}));
for(const expected of ['No defined escalation path','Teams','Read chat messages','Evidence cited in the answer','Saved summary of the source','Simulation record','Supporting records from the later assessment']) assert(questionHtml.includes(expected),expected);
assert(questionHtml.indexOf('No defined escalation path')<questionHtml.indexOf('What prompted this question'),'The actual answer precedes missing-trigger metadata');
assert(!questionHtml.includes('No source context retained'),'Initial trigger availability is distinct from retained outcome evidence');
const openQuestion={...questionItem,id:'question-open',state:'open',question:'Do the acknowledgements include Priya’s clarification?',outcome:{},context:{
  content:'[list-channel-messages] did: '+JSON.stringify({value:[{from:{user:{displayName:'Ravi Menon'}},body:{contentType:'text',content:'Readiness is confirmed.'},createdDateTime:'2026-11-03T14:30:00Z',channelIdentity:{teamId:'sentinel-desk',channelId:'project'}}]}),
  items:[{kind:'observation',content:'The update does not specify how the separate requirement was addressed.',data:{outcome:{assessment:{state:'completed',understanding:'THIS IS AN OLDER ASSESSMENT'}}}}]}};
questionView=qp.questioningView(openQuestion);
assert.equal(questionView.answer,'','A nested completed assessment must not answer the new open question');
assert.equal(questionView.trigger[0].messages[0].author,'Ravi Menon');assert.equal(questionView.trigger[0].messages[0].location,'sentinel-desk / project');assert.equal(questionView.trigger[0].body,'');
const openHtml=html(React.createElement(questionDetail.QuestioningDetail,{item:openQuestion,asOf:''}));
const initialHtml=openHtml.split('Technical details')[0].replace(/<details[\s\S]*?<\/details>/g,'');
assert(initialHtml.includes('Ravi Menon')&&initialHtml.includes('Readiness is confirmed.'));
assert(!initialHtml.includes('createdDateTime')&&!initialHtml.includes('THIS IS AN OLDER ASSESSMENT'));
assert(initialHtml.includes('This question is still open'));
const longContext={...openQuestion,context:{items:Array.from({length:12},(_,i)=>({id:String(i),kind:'observation',content:'Saved context '+i}))}};
assert.equal(qp.questioningView(longContext).trigger.length,12,'No silent eight-item truncation');
assert.equal(qp.questioningView({...questionItem,outcome:{assessment:{evidence_refs:['other']},evidence:questionItem.outcome.evidence}}).cited.length,0,'Only exact stored evidence references create an answer connection');
assert.equal(qp.questionEvidence({content:'[list-chat-messages] did: {"value":['}).messages.length,0,'Do not repair incomplete JSON');
assert.equal(qp.questionEvidence({content:'Ravi said this is from Jira.'}).source,'','Names/services are not inferred from prose');
const issueEnvelope='[jira_get_issue] did: '+JSON.stringify({key:'SD-32',summary:'Coverage and reviewer delegation',status:'Proposed',description:'Verification remains separate.'});
assert.equal(qp.questionEvidence({content:issueEnvelope}).body,'Issue: SD-32\nCoverage and reviewer delegation\nRecorded status: Proposed\nVerification remains separate.');
assert.equal(qp.questionEvidence({content:'[list-chat-messages] did: {"value":[{"body":{"content":"One message"}},{"unknown":"Keep me"}]}'}).messages.length,0,'Keep the original mixed result instead of dropping unsupported entries');
const escapedQuestion=html(React.createElement(questionDetail.QuestioningDetail,{item:{...openQuestion,question:'<script>bad()</script>'},asOf:''}));
assert(escapedQuestion.includes('&lt;script&gt;'));assert(!escapedQuestion.includes('<script>'));
assert(qp.questioningView({...questionItem,context:{legacy:'Retained'},outcome:0}).unknownContext);
assert(qp.questioningView({...questionItem,outcome:false}).hasOutcome,'False is not missing');

// Whole-row opening preserves independent controls, text selection and native keyboard targets.
const rows=globalThis.analyseTest.recordRows;
let rowOpens=0, textSelected=false;
const rowDOM={ownerDocument:{defaultView:{getSelection:()=>({isCollapsed:!textSelected,anchorNode:{},focusNode:{}})}},contains:()=>true,querySelector:()=>({click(){rowOpens++;}})};
const rowEvent={currentTarget:rowDOM,target:{closest:()=>null},button:0,defaultPrevented:false};
rows.openRecordFromRow(rowEvent);assert.equal(rowOpens,1);
for(const tag of ['a','button','input','select','textarea','summary']) rows.openRecordFromRow({...rowEvent,target:{closest:()=>({tagName:tag})}});
for(const key of ['ctrlKey','metaKey','shiftKey','altKey','defaultPrevented']) rows.openRecordFromRow({...rowEvent,[key]:true});
rows.openRecordFromRow({...rowEvent,button:1});
textSelected=true;rows.openRecordFromRow(rowEvent);assert.equal(rowOpens,1,'Controls, modified clicks and copied text never open the row');textSelected=false;
const questionDefaults={limit:50,state:'',source:'',channel:'',delivery_state:''};
const questionPage={sapien_id:66,count:2,total:2,has_more:false,ordering:'created_at_desc',as_of:'2026-10-31T10:00:00Z',items:[questionItem,openQuestion],summary:{states:{answered:1,open:1},sources:{awareness_engine:2}}};
const questionKey=(params='',revision=0)=>{const q=qp.questionQuery(new URLSearchParams(params),'66');return JSON.stringify(['66','questioning',q.filters,q.offset,revision]);};
function setupQuestions(page=questionPage,params=''){h.reset([questionDefaults,0,0,page,null,null,questionKey(params)]);h.params=new URLSearchParams(params);}
const renderQuestions=()=>{h.begin();return inquiries.InquiryList({sapienId:'66',kind:'questioning'});};
setupQuestions();tree=renderQuestions();
assert.equal(all(tree).filter(n=>n.type==='table').length,1);assert.equal(all(tree).filter(n=>n.type==='th').length,5);
assert(html(tree).includes('View details'));assert(all(tree).filter(n=>n.type==='tr'&&n.props.onClick).length===2);
const questionContainer={dataset:{navScroll:'analyse-content'},scrollTop:620};h.refs[2].current={closest:()=>questionContainer,focus(){}};
let questionFocused=false;
const questionOpener={...rowDOM,isConnected:true,focus(){questionFocused=true;}};
find(tree,n=>n.props['data-record-open']).props.onClick({currentTarget:questionOpener});
assert.equal(h.params.get('record_id'),'question-66');assert.equal(h.params.get('questionFor'),'66');
assert.equal(globalThis.analyseTest.questionNavigation.scroll.get(`66:/admin/analyse/questioning?${h.params}:analyse-content`),620);
tree=renderQuestions();find(tree,n=>n.type==='button'&&n.props.children==='Next question').props.onClick();assert.equal(h.params.get('record_id'),'question-open');
tree=renderQuestions();find(tree,n=>n.type==='button'&&n.props.children==='Previous question').props.onClick();assert.equal(h.params.get('record_id'),'question-66');
tree=renderQuestions();find(tree,n=>n.type==='button'&&n.props.children==='Back to questions').props.onClick();assert(!h.params.has('record_id'));
find(tree,n=>n.props.className==='question-dialog').props.onCloseAutoFocus({preventDefault(){}});assert(questionFocused);
tree=renderQuestions();find(find(tree,n=>n.type===Controls).props.primary,n=>n.type==='select').props.onChange({target:{value:'open'}});
assert.equal(h.params.get('questionState'),'open');assert(!html(renderQuestions()).includes(originalQuestion),'Hide the previous filtered result immediately');
assert.equal(qp.questionQuery(new URLSearchParams('questionFor=65&record_id=old&questionState=open'),'66').selectedId,null);
assert.equal(qp.questionQuery(new URLSearchParams('questionLimit=500&questionOffset=-2'),'66').filters.limit,50);
const preserved=qp.updateQuestionQuery(new URLSearchParams('keep=yes&questionFor=66&questionState=open&questionOffset=50'),'66',{selectedId:'question-open'});
assert.equal(preserved.get('keep'),'yes');assert.equal(preserved.get('questionOffset'),'50');assert.equal(preserved.get('questionState'),'open');
setupQuestions({...questionPage,items:[],count:0,total:0},'questionState=stale');assert(html(renderQuestions()).includes('No questions match these filters'));
setupQuestions({...questionPage,items:[],count:0,total:0});assert(html(renderQuestions()).includes('No saved questions yet'));
// Read lifecycles: actual service calls are replaced with controlled promises, never live APIs.
globalThis.analyseTest.inquiryEffects=[];
const asyncInquiries=await load('components/analyse/InquiryInspection.tsx',inquiryPrelude.replace('useEffect=()=>{}','useEffect=fn=>globalThis.analyseTest.inquiryEffects.push(fn)'),'export {InquiryList,RecordDetail};');
let resolveQuestionList;
globalThis.analyseTest.inquiryService.list=()=>new Promise(resolve=>{resolveQuestionList=resolve;});
h.reset();asyncInquiries.InquiryList({sapienId:'66',kind:'questioning'});
const cancelQuestionList=globalThis.analyseTest.inquiryEffects.pop()();cancelQuestionList();
globalThis.analyseTest.inquiryService.list=async()=>({...questionPage,sapien_id:67,items:[]});
h.begin();asyncInquiries.InquiryList({sapienId:'67',kind:'questioning'});globalThis.analyseTest.inquiryEffects.pop()();
await new Promise(resolve=>setImmediate(resolve));
resolveQuestionList(questionPage);await new Promise(resolve=>setImmediate(resolve));
assert.equal(h.values[3].sapien_id,67,'A late Questioning page cannot replace the newly selected Sapien');
h.begin();assert(!html(asyncInquiries.InquiryList({sapienId:'67',kind:'questioning'})).includes(originalQuestion));
globalThis.analyseTest.inquiryService.list=async()=>{throw {status:503};};
h.reset();asyncInquiries.InquiryList({sapienId:'66',kind:'questioning'});globalThis.analyseTest.inquiryEffects.pop()();await new Promise(resolve=>setImmediate(resolve));
h.begin();assert(html(asyncInquiries.InquiryList({sapienId:'66',kind:'questioning'})).includes('Retry read'));
let resolveQuestionDetail;
globalThis.analyseTest.inquiryService.detail=()=>new Promise(resolve=>{resolveQuestionDetail=resolve;});
h.reset();asyncInquiries.RecordDetail({sapienId:'66',kind:'questioning',id:'question-66',onQuestion(){}});
const cancelQuestionDetail=globalThis.analyseTest.inquiryEffects.pop()();cancelQuestionDetail();
resolveQuestionDetail({sapien_id:66,item:questionItem});await new Promise(resolve=>setImmediate(resolve));
assert.equal(h.values[0],null,'Closing a reader ignores a late detail response');
for (const detail of [{sapien_id:65,item:questionItem},{sapien_id:66,item:{...questionItem,id:'wrong-question'}}]) {
  globalThis.analyseTest.inquiryService.detail=async()=>detail;
  h.reset();asyncInquiries.RecordDetail({sapienId:'66',kind:'questioning',id:'question-66',onQuestion(){}});globalThis.analyseTest.inquiryEffects.pop()();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.values[0],null);assert(h.values[1],'Mismatched Sapien/record detail is rejected');
}
globalThis.analyseTest.inquiryService.detail=async()=>({sapien_id:66,item:questionItem,as_of:'2026-10-31T10:00:00Z'});
h.reset();asyncInquiries.RecordDetail({sapienId:'66',kind:'questioning',id:'question-66',onQuestion(){}});globalThis.analyseTest.inquiryEffects.pop()();await new Promise(resolve=>setImmediate(resolve));
h.begin();assert(html(asyncInquiries.RecordDetail({sapienId:'66',kind:'questioning',id:'question-66',onQuestion(){}})).includes('No defined escalation path'));
console.log('Questioning checks passed: Sapien 66 evidence shapes, source/answer separation, complete context, row controls, text selection, filters, reader navigation and list-position preservation.');

// Closing a signal during a slow read must not reopen it when the reply arrives.
let resolveDetail;
globalThis.analyseTest.service={detail:()=>new Promise(resolve=>{resolveDetail=resolve;})};
globalThis.document={activeElement:null};globalThis.requestAnimationFrame=fn=>{fn();return 0;};
globalThis.analyseTest.Introduction=(await load('components/analyse/AnalyseIntroduction.tsx','const {useState,useId}=React;')).AnalyseIntroduction;
const bus=await load('pages/EngineBusPage.tsx',hooks+'const engineBusService=globalThis.analyseTest.service; const AnalyseIntroduction=globalThis.analyseTest.Introduction;');
h.reset([[{id:'signal-1',name:'Signal',producer:'awareness',status:'completed',occurred_at:new Date().toISOString()}],null,false,false,'',null,false,'',null,false,'',JSON.stringify(['58','']),'']);
const renderBus=()=>{h.begin();return bus.EngineBusPage({embedded:true});};
tree=renderBus();
find(tree,n=>n.type==='button'&&n.props.className?.startsWith('group grid')).props.onClick();
tree=renderBus();find(tree,n=>n.props.className==='analyse-detail-back').props.onClick();
resolveDetail({signal:{id:'signal-1'},deliveries:[]});await new Promise(resolve=>setImmediate(resolve));
assert(!all(renderBus()).some(n=>n.props['aria-label']==='Signal detail'),'Late detail result is ignored after closing');
// Saved content stays visible even when it does not use the newest summary shape.
const {InquiryContext}=await load('components/analyse/InquiryContext.tsx');
for (const record of [
  {context:'Maya asked about the meeting.',outcome:'The meeting is on Friday.',source:'Maya asked',answer:'meeting is on Friday'},
  {context:{content:'Meeting question'},outcome:{assessment:{understanding:'Friday confirmed'}},source:'Meeting question',answer:'Friday confirmed'},
  {context:{legacy_source:'Old source'},outcome:{answer:'Old answer'},source:'Old source',answer:'Old answer'},
]) {
  const result=html(React.createElement(InquiryContext,record));
  assert(result.includes(record.source));assert(result.includes(record.answer));
  assert(!result.includes('No recorded outcome retained'));
}
for (const empty of [null,undefined,'   ',{},[]]) {
  const result=html(React.createElement(InquiryContext,{context:empty,outcome:empty}));
  assert(result.includes('No source context retained'));assert(result.includes('No recorded outcome retained'));
}
for (const value of [false,0]) assert(!html(React.createElement(InquiryContext,{context:null,outcome:value})).includes('No recorded outcome retained'));

// Exercise the real graph component's Legend handler through its state sequence.
const graph=await load('components/engram/EngramGraph.tsx',hooks+'const MECH_COLORS={},fmtId=id=>id;');
h.reset();
const renderGraph=()=>{h.begin();return graph.EngramGraph({sapienId:58});};
const legend=tree=>find(tree,n=>n.type==='button'&&n.props.children==='Legend');
legend(renderGraph()).props.onClick();assert.equal(legend(renderGraph()).props['aria-expanded'],true);
h.values[5]={id:'node-1',content:'Memory',memory_type:'episodic'};
legend(renderGraph()).props.onClick();assert.equal(legend(renderGraph()).props['aria-expanded'],true,'Legend opens from node details even if it was open earlier');
assert.equal(h.values[5],null);
legend(renderGraph()).props.onClick();assert.equal(legend(renderGraph()).props['aria-expanded'],false);

// Commit the real navigation hook's layout effects against replaced list nodes.
globalThis.analyseTest.layoutEffects=[];
const readers=await load('components/workspace/ContextReader.tsx',`
const {h}=globalThis.analyseTest;
const useRef=h.useRef,useState=h.useState,useEffect=()=>{};
const useLayoutEffect=effect=>globalThis.analyseTest.layoutEffects.push(effect);
`);
h.reset();let focused='',options;
const row={dataset:{recordId:'goal-2'},focus:value=>{focused='row';options=value;}};
const heading={focus:()=>{focused='heading';}},back={focus:()=>{focused='back';}};
const root={querySelector:selector=>selector==='[data-reader-back]'?back:heading};
const readerFor=(selection,scope=58)=>{h.begin();return readers.useListReaderNavigation(selection,scope);};
const commit=()=>{for(const effect of globalThis.analyseTest.layoutEffects.splice(0))effect();};
let reader=readerFor(null);reader.container.current=root;reader.list.current={scrollTop:420,querySelectorAll:()=>[row]};commit();
reader.remember('goal-2');reader=readerFor('goal-2');reader.list.current=null;commit();assert.equal(focused,'back');
reader=readerFor(null);reader.list.current={scrollTop:0,querySelectorAll:()=>[row]};commit();
assert.equal(focused,'row');assert.deepEqual(options,{preventScroll:true});assert.equal(reader.list.current.scrollTop,420);
reader.remember('goal-2');readerFor('goal-2');commit();reader=readerFor(null);reader.list.current={scrollTop:0,querySelectorAll:()=>[]};commit();assert.equal(focused,'heading','A removed or filtered-out goal falls back to the list heading');
reader.remember('goal-2');readerFor('goal-2');commit();reader=readerFor(null,59);reader.list.current={scrollTop:0,querySelectorAll:()=>[row]};commit();assert.equal(focused,'heading');assert.equal(reader.list.current.scrollTop,0,'A different Sapien never inherits the old list position');
// Analyse Goals has a separate presentation; workspace GoalsPanel is not used.
globalThis.analyseTest.goalReaders=readers;
globalThis.analyseTest.goalService={};
globalThis.analyseTest.goalWorkflow=await load('utils/goalPresentation.ts');
globalThis.analyseTest.goalPresentation=await load('components/analyse/goalInspectionPresentation.ts', 'const {traceObject,traceText}=globalThis.analyseTest.questionTrace; const {questionEvidence}=globalThis.analyseTest.questionPresentation;');
globalThis.analyseTest.goalRecordUI=await load('components/analyse/GoalRecord.tsx', `
const useState=globalThis.analyseTest.h.useState, useRef=globalThis.analyseTest.h.useRef, useId=()=>"goal-record";
const {sourceName}=globalThis.analyseTest.goalReaders;
const {workflowLifecycle,workflowState}=globalThis.analyseTest.goalWorkflow;
const {DiagnosticDisclosure,DiagnosticText}=globalThis.analyseTest.questionDiagnostics;
const {absoluteTime,assessmentLabel}=globalThis.analyseTest.questionClock;
const {completion,contextCount,goalEvidenceGroups,goalExcerpt,goalInspection,goalText,planSummary}=globalThis.analyseTest.goalPresentation;
`);
const goalPrelude=hooks+`
const useId=()=>"goal-request";
const {sourceName}=globalThis.analyseTest.goalReaders;
const {GoalRecord,GoalState}=globalThis.analyseTest.goalRecordUI;
const {completion,goalExcerpt,goalTargets,planSummary}=globalThis.analyseTest.goalPresentation;
const {absoluteTime}=globalThis.analyseTest.questionClock;
const {hasSelectedRecordText}=globalThis.analyseTest.recordRows;
const useListReaderNavigation=()=>({container:{current:null},list:{current:null},remember:()=>{}});
const useRememberedState=(_key,initial)=>h.useState(initial);
// Goal request tests isolate presentation and submission after the availability check.
const useGoalChangeGuard=()=>({dialog:null,checking:false,openIfAllowed:async open=>open(),handleError:()=>false});
const goalsService=globalThis.analyseTest.goalService;
`;
const goalsUI=await load('components/analyse/AnalyseGoals.tsx',goalPrelude,'export {GoalRecord, GoalRequest, GoalReader, GoalActions, planSummary, completion, useGoalRead};');
const goalRecord={id:'goal-1',description:'Prepare the release',state:'waiting',finished:false,retired:false,progress:null,motivation:'The team needs a release checklist.',source:'user',owner:'Levi',creator:'Maya',requested_by:'Maya',review_enabled:true,review_at:null,updated_at:'2026-10-27T10:00:00Z',metadata:{},evidence_refs:[]};
const planRecord={...goalRecord,id:'plan-1',description:'Confirm the release checks',tasks:[{id:'step-1',description:'Check the build',state:'failed',finished:true,result:'Build failed in CI.',evidence_refs:['build-42']},{id:'step-2',description:'Review tests',state:'waiting',finished:null,result:'',evidence_refs:[]}]};
assert.equal(goalsUI.planSummary(null),'No plan recorded');
assert.equal(goalsUI.planSummary({...planRecord,tasks:[]}),'Plan has no recorded steps');
assert.equal(goalsUI.planSummary(planRecord),'1 of 2 steps marked finished · 1 unknown');
assert.equal(goalsUI.completion({finished:null}),'Completion unknown');
const goalDetail={goal:goalRecord,current_plan:planRecord,context:null,plan_context:null,history:[],attention:{request_id:'new',resolved_id:'old',requested_at:'2026-10-27T10:01:00Z',resolved_at:'2026-10-27T10:00:00Z',outcome:{assessment:{understanding:'Build failed.',remaining:'Fix CI.'}}}};
h.reset();
let goalHtml=html(goalsUI.GoalRecord({detail:goalDetail,request:{sapienId:58,goalId:'goal-1',onAccepted(){}}}));
for(const expected of ['Prepare the release','Last retained assessment','A newer review was requested','Fix CI.','Build failed in CI.','Completion unknown'])assert(goalHtml.includes(expected),expected);
assert(!goalHtml.includes('line-through'));
assert(goalHtml.includes('Current plan'));assert(!goalHtml.includes('History &amp; record details'),'The initial view does not stack the record history beneath the plan');
h.reset();goalHtml=html(goalsUI.GoalRecord({detail:{...goalDetail,current_plan:null}}));
assert(!goalHtml.includes('0/0'));assert(goalHtml.includes('No plan recorded for this goal.'));
h.reset([0,{key:'58/open',loading:false,data:{goals:[{...goalRecord,current_plan:planRecord}],count:1}}]);
tree=goalsUI.AnalyseGoals({sapienId:58});
assert(html(tree).includes('Up to 30 goals'));assert(html(tree).includes('Search and source filter this loaded set'));
find(tree,n=>n.props['data-record-id']==='goal-1').props.onClick({detail:0});assert.equal(h.params.get('goal'),'goal-1');
h.begin();tree=goalsUI.AnalyseGoals({sapienId:58});
controls=find(tree,n=>n.type===Controls);
find(controls.props.primary,n=>n.type==='input').props.onChange({target:{value:'release'}});
assert.equal(h.params.get('goal'),'goal-1','Typing filters must not steal focus by closing the reader');
find(controls.props.primary,n=>n.type==='button'&&n.props.children==='Finished').props.onClick();
assert.equal(h.params.get('goalView'),'finished');assert.equal(h.params.has('goal'),false);
h.reset([0,{key:'58/open',loading:false,data:{goals:[goalRecord]}}]);
assert(!html(goalsUI.AnalyseGoals({sapienId:59})).includes('Prepare the release'),'Sapien switches never show old list data');

// Submit the real request handlers against a stub service; no production writes.
let writes=[],acceptedRequests=0;
globalThis.analyseTest.goalService.comment=async (...args)=>{writes.push(args);return {queued:true};};
globalThis.analyseTest.goalService.replan=async (...args)=>{writes.push(args);};
for(const scope of ['goal','plan','step','revise']) {
  h.reset([true,'  Review the failed build.  ',false,'','']);
  tree=goalsUI.GoalRequest({sapienId:58,goalId:'goal-1',scope,stepId:scope==='step'?'step-1':undefined,onAccepted:()=>acceptedRequests++});
  find(tree,n=>n.type==='form'||n.type===globalThis.analyseTest.AutoFilterForm).props.onSubmit({preventDefault(){}});
  find(tree,n=>n.type==='form'||n.type===globalThis.analyseTest.AutoFilterForm).props.onSubmit({preventDefault(){}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(writes.length,1,'Rapid double submit is ignored');
  assert.deepEqual(writes[0],scope==='revise'?[58,'goal-1','Review the failed build.']:[58,'goal-1',{comment:'Review the failed build.',scope,...(scope==='step'?{step_id:'step-1'}:{})}]);
  assert.match(h.values[4],scope==='revise'?/not been confirmed/:/queued/);
  writes=[];
}
assert.equal(acceptedRequests,4);
globalThis.analyseTest.goalService.comment=async()=>{throw Error('Try again later');};
h.reset([true,'Keep my draft',false,'','']);
tree=goalsUI.GoalRequest({sapienId:58,goalId:'goal-1',scope:'goal',onAccepted:()=>{throw Error('Should not run');}});
find(tree,n=>n.type==='form'||n.type===globalThis.analyseTest.AutoFilterForm).props.onSubmit({preventDefault(){}});await new Promise(resolve=>setImmediate(resolve));
assert.equal(h.values[1],'Keep my draft');assert.equal(h.values[3],'Try again later');assert.equal(h.values[2],false);
for(const [query,data,error,expected] of [
  ['',{goals:[]},undefined,'No open goals returned'],
  ['goalSearch=unknown',{goals:[goalRecord]},undefined,'No goals match these filters'],
  ['',undefined,'Backend unavailable','Backend unavailable'],
]) {
  h.reset([0,{key:'58/open',loading:false,data,error}]);h.params=new URLSearchParams(query);
  assert(html(goalsUI.AnalyseGoals({sapienId:58})).includes(expected));
}
// Drive the real polling effect through a goal switch and a failed refresh.
globalThis.analyseTest.goalEffects=[];
const goalHooks=await load('components/analyse/AnalyseGoals.tsx',goalPrelude.replace('useEffect=()=>{}','useEffect=fn=>globalThis.analyseTest.goalEffects.push(fn)'),'export {useGoalRead, GoalReader};');
const originalDocument=globalThis.document,originalInterval=globalThis.setInterval,originalClearInterval=globalThis.clearInterval;
let intervals=new Map(),timerId=0,listeners=new Set();
globalThis.document={visibilityState:'visible',addEventListener:(_,fn)=>listeners.add(fn),removeEventListener:(_,fn)=>listeners.delete(fn)};
globalThis.setInterval=fn=>{intervals.set(++timerId,fn);return timerId;};globalThis.clearInterval=id=>intervals.delete(id);
h.reset();let oldResolve;
goalHooks.useGoalRead('old',()=>new Promise(resolve=>oldResolve=resolve));
const oldCleanup=globalThis.analyseTest.goalEffects.pop()();oldCleanup();
h.begin();goalHooks.useGoalRead('new',async()=>({description:'New goal'}));
const newCleanup=globalThis.analyseTest.goalEffects.pop()();await new Promise(resolve=>setImmediate(resolve));
oldResolve({description:'Old goal'});await new Promise(resolve=>setImmediate(resolve));
assert.equal(h.values[1].data.description,'New goal');newCleanup();
h.begin();goalHooks.useGoalRead('new',async()=>{throw Error('Refresh failed');});
const failedCleanup=globalThis.analyseTest.goalEffects.pop()();await new Promise(resolve=>setImmediate(resolve));
assert.equal(h.values[1].data.description,'New goal');assert.equal(h.values[1].error,'Refresh failed');failedCleanup();
for(const received of [{...goalRecord,id:'different',sapien_id:66},{...goalRecord,sapien_id:67}]) {
  h.reset();globalThis.analyseTest.goalService.getGoal=async()=>({goal:received,current_plan:null});
  goalHooks.GoalReader({sapienId:66,goalId:'goal-1',close(){}});
  const cleanups=globalThis.analyseTest.goalEffects.splice(0).map(effect=>effect());
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.values[1].data,undefined);assert(h.values[1].error.includes('does not match the selected goal and Sapien'));
  for(const cleanup of cleanups)if(typeof cleanup==='function')cleanup();
}
assert.equal(intervals.size,0);assert.equal(listeners.size,0);
globalThis.document=originalDocument;globalThis.setInterval=originalInterval;globalThis.clearInterval=originalClearInterval;

// Sapien 66's no-plan records, plus isolated saved-plan cases (no live writes).
const gp=globalThis.analyseTest.goalPresentation;
const evidenceId='185eef2d-4eba-468d-96ff-6e9766a20423';
const contextId='context:'+'a'.repeat(64);
const coverageText=`Coordinate authorized review coverage for Aisha’s absence under SD-32. First obtain Marcus’s confirmation of the dates. Do not represent coverage as authorized while the conditions remain unmet. [${evidenceId}] [Evidence: ${contextId}; ${evidenceId}]`;
assert.deepEqual(gp.goalText(coverageText).refs,[evidenceId,contextId]);
assert(gp.goalText(coverageText).text.includes('Do not represent coverage as authorized'));
for(const qualification of ['[SD-32]','[redacted]','[truncated]','[Human approval required]',`[${evidenceId}; approval required]`]) assert(gp.goalText(qualification).text.includes(qualification),'Only entire ID-only citations may move out of prose');
assert(gp.goalExcerpt(coverageText).endsWith('…'));assert(!gp.goalExcerpt(coverageText).includes(evidenceId));
const emptyContext={facts:[],decisions:[],assumptions:[],open_questions:[]};
const noPlan66={goal:{...goalRecord,sapien_id:66,description:coverageText,state:'pending',motivation:'',progress:0},current_plan:null,context:emptyContext,plan_context:null,history:[],attention:null};
const renderGoal=(detail,section='situation',evidenceKey='')=>{h.reset([section,evidenceKey]);return html(goalsUI.GoalRecord({detail}));};
goalHtml=renderGoal(noPlan66);
assert(goalHtml.includes('No assessment was supplied.'));assert(goalHtml.includes('No plan recorded for this goal.'));
assert(!goalHtml.includes('<h3>Current plan</h3>'));assert(!goalHtml.includes('<h3>Supporting information</h3>'));
assert(!goalHtml.includes('Reported progress:'));assert(renderGoal(noPlan66,'record').includes('Reported progress: 0%'));
const descriptionHtml=goalHtml.match(/<div class="ag-description">([\s\S]*?)<\/div>/)[1];
assert(!descriptionHtml.includes(evidenceId));assert(descriptionHtml.includes('conditions remain unmet'));
assert(renderGoal(noPlan66,'record').includes(evidenceId),'Original references remain available in record details');
assert(!/<h2>[^<]*Coordinate/.test(goalHtml),'Long goal text is body text, not an oversized heading');
assert(!goalHtml.includes('<table'),'Goal detail stays an inspection reader, not a forced table');

const finished66={...noPlan66,goal:{...noPlan66.goal,description:'Review Jira details and discussions for SD-1 through SD-32.',finished:true,progress:1},attention:{request_id:'same',resolved_id:'same',resolved_at:'2026-11-07T01:17:00Z',outcome:{assessment:{state:'completed',understanding:'The review is complete. No issue statuses or approvals were changed.',evidence_refs:['jira-read']},evidence:[{id:'jira-read',kind:'action',server:'jira',tool:'jira_get_comments',is_error:false,content:'Retrieved comments for SD-32.'}]}}};
goalHtml=renderGoal(finished66);
assert(renderGoal(finished66,'record').includes('Marked finished; the saved workflow state is “pending”'));
assert(renderGoal(finished66,'record').includes('Reported progress: 100%'));assert(goalHtml.includes('No issue statuses or approvals were changed.'));
assert(renderGoal(finished66,'evidence').includes('Cited in the recorded assessment'));assert(renderGoal(finished66,'evidence').includes('Retrieved comments for SD-32.'));
assert(!goalHtml.includes('Retrieved comments for SD-32.'),'The situation does not repeat its source evidence');
assert(goalHtml.includes(globalThis.analyseTest.questionClock.absoluteTime(finished66.attention.resolved_at)),'Goal assessment time uses the shared timezone formatter');
assert(!/data-tone="success"/.test(goalHtml),'A finished flag is not independently verified success');

const plannedDetail={...goalDetail,goal:{...goalRecord,sapien_id:66},current_plan:{...planRecord,tasks:[...planRecord.tasks,{id:'s3',description:'Follow up <script>alert(1)</script>',state:'pending',finished:false,result:'Approval is still required.',evidence_refs:[]}]},context:{...emptyContext,open_questions:[{id:'q',question:'Who can approve?',resolved_at:null}],decisions:[{decision:'Wait for review',rationale:'Approval not received',at:null}]}};
goalHtml=renderGoal(plannedDetail);
assert(goalHtml.includes('saved plan order, not a history of execution'));
assert(goalHtml.includes('Recorded result'));assert(goalHtml.includes('Build failed in CI.'));assert(goalHtml.includes('No result recorded for this step.'));
assert(goalHtml.includes('Completion unknown'));assert(!goalHtml.includes('<script>'));assert(goalHtml.includes('&lt;script&gt;'));
assert(renderGoal(plannedDetail,'evidence').includes('Who can approve?'));assert(renderGoal(plannedDetail,'evidence').includes('Wait for review'));
assert(!goalHtml.includes('0%'),'Missing progress is not zero');
const emptyPlanHtml=renderGoal({...noPlan66,current_plan:{...planRecord,tasks:[]}});
assert(emptyPlanHtml.includes('Plan has no recorded steps'));assert(!emptyPlanHtml.includes('0 of 0'));
assert.deepEqual(gp.goalTargets(null).map(t=>t.scope),['goal']);
assert.deepEqual(gp.goalTargets(planRecord).map(t=>t.scope),['goal','plan','step','step']);

// Sapien 71's waiting review: retrieved messages and guidance must not look
// like fresh actions. The API's workflow state and assessment remain distinct.
const pending71={...noPlan66,goal:{...noPlan66.goal,sapien_id:71,description:'Record the customer-source authorization as pending in the case or record Sofia identifies.'},history:[{reason:'Goal recorded',actor:'awareness',operation:'create',at:'2026-11-06T09:00:00Z'}],attention:{
  request_id:'resolved-71',resolved_id:'resolved-71',resolved_at:'2026-11-06T11:04:31Z',outcome:{
    assessment:{state:'waiting',remaining:'A specific case or record must be identified before the pending status can be entered.',understanding:'No separate record was changed; the pending entry remains unmade until a target is identified.',reason:'The request does not authorize an unspecified update.',evidence_refs:['input-71','message-71','read-71']},
    evidence:[
      {id:'input-71',kind:'original_impression',source:'goal',content:'Reconsider the goal using its original request and current evidence.'},
      {id:'read-71',kind:'context',source:'motor',content_kind:'derived_summary',content:'Earlier Teams messages established the requested status, but no record identifier was supplied.',evidence:{server:'teams',tool:'list-chat-messages'}},
      {id:'message-71',kind:'context',source:'user',content:'I do not have a separate case or record identifier to give you.',event_at:'2026-11-06T08:31:44Z'},
      {id:'guidance-71',kind:'context',source:'tool_learning_engine',content:'Earlier Jira guidance: retrieve edit fields before preparing an update.',evidence:{server:'jira',tool:'jira_get_issue'}},
      {id:'other-71',kind:'context',source:'stream',content:'Earlier saved understanding of the pending request.'},
    ],
  },
}};
const inspected71=gp.goalInspection(pending71);
assert.equal(inspected71.state,'waiting');assert.equal(inspected71.evidence[3].category,'guidance');
assert.equal(inspected71.evidence[1].label,'Earlier tool activity');assert(inspected71.evidence[1].title.startsWith('Earlier: Teams'));
assert.equal(inspected71.evidence[2].title,'Earlier message','Do not infer a sender from the prose');
assert.deepEqual(gp.goalEvidenceGroups(inspected71.evidence).map(g=>[g.key,g.entries.length]),[['cited',2],['other',1],['guidance',1],['input',1]]);
goalHtml=renderGoal(pending71);
for(const phrase of ['Waiting','Workflow state: pending',pending71.attention.outcome.assessment.remaining,pending71.attention.outcome.assessment.understanding])assert(goalHtml.includes(phrase),phrase);
assert(goalHtml.indexOf('What remains')<goalHtml.indexOf('What Sapiens understood'),'Lead with the unresolved work');
assert(!goalHtml.includes('Earlier Jira guidance:'),'The initial view contains no guidance dump');
assert(!goalHtml.includes('Goal change history'),'History has its own view');

h.reset();const actionNode=React.createElement('div',{'data-goal-actions':true},'Action form');
const drawGoal=()=>{h.begin();return goalsUI.GoalRecord({detail:pending71,actions:actionNode});};
tree=drawGoal();let focusedEvidence=false;h.refs[0].current={focus(){focusedEvidence=true;}};
find(tree,n=>n.type==='button'&&n.props.children[0]==='Inspect the evidence (').props.onClick();
assert(focusedEvidence,'The shortcut moves keyboard focus to the evidence view control');
tree=drawGoal();assert.equal(find(tree,n=>n.props['aria-label']==='Evidence').props.role,'region');
assert.equal(find(tree,n=>n.props.children===actionNode).props.hidden,true,'Request forms stay mounted while hidden, retaining pending submissions');
assert(html(tree).includes('Source: Teams'));assert(html(tree).includes('Saved summary of the source'));
assert.equal(all(tree).filter(n=>n.type==='option').length,5,'Every saved record remains selectable');
find(tree,n=>n.type==='select').props.onChange({target:{value:inspected71.evidence[3].key}});
tree=drawGoal();goalHtml=html(tree);
assert(goalHtml.includes('This does not establish that the tool was used for this goal.'));
assert(goalHtml.includes('Earlier Jira guidance: retrieve edit fields'));
assert(!goalHtml.includes('Source: user'),'Only one evidence record is expanded');
find(tree,n=>n.type==='button'&&n.props.children==='Record details').props.onClick();
tree=drawGoal();assert(html(tree).includes('Goal change history (1)'));
assert(html(tree).includes('Full saved record, evidence &amp; state rules'));
find(tree,n=>n.type==='button'&&n.props.children==='Situation & plan').props.onClick();
tree=drawGoal();assert.equal(find(tree,n=>n.props.children===actionNode).props.hidden,false);
assert(html(tree).includes(pending71.attention.outcome.assessment.remaining));

// An unknown record shape is retained, duplicate IDs do not hide entries, and
// refresh may remove the selected entry without leaving a broken inspector.
const duplicateDetail={...pending71,attention:{...pending71.attention,outcome:{evidence:[
  {id:'same',content:'First retained record'}, {id:'same',content:'Second retained record'},
]}}};
const duplicates=gp.goalInspection(duplicateDetail).evidence;
assert.equal(new Set(duplicates.map(entry=>entry.key)).size,2);
assert(renderGoal(duplicateDetail,'evidence',duplicates[1].key).includes('Second retained record'));
assert(renderGoal(duplicateDetail,'evidence','removed-key').includes('First retained record'));
assert(renderGoal(noPlan66,'evidence').includes('No evidence records were supplied'));
const longGoal={...noPlan66,goal:{...noPlan66.goal,description:'Long recorded qualification. '.repeat(90)}};
assert(renderGoal(longGoal).includes('Show full text'));assert(renderGoal(longGoal,'record').includes(longGoal.goal.description));

// Plan and step requests keep the original API scopes, and do not silently retarget after refresh.
globalThis.analyseTest.goalService.comment=async(...args)=>{writes.push(args);return {queued:true};};
for(const target of gp.goalTargets(planRecord)) {
  writes=[];h.reset([true,'Keep this qualification.',false,'','',target.key]);
  tree=goalsUI.GoalRequest({sapienId:66,goalId:'goal-1',scope:'goal',targets:gp.goalTargets(planRecord),onAccepted(){}});
  find(tree,n=>n.type==='form'||n.type===globalThis.analyseTest.AutoFilterForm).props.onSubmit({preventDefault(){}});await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(writes[0],[66,'goal-1',{comment:'Keep this qualification.',scope:target.scope,...(target.stepId?{step_id:target.stepId}:{})}]);
}
writes=[];h.reset([true,'Do not lose my draft.',false,'','','step:plan-1:step-1']);
tree=goalsUI.GoalRequest({sapienId:66,goalId:'goal-1',scope:'goal',targets:gp.goalTargets(null),onAccepted(){}});
find(tree,n=>n.type==='form'||n.type===globalThis.analyseTest.AutoFilterForm).props.onSubmit({preventDefault(){}});await new Promise(resolve=>setImmediate(resolve));
assert.equal(writes.length,0);assert.equal(h.values[1],'Do not lose my draft.');
assert(html(tree).includes('The plan changed. Choose a target'));
h.reset();const actionsHtml=html(goalsUI.GoalActions({request:{sapienId:66,goalId:'goal-1',onAccepted(){}},plan:planRecord}));
assert.equal((actionsHtml.match(/<button /g)||[]).length,2,'A single information form and a separate plan review action replace repeated per-step controls');
assert(actionsHtml.includes('Request a plan review'));assert(!actionsHtml.includes('Ask to revise the plan'));

// The same list filters persist during adjacent navigation; a deep link outside the list has no guessed neighbours.
h.reset([0,{key:'66/open',loading:false,data:{goals:[noPlan66.goal,{...noPlan66.goal,id:'goal-2'}],count:2}}]);
h.params=new URLSearchParams('goal=goal-1&goalView=open&goalSource=user');
tree=goalsUI.AnalyseGoals({sapienId:66});
assert.equal(find(tree,n=>n.props.className==='ag-list-controls').props.hidden,true,'Goal filters no longer crowd the selected reader');
let readerNode=find(tree,n=>n.type===goalsUI.GoalReader);
assert.equal(readerNode.props.previous,undefined);readerNode.props.next();assert.equal(h.params.get('goal'),'goal-2');assert.equal(h.params.get('goalSource'),'user');
h.begin();tree=goalsUI.AnalyseGoals({sapienId:66});readerNode=find(tree,n=>n.type===goalsUI.GoalReader);assert.equal(readerNode.props.next,undefined);readerNode.props.previous();assert.equal(h.params.get('goal'),'goal-1');
h.params.set('goal','external-record');h.begin();readerNode=find(goalsUI.AnalyseGoals({sapienId:66}),n=>n.type===goalsUI.GoalReader);assert.equal(readerNode.props.next,undefined);assert.equal(readerNode.props.previous,undefined);
readerNode.props.close();assert(!h.params.has('goal'));assert.equal(h.params.get('goalSource'),'user');
// The real shared memory hook retains drafts across reader remounts, scoped to Sapien and goal.
globalThis.analyseTest.goalDraftMemory={views:new Map(),scroll:new Map(),destinations:new Map()};
globalThis.analyseTest.goalMemory=await load('components/navigation/NavigationState.tsx',`
const {createContext}=React;const useState=globalThis.analyseTest.h.useState,useCallback=fn=>fn;
const useContext=()=>globalThis.analyseTest.goalDraftMemory;const useAuth=()=>({user:null});
`);
const goalsWithDrafts=await load('components/analyse/AnalyseGoals.tsx',goalPrelude.replace('const useRememberedState=(_key,initial)=>h.useState(initial);','const {useRememberedState}=globalThis.analyseTest.goalMemory;'),'export {GoalRequest};');
const draftRequest=(sapienId,goalId)=>{h.reset([true]);return goalsWithDrafts.GoalRequest({sapienId,goalId,scope:'goal',targets:gp.goalTargets(planRecord),onAccepted(){}});};
tree=draftRequest(66,'goal-1');find(tree,n=>n.type==='textarea').props.onChange({target:{value:'Retain the step qualification.'}});find(tree,n=>n.type==='select').props.onChange({target:{value:'step:plan-1:step-1'}});
tree=draftRequest(66,'other-goal');assert.equal(find(tree,n=>n.type==='textarea').props.value,'');
tree=draftRequest(67,'goal-1');assert.equal(find(tree,n=>n.type==='textarea').props.value,'');
tree=draftRequest(66,'goal-1');assert.equal(find(tree,n=>n.type==='textarea').props.value,'Retain the step qualification.');assert.equal(find(tree,n=>n.type==='select').props.value,'step:plan-1:step-1');
globalThis.analyseTest.goalDraftMemory={views:new Map(),scroll:new Map(),destinations:new Map()};
assert.equal(find(draftRequest(66,'goal-1'),n=>n.type==='textarea').props.value,'','A fresh session does not inherit drafts');
console.log('Goals checks passed: Sapien 71 assessment and earlier-context separation; selectable evidence; reader views and preserved request forms; no-plan, saved/empty/failed plans; timestamps, filters, navigation and unchanged request scopes.');
// Working Memory ignores late reads on filter changes/unmount and keeps data
// during a failed refresh. Exercise the actual effect and service call options.
globalThis.analyseTest.wmEffects=[];
globalThis.analyseTest.wmService={getWorkingMemory:async()=>snapshot};
const memoryAsync=await load('components/analyse/WorkingMemoryAnalysis.tsx',hooks.replace('useEffect=()=>{}','useEffect=fn=>globalThis.analyseTest.wmEffects.push(fn)')+`
const {activationBuckets,activationLabel,matchesMemory,memoryDate,memoryKind,memoryOrigin,memoryTimes}=globalThis.analyseTest.wmPresentation;
const sourceName=value=>value;
const useRememberedState=(_key,initial)=>h.useState(initial);
const engramService=globalThis.analyseTest.wmService;
Dialog.Root=Dialog; Dialog.Portal=()=>null; Dialog.Overlay=()=>null; Dialog.Content=({children})=>children;
`);
h.reset();let resolveMemory;let memoryReadOptions;
globalThis.analyseTest.wmService.getWorkingMemory=(_id,options)=>{memoryReadOptions=options;return new Promise(resolve=>resolveMemory=resolve);};
memoryAsync.WorkingMemoryAnalysis({sapienId:62,openEngram(){}});
const cancelMemory=globalThis.analyseTest.wmEffects.pop()();cancelMemory();
assert.equal(memoryReadOptions.limit,100);assert.equal(memoryReadOptions.includeMetadata,true);assert.equal(memoryReadOptions.includeContent,true);
globalThis.analyseTest.wmService.getWorkingMemory=async()=>({wm:{entries:[jiraMemory]}});
h.begin();memoryAsync.WorkingMemoryAnalysis({sapienId:62,openEngram(){}});
const cleanMemory=globalThis.analyseTest.wmEffects.pop()();await new Promise(resolve=>setImmediate(resolve));
resolveMemory(snapshot);await new Promise(resolve=>setImmediate(resolve));
assert.equal(h.values[1].data.wm.entries[0].id,'jira-memory','Late previous response is ignored');
globalThis.analyseTest.wmService.getWorkingMemory=async()=>{throw Error('Snapshot refresh unavailable');};
h.begin();tree=memoryAsync.WorkingMemoryAnalysis({sapienId:62,openEngram(){}});
find(tree,n=>n.type===Controls).props.onRefresh();await new Promise(resolve=>setImmediate(resolve));
assert.equal(h.values[1].data.wm.entries[0].id,'jira-memory');assert.equal(h.values[1].error,'Snapshot refresh unavailable');
h.begin();assert(html(memoryAsync.WorkingMemoryAnalysis({sapienId:62,openEngram(){}})).includes('Showing the previous snapshot'));cleanMemory();
// Feedback: production render trees and read lifecycle; no server or writes.
const feedbackTypes=await load('types/feedbackTypes.ts');
globalThis.analyseTest.feedbackTypes=feedbackTypes;
const feedbackPresentation=await load('components/analyse/feedbackPresentation.ts','const {FEEDBACK_STATES}=globalThis.analyseTest.feedbackTypes;');
globalThis.analyseTest.feedbackPresentation=feedbackPresentation;
const feedbackEvidence=await load('components/analyse/feedbackEvidence.ts');
globalThis.analyseTest.feedbackEvidence=feedbackEvidence;
globalThis.analyseTest.diagnosticUI=await load('components/analyse/DiagnosticPrimitives.tsx','const {useState,useId}=React;');
const feedbackDetailPrelude='const {DiagnosticBadge,DiagnosticDisclosure,DiagnosticText}=globalThis.analyseTest.diagnosticUI;\nconst {feedbackLabels,feedbackMode,feedbackTime}=globalThis.analyseTest.feedbackPresentation;\nconst {additionalEvidence,changedRequestFields,eventEvidence,evidenceNames,feedbackNodePreview}=globalThis.analyseTest.feedbackEvidence;';
const feedbackDetail=await load('components/analyse/FeedbackFindingDetail.tsx','const {useId,useRef,useState,useEffect}=React;\n'+feedbackDetailPrelude);
globalThis.analyseTest.feedbackDetail=feedbackDetail;
globalThis.analyseTest.feedbackService={list:async()=>{throw Error('Unexpected request');}};
globalThis.analyseTest.feedbackNavigation={scroll:new Map()};
const feedbackPrelude=hooks+'\nconst useLocation=()=>({pathname:"/admin/analyse/feedback"});\nconst useNavigationMemory=()=>globalThis.analyseTest.feedbackNavigation;\nconst {FEEDBACK_STATES}=globalThis.analyseTest.feedbackTypes;\nconst {feedbackLabels,feedbackMode,feedbackOrigin,feedbackQuery,feedbackTime,updateFeedbackQuery}=globalThis.analyseTest.feedbackPresentation;\nconst {feedbackDetailTitle}=globalThis.analyseTest.feedbackEvidence;\nconst {FeedbackFindingDetail,FeedbackStateBadge}=globalThis.analyseTest.feedbackDetail;\nconst {DiagnosticDisclosure}=globalThis.analyseTest.diagnosticUI;\nconst feedbackService=globalThis.analyseTest.feedbackService;';
const feedbackRowPrelude='const {hasSelectedRecordText,openRecordFromRow}=globalThis.analyseTest.recordRows;';
const feedbackUI=await load('components/analyse/FeedbackInspection.tsx',feedbackPrelude+feedbackRowPrelude,'export {FeedbackView,FeedbackProcessing};');
const feedbackRecord={
  _id:'finding-1',sapien_id:65,state:'interpreted',meaning:'Mei clarified the intended recipient. No subsequent introduction is established.',
  confidence:0,created_at:'2026-11-04T00:55:35Z',updated_at:null,last_surfaced_at:null,acknowledged_at:null,
  activity:{id:'activity-1',source:'tool_activity',occurred_at:'2026-11-03T10:36:05Z',details:{
    available:true,content:'Full saved tool text',metadata:{arguments:{chat_id:'chat-1'},_truncated:true},
    observed_at:'2026-11-03T10:36:06Z',truncated:true,display:{kind:'tool',server:'teams',tool:'send-chat-message',actor:'',recipient:'',outcome:'Succeeded',text:'Who should receive the introduction?'},
  }},
  experience:{id:'experience-1',source:'conversation_message',occurred_at:'2026-11-03T10:43:31Z',details:{
    available:true,content:'Address the introduction to me.',metadata:{},observed_at:null,truncated:false,
    display:{kind:'message',actor:'Mei Chen',recipient:'',server:'',tool:'',outcome:null,text:'Address the introduction to me.'},
  }},
  supporting_experiences:[{id:'missing',source:'conversation_message',occurred_at:null,details:{available:false}}],
};
const feedbackPage={sapien_id:65,mode:'observe',count:2,total:2,has_more:false,findings:[feedbackRecord,{...feedbackRecord,_id:'finding-2',state:'ambiguous',meaning:'The relationship is uncertain.'}]};
assert.deepEqual(feedbackPresentation.feedbackOrigin(feedbackRecord.experience),{primary:'Mei Chen',secondary:'conversation message'});
assert.match(feedbackPresentation.feedbackOrigin(feedbackRecord.activity).primary,/Teams.*send chat message/);
assert.equal(feedbackPresentation.feedbackOrigin({source:'conversation_message',details:{available:true,content:'Alice said this in Jira',metadata:{}}}).primary,'conversation message','Never derive identities/services from prose');
assert.equal(feedbackPresentation.feedbackTime(null),'Not recorded');
assert.equal(feedbackPresentation.feedbackTime('bad-time'),'bad-time');
assert.match(feedbackPresentation.feedbackTime('2026-11-03T10:00:00'),/timezone not recorded/);
assert.match(feedbackPresentation.feedbackTime('2026-11-03T10:00:00Z'),/GMT|UTC|[A-Z]{2,}/);
assert.match(feedbackPresentation.feedbackMode('observe'),/not applied/);
assert.match(feedbackPresentation.feedbackMode('unexpected'),/not available/);
const savedQuery=new URLSearchParams('feedbackFor=65&feedbackState=interpreted&feedbackLimit=10&feedbackOffset=10&keep=existing');
let changedQuery=feedbackPresentation.updateFeedbackQuery(savedQuery,'65',{selectedId:'finding-1'});
assert.equal(changedQuery.get('keep'),'existing');
assert.equal(changedQuery.get('feedbackOffset'),'10');
assert.equal(feedbackPresentation.feedbackQuery(changedQuery,'66').selectedId,null);
assert.deepEqual(feedbackPresentation.feedbackQuery(changedQuery,'66').states,[]);
assert.equal(feedbackPresentation.feedbackQuery(new URLSearchParams('feedbackFor=65&feedbackOffset=-1&feedbackLimit=500&feedbackState=invalid'),'65').offset,0);
assert.equal(feedbackPresentation.feedbackQuery(new URLSearchParams('feedbackFor=65&feedbackLimit=500'),'65').limit,50);
let selectedFeedback;
const tableTree=feedbackUI.FeedbackTable({findings:feedbackPage.findings,selectedId:null,onSelect:(id,button)=>selectedFeedback={id,button}});
const tableMarkup=html(tableTree);
assert.equal((tableMarkup.match(/<th scope="col"/g)||[]).length,5);
assert(tableMarkup.includes('Mei Chen')&&tableMarkup.includes('Teams'));
assert(!tableMarkup.includes('Full saved tool text'),'Evidence stays out of the directory');
const openerNode={isConnected:true,focus:()=>{},ownerDocument:{defaultView:{getSelection:()=>null}}};
find(tableTree,node=>node.props.className?.includes('feedback-open')).props.onClick({currentTarget:openerNode});
assert.equal(selectedFeedback.id,'finding-1');
assert(tableMarkup.includes('View details'));assert.equal(all(tableTree).filter(node=>node.type==='tr'&&node.props.onClick===rows.openRecordFromRow).length,2,'Every Feedback row opens through the shared guarded handler');
const detailMarkup=html(React.createElement(feedbackDetail.FeedbackFindingDetail,{finding:feedbackRecord}));
for(const expected of ['Evidence behind this finding','Tool reported:','Who should receive','Address the introduction','What Sapiens concluded','Partial saved record','The original event could not be loaded','Supporting record'])assert(detailMarkup.includes(expected),expected);
assert(!detailMarkup.includes('Earlier event')&&!detailMarkup.includes('Later event'));
assert(detailMarkup.indexOf('What Sapiens concluded') < detailMarkup.indexOf('Who should receive'),'The conclusion is available before the long evidence list in the narrow-screen reading order');
assert(!detailMarkup.includes('Full saved tool text'),'Full source details are opened from their node');
// All linked evidence and the interpretation are visible; only source diagnostics need a reader.
globalThis.analyseTest.feedbackDetailEffects=[];
const controlledFeedbackDetail=await load('components/analyse/FeedbackFindingDetail.tsx','const useId=()=>"feedback-test"; const {useRef,useState}=globalThis.analyseTest.h; const useEffect=fn=>globalThis.analyseTest.feedbackDetailEffects.push(fn);\n'+feedbackDetailPrelude);
h.reset();
const renderFeedbackGraph=()=>{h.begin();return controlledFeedbackDetail.FeedbackFindingDetail({finding:feedbackRecord});};
let graphTree=renderFeedbackGraph();
const graphButtons=all(graphTree).filter(node=>node.type==='button'&&node.props['aria-controls']==='feedback-test-details');
assert.equal(graphButtons.length,3,'Both main records and the supporting record have explicit source-detail controls');
assert.equal(find(graphTree,node=>node.props.id==='feedback-test-details').props.hidden,true);
const sourceNodes=find(graphTree,node=>node.props.className==='feedback-graph-sources');
assert.equal(children(sourceNodes).length,3,'Supporting evidence joins the same graph instead of being hidden');
assert(html(sourceNodes).includes('Who should receive')&&html(sourceNodes).includes('Address the introduction'));
for(const [index,button] of graphButtons.entries()){
  assert.equal(button.props.type,'button');
  const calls=[];
  const opener={focus:options=>calls.push(['return focus',options]),scrollIntoView:options=>calls.push(['return scroll',options])};
  button.props.onClick({currentTarget:opener});
  graphTree=renderFeedbackGraph();
  const panel=find(graphTree,node=>node.props.id==='feedback-test-details');
  assert.equal(panel.props.hidden,false);
  assert.equal(all(graphTree).filter(node=>node.type==='button'&&node.props['aria-expanded']===true).length,1);
  panel.ref.current={focus:options=>calls.push(['focus',options]),scrollIntoView:options=>calls.push(['scroll',options])};
  globalThis.analyseTest.feedbackDetailEffects.pop()();
  assert.deepEqual(calls,[['focus',{preventScroll:true}],['scroll',{block:'nearest',behavior:'instant'}]],'Opening details reveals and focuses the reader without animated scrolling');
  const panelMarkup=html(panel);
  if(index===0)for(const value of ['Full saved tool text','chat-1','Only part of the original record'])assert(panelMarkup.includes(value));
  if(index===1)assert(panelMarkup.includes('Address the introduction'));
  if(index===2)assert(panelMarkup.includes('The original event could not be loaded'));
  find(graphTree,node=>node.type==='button'&&node.props.children==='Back to graph').props.onClick();
  assert.deepEqual(calls.slice(-2),[['return focus',{preventScroll:true}],['return scroll',{block:'nearest',behavior:'instant'}]],'Returning restores the node opener and graph position');
  assert.equal(find(renderFeedbackGraph(),node=>node.props.id==='feedback-test-details').props.hidden,true);
}
const missingFinding={...feedbackRecord,activity:{id:'missing-a',source:'tool_activity',occurred_at:null,details:{available:false}},experience:{id:'missing-b',source:'unknown',occurred_at:null,details:{available:false}}};
for(const state of feedbackTypes.FEEDBACK_STATES){
  const markup=html(React.createElement(feedbackDetail.FeedbackFindingDetail,{finding:{...missingFinding,state},mode:'observe'}));
  assert(markup.includes('Details unavailable'));
  assert(markup.includes(state==='interpreted'?'Interpretation recorded':feedbackPresentation.feedbackLabels[state]));
  assert(markup.includes('Saved for review — not applied.'),'Reading order does not imply that a lesson was applied');
  assert(!markup.includes('Tool reported: Succeeded'),'Missing tool evidence is not a successful action');
}
const safeMarkup=html(React.createElement(feedbackDetail.FeedbackFindingDetail,{finding:{...feedbackRecord,meaning:'<img src=x onerror=alert(1)>'}}));
assert(safeMarkup.includes('&lt;img'));assert(!safeMarkup.includes('<img src=x'));
// Sapien 66-shaped evidence: tool retry, conversations, progress, mixed and incomplete records.
function toolReference(id,args,result,options={}){
  const tool=options.tool||'create-chat',server=options.server||'teams',status=options.status||'succeeded';
  const content=`Tool activity ${server}.${tool} ${status}.\nArguments: ${JSON.stringify(args)}.\nResult: ${typeof result==='string'?result:JSON.stringify(result)}`;
  return {id,source:'tool_activity',occurred_at:'2026-11-02T14:22:54Z',details:{available:true,content,metadata:{server,tool,arguments:{body:{members:['[truncated]']}},is_error:status==='failed'},observed_at:null,truncated:true,display:{server,tool,outcome:status==='failed'?'Failed':'Succeeded',text:content}}};
}
const member=(id,roles)=>({'user@odata.bind':`https://graph.microsoft.com/v1.0/users('${id}')`,roles});
const beforeTool=toolReference('attempt-1',{body:{chatType:'oneOnOne',members:[member('self',['owner']),member('ben',[])]}},{error:{message:'Each member must have owner role and user binding'}},{status:'failed'});
const afterTool=toolReference('attempt-2',{body:{chatType:'oneOnOne',members:[member('ben',['owner']),member('self',['owner'])]}},{chatType:'oneOnOne',members:[{userId:'ben',displayName:'Ben Carter',roles:['owner']},{userId:'self',displayName:'Rashi',roles:['owner']}]});
const retryFinding={...feedbackRecord,sapien_id:66,activity:beforeTool,experience:afterTool,supporting_experiences:[afterTool,feedbackRecord.experience]};
const names=feedbackEvidence.evidenceNames([beforeTool,afterTool]);
assert.equal(names.get('ben'),'Ben Carter');
assert.deepEqual(feedbackEvidence.changedRequestFields(retryFinding,names),[{label:'Ben Carter — roles',earlier:'No role supplied',later:'owner'}],'Match members by exact user ID even when order changes');
assert.equal(feedbackEvidence.feedbackDetailTitle(retryFinding),'Review of Teams chat requests');
assert.equal(feedbackEvidence.additionalEvidence(retryFinding).repeated,1);
assert.equal(feedbackEvidence.additionalEvidence(retryFinding).references.length,1);
assert.equal(feedbackEvidence.additionalEvidence({...retryFinding,supporting_experiences:[{...afterTool,details:{available:false}}]}).references.length,1,'Keep different saved snapshots of the same reference');
assert.equal(feedbackEvidence.additionalEvidence({...retryFinding,supporting_experiences:[{id:'',source:'unknown'},{id:'',source:'unknown'}]}).repeated,0,'Missing IDs cannot prove duplication');
const retryMarkup=html(React.createElement(feedbackDetail.FeedbackFindingDetail,{finding:retryFinding,mode:'observe'}));
for(const expected of ['What changed in the request','Ben Carter','No role supplied','Each member must have owner role','What Sapiens concluded','Saved for review — not applied.','1 repeated reference'])assert(retryMarkup.includes(expected),expected);
assert(retryMarkup.includes('Error returned by the tool'),'Failure evidence is readable directly in the node');
assert(!retryMarkup.includes('not evidence that behavior changed'));
const messageTool=toolReference('message',{body:{body:{content:'Should I contact the internal team?'}}},{id:'saved-message'},{tool:'send-chat-message'});
const messageFinding={...feedbackRecord,sapien_id:66,activity:messageTool,experience:{...feedbackRecord.experience,details:{...feedbackRecord.experience.details,display:{actor:'Isha Desai',text:'Start with the internal project team.'},content:'Start with the internal project team.'}}};
assert.equal(feedbackEvidence.feedbackDetailTitle(messageFinding),'Conversation feedback involving Isha Desai');
const messageMarkup=html(React.createElement(feedbackDetail.FeedbackFindingDetail,{finding:messageFinding}));
assert(messageMarkup.includes('Should I contact the internal team?')&&messageMarkup.includes('Isha Desai'));
assert(messageMarkup.includes('Start with the internal project team.'));
const updateRef={id:'goal-event',source:'domain_lifecycle',occurred_at:null,details:{available:true,metadata:{domain:'goal',state:'pending'},content:'goal goal-1 changed to pending. Access was reported; kickoff remains unfinished.',display:{text:'goal goal-1 changed to pending. Access was reported; kickoff remains unfinished.'}}};
const progress=feedbackEvidence.eventEvidence(updateRef);
assert.equal(progress.body,'Access was reported; kickoff remains unfinished.');assert.equal(progress.state,'pending');
assert.equal(feedbackEvidence.eventEvidence({...updateRef,details:{...updateRef.details,metadata:{}}}).body,updateRef.details.content,'No guessing a progress state from prose');
assert.equal(feedbackEvidence.changedRequestFields({...retryFinding,experience:updateRef},names).length,0,'Mixed entries are not a tool retry');
const unnamedTool={source:'tool_activity',details:{available:true,metadata:{arguments:{query:'first'}}}};
assert.equal(feedbackEvidence.changedRequestFields({...retryFinding,activity:unnamedTool,experience:{...unnamedTool,details:{available:true,metadata:{arguments:{query:'second'}}}}},names).length,0,'Unknown tools cannot be assumed to be the same tool');
assert.equal(feedbackEvidence.feedbackDetailTitle({...retryFinding,experience:updateRef,supporting_experiences:[]}),'Feedback on linked activity');
const listTool=toolReference('list',{}, {value:[{displayName:'Recorded person',role:'Engineer'}]},{tool:'list-users'});
assert.equal(feedbackEvidence.eventEvidence(listTool).resultItems[0].fields[0].value,'Recorded person');
const uncertain=toolReference('uncertain',{},'Delivery not confirmed',{status:'has an uncertain result'});
assert.equal(feedbackEvidence.eventEvidence(uncertain).tool.outcome,'Uncertain','Canonical uncertainty overrides a legacy success display');
const broken={...afterTool,details:{...afterTool.details,content:afterTool.details.content.slice(0,-6)}};
assert.equal(feedbackEvidence.toolEvidence(broken).result,undefined,'Never repair incomplete JSON');
assert.equal(feedbackEvidence.changedRequestFields({...retryFinding,experience:{...broken,details:{...broken.details,content:'Shortened record',metadata:{arguments:{body:{members:['[truncated]']}}}}}},names).length,0,'Do not compare missing/truncated member roles');
const wrongEnvelope={...afterTool,details:{...afterTool.details,content:afterTool.details.content.replace('teams.create-chat','jira.create-chat')}};
assert.equal(feedbackEvidence.toolEvidence(wrongEnvelope).parsed,false,'Envelope must match explicit source fields');
const conflicting=toolReference('conflict',{}, {members:[{userId:'ben',displayName:'Another person'}]});
assert(!feedbackEvidence.evidenceNames([afterTool,conflicting]).has('ben'),'Conflicting identities are not resolved');
assert.equal(feedbackEvidence.eventEvidence({source:'unknown',details:{available:false}}).kind,'other');
assert.equal(feedbackEvidence.eventEvidence(toolReference('zero',{},0)).resultText,'0');
assert.equal(feedbackEvidence.eventEvidence(toolReference('false',{},false)).resultText,'false');
// Graph previews expose the recorded content, including Jira's rich-text comments.
const jiraDocument={type:'doc',version:1,content:[
  {type:'paragraph',content:[{type:'text',text:'This item is proposed, '},{type:'text',text:'not completed.',marks:[{type:'strong'}]}]},
  {type:'paragraph',content:[{type:'text',text:'Verification and release approval remain separate.'}]},
]};
assert.equal(feedbackEvidence.feedbackDocumentText(jiraDocument),'This item is proposed, not completed.\nVerification and release approval remain separate.');
assert.equal(feedbackEvidence.feedbackDocumentText({type:'unknown',text:'Guess this is a comment'}),'','Do not interpret an unknown document format');
assert.equal(feedbackEvidence.feedbackDocumentText({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Retain [redacted] and [truncated] markers.'}]}]}),'Retain [redacted] and [truncated] markers.');
const jiraComment=toolReference('jira-comment',{issue_key:'SD-3'},{total:40,comments:[{author:{displayName:'Mei Chen'},body:jiraDocument}]},{server:'jira',tool:'jira_get_comments'});
const commentPreview=feedbackEvidence.feedbackNodePreview(jiraComment);
assert.equal(commentPreview.title,'Comment from Mei Chen on SD-3');
assert.equal(commentPreview.caption,'Saved result','A server total is not the number of comments in the saved snapshot');
assert(commentPreview.excerpt.includes('not completed.')&&commentPreview.excerpt.includes('release approval remain separate.'));
assert.equal(feedbackEvidence.eventEvidence(jiraComment).resultItems[0].text,commentPreview.excerpt,'Full details and graph previews read the same saved comment');
const commentFinding={...feedbackRecord,activity:jiraComment,experience:updateRef};
const commentGraph=html(React.createElement(feedbackDetail.FeedbackFindingDetail,{finding:commentFinding}));
assert(commentGraph.includes('Comment from Mei Chen on SD-3')&&commentGraph.includes('This item is proposed'));
assert(!commentGraph.includes('jira_get_comments'),'Technical operation names do not replace content in the graph');
const commentDetails=html(React.createElement(feedbackDetail.FeedbackReferenceView,{value:jiraComment,label:'Record A'}));
assert(commentDetails.indexOf('This item is proposed')<commentDetails.indexOf('Original record'),'Comment text is visible before raw JSON');
assert(commentDetails.includes('Mei Chen')&&commentDetails.includes('jira_get_comments'),'Original operation and authorship remain accessible');
const multiComment=toolReference('jira-comments',{issue_key:'SD-3'},{total:40,comments:[{body:'First saved comment.'},{body:'Second saved comment.'}]},{server:'jira',tool:'jira_get_comments'});
assert.equal(feedbackEvidence.feedbackNodePreview(multiComment).caption,'2 entries in this saved result');
assert.equal(feedbackEvidence.feedbackNodePreview(multiComment).excerpt,'','Do not arbitrarily elevate the first entry as relevant');
assert.deepEqual(feedbackEvidence.feedbackNodePreview(multiComment).entries.map(item=>item.text),['First saved comment.','Second saved comment.']);
const emptyComments=toolReference('no-comments',{issue_key:'SD-3'},{comments:[]},{server:'jira',tool:'jira_get_comments'});
assert.equal(feedbackEvidence.feedbackNodePreview(emptyComments).excerpt,'The saved result contains no entries.');
assert.equal(feedbackEvidence.feedbackNodePreview(beforeTool).excerpt,'Each member must have owner role and user binding');
assert.equal(feedbackEvidence.feedbackNodePreview(uncertain).status,'Tool reported: Uncertain');
assert(!feedbackEvidence.feedbackNodePreview(broken).excerpt.includes('Ben Carter'),'Incomplete JSON is not repaired or used to invent a result');
const htmlComment=toolReference('html-comment',{issue_key:'SD-3'},{comments:[{body:'<img src=x onerror=alert(1)>'}]},{server:'jira',tool:'jira_get_comments'});
const escapedComment=html(React.createElement(feedbackDetail.FeedbackFindingDetail,{finding:{...feedbackRecord,activity:htmlComment}}));
assert(escapedComment.includes('&lt;img'));assert(!escapedComment.includes('<img src=x'),'Saved content is inert text');
// Verify the first view without expanding a disclosure or source-detail reader.
function withoutSecondaryDetails(node){
  if(Array.isArray(node))return node.map(withoutSecondaryDetails);
  if(!React.isValidElement(node))return node;
  if(node.type===globalThis.analyseTest.diagnosticUI.DiagnosticDisclosure||node.type==='details'||node.props.hidden)return null;
  return React.cloneElement(node,{},...children(node).map(withoutSecondaryDetails));
}
const initialFeedbackHtml=finding=>{h.reset();h.begin();return html(withoutSecondaryDetails(controlledFeedbackDetail.FeedbackFindingDetail({finding,mode:'observe'})));};
const clarification='Please introduce yourself to me, Mei, in this existing Teams chat.';
const followThrough='Hi Mei, I’m Rashi, the Scrum Master supporting this project.';
const clarificationFinding={...feedbackRecord,sapien_id:66,experience:toolReference('read-messages',{},'[truncated]',{tool:'list-chat-messages'}),supporting_experiences:[
  {...feedbackRecord.experience,details:{...feedbackRecord.experience.details,content:clarification,display:{actor:'Mei Chen',text:clarification}}},
  toolReference('intro',{body:{body:{content:followThrough}}},{id:'message'},{tool:'send-chat-message'}),
]};
const initialClarification=initialFeedbackHtml(clarificationFinding);
for(const value of [clarification,followThrough,'Request to read Teams messages',feedbackRecord.meaning,'Saved for review — not applied.'])assert(initialClarification.includes(value),`Essential context is visible without a click: ${value}`);
assert(initialClarification.indexOf('What Sapiens concluded')<initialClarification.indexOf(clarification),'The conclusion is not pushed below all evidence');
assert.equal((initialClarification.match(/class="feedback-graph-node"/g)||[]).length,4,'The two main records and both supporting messages remain visible');
assert(initialClarification.includes('Tool reported: Succeeded'),'A message request retains its tool outcome, without claiming delivery');
const initialRetry=initialFeedbackHtml(retryFinding);
for(const value of ['Ben Carter — roles','No role supplied','owner','Same tool, two saved requests'])assert(initialRetry.includes(value));
assert(initialRetry.indexOf('What changed in the request')<initialRetry.indexOf('Activity under review'),'Request changes sit with the conclusion, before the long evidence list');
assert(!initialRetry.includes('Compare the two requests'),'The useful request difference no longer requires a disclosure');
const qualifiedMeaning='Recorded context. '.repeat(120)+'This is partial progress, not proof that the task is satisfied.';
const qualifiedEvidence='Saved information. '.repeat(120)+'The work remains proposed, not completed.';
const initialLong=initialFeedbackHtml({...commentFinding,meaning:qualifiedMeaning,experience:{...updateRef,details:{...updateRef.details,content:qualifiedEvidence,display:{text:qualifiedEvidence}}}});
assert(initialLong.includes(qualifiedMeaning)&&initialLong.includes(qualifiedEvidence),'Do not truncate qualifications at the end of long evidence or conclusions');
const feedbackCSS=await readFile(new URL('../src/styles/analyse-feedback.css',import.meta.url),'utf8');
assert(!/line-clamp|overflow\s*:\s*hidden/.test(feedbackCSS.match(/\.feedback-node-excerpt\s*\{([^}]+)\}/)[1]),'Readable source text and conclusions must not be visually clipped');
const initialBatch=initialFeedbackHtml({...commentFinding,activity:multiComment});
assert(initialBatch.includes('First saved comment.')&&initialBatch.includes('Second saved comment.'),'Every entry in a saved batch is visible, not just an arbitrary first item');
assert(!initialBatch.includes('40 entries'),'Server total does not inflate the saved snapshot scope');
assert.equal(feedbackEvidence.feedbackNodePreview(updateRef).title,'Recorded goal progress');
assert.equal(feedbackEvidence.feedbackNodePreview(unnamedTool).title,'Tool record','Missing operation metadata still has a usable heading');
const oneTeamsMessage=toolReference('teams-result',{}, {value:[{from:{user:{displayName:'Mei Chen'}},body:{content:'Use this chat.'}}]},{tool:'list-chat-messages'});
assert.equal(feedbackEvidence.feedbackNodePreview(oneTeamsMessage).context,'From Mei Chen','A single returned message retains its recorded sender');
assert.equal(feedbackEvidence.feedbackNodePreview(oneTeamsMessage).excerpt,'Use this chat.');
assert.equal(feedbackEvidence.feedbackDetailTitle(commentFinding),'Feedback on Jira issue SD-3');
// The SD-32 screenshot exposed a flat Jira issue, which was rendered as a field dump.
const flatIssueResult={key:'SD-32',summary:'Coverage and reviewer delegation',status:'Proposed',issue_type:'Task',priority:null,assignee:null,reporter:null,created:'2026-10-30T19:48:55Z',updated:'2026-11-02T11:13:45Z',description:'Contact: marcus. Dependencies: none yet. Done requires applicable verification; a status change is not approval.',url:'',project:'SD'};
const flatIssue=toolReference('jira-flat',{issue_key:'SD-32'},flatIssueResult,{server:'jira',tool:'jira_get_issue'});
const flatPreview=feedbackEvidence.feedbackNodePreview(flatIssue);
assert.equal(flatPreview.context,flatIssueResult.summary);
assert.equal(flatPreview.excerpt,flatIssueResult.description);
assert.equal(flatPreview.issueStatus,'Proposed');
const flatIssueFinding={...commentFinding,supporting_experiences:[flatIssue]};
const flatInitial=initialFeedbackHtml(flatIssueFinding);
for(const text of [flatIssueResult.summary,flatIssueResult.description,'Jira status:','Proposed'])assert(flatInitial.includes(text),'Meaningful issue content stays visible without opening details');
for(const text of ['priority:','assignee:','reporter:','url:','2026-10-30T19:48:55Z'])assert(!flatInitial.includes(text),'Housekeeping and empty fields do not inflate the evidence node');
const flatDetails=html(React.createElement(feedbackDetail.FeedbackReferenceView,{value:flatIssue,label:'Supporting record'}));
assert(flatDetails.includes('2026-10-30T19:48:55Z')&&flatDetails.includes('Not supplied'),'Source details preserve fields omitted from the graph');
const nestedIssue=toolReference('jira-native',{issue_key:'SD-32'},{fields:{summary:flatIssueResult.summary,status:{name:'Proposed'},description:jiraDocument}},{server:'jira',tool:'jira_get_issue'});
assert.equal(feedbackEvidence.feedbackNodePreview(nestedIssue).issueStatus,'Proposed');
assert.equal(feedbackEvidence.feedbackNodePreview(nestedIssue).excerpt,feedbackEvidence.feedbackDocumentText(jiraDocument),'Native Jira rich text keeps every qualification');
const sparseIssue=toolReference('jira-empty',{issue_key:'SD-32'},{priority:null,created:'2026-10-30T19:48:55Z'},{server:'jira',tool:'jira_get_issue'});
assert.equal(feedbackEvidence.feedbackNodePreview(sparseIssue).excerpt,'No readable result was supplied.','Do not substitute technical fields for missing issue content');
assert.equal(feedbackEvidence.feedbackNodePreview(toolReference('other',{}, {description:'Tool data',status:'Recorded'})).excerpt,'Description: Tool data\nStatus: Recorded','Jira projection must not change other tool formats');
assert(detailMarkup.includes('>0<')&&detailMarkup.includes('not measured accuracy'),'Confidence is retained in optional record details');
assert.equal(feedbackEvidence.feedbackDetailTitle({...feedbackRecord,activity:{source:'unknown',details:{available:true,metadata:{},content:'Mei mentioned Jira SD-3'}},experience:{source:'unknown',details:{available:false}},supporting_experiences:[]}),'Feedback on linked activity','Do not infer topic, issue, service or identity from prose');
assert.equal(html(feedbackUI.FeedbackTable({findings:feedbackPage.findings,selectedId:null,onSelect:()=>{}})),tableMarkup,'The directory table remains unchanged');
const feedbackKey=(params='',revision=0)=>{const query=feedbackPresentation.feedbackQuery(new URLSearchParams(params),'65');return JSON.stringify(['65',query.states,query.limit,query.offset,revision]);};
function setupFeedback(page=feedbackPage,params=''){
  h.reset([0,{key:feedbackKey(params),data:page}]);h.params=new URLSearchParams(params);
}
const renderFeedback=()=>{h.begin();return feedbackUI.FeedbackView({sapienId:'65'});};
setupFeedback();tree=renderFeedback();
assert(html(tree).includes('<table'));
assert(!html(tree).includes('What Sapiens concluded'),'No automatic first-record reader');
h.refs[2].current={closest:()=>({dataset:{navScroll:'analyse-content'},scrollTop:480})};
find(tree,node=>node.type===feedbackUI.FeedbackTable).props.onSelect('finding-1',openerNode);
assert.equal(globalThis.analyseTest.feedbackNavigation.scroll.get(`65:/admin/analyse/feedback?${h.params}:analyse-content`),480,'Opening a reader preserves the table scroll in the shared navigation memory');
tree=renderFeedback();assert(html(tree).includes('What Sapiens concluded'));
assert.equal(h.params.get('feedbackFor'),'65');
find(tree,node=>node.type==='button'&&node.props.children==='Next finding').props.onClick();
assert.equal(h.params.get('feedbackFinding'),'finding-2');
tree=renderFeedback();assert(find(tree,node=>node.type==='button'&&node.props.children==='Next finding').props.disabled);
find(tree,node=>node.type==='button'&&node.props.children==='Previous finding').props.onClick();
tree=renderFeedback();let focusRestored=false;
h.refs[0].current={isConnected:true,focus:options=>{focusRestored=options.preventScroll;}};
find(tree,node=>typeof node.props.onCloseAutoFocus==='function').props.onCloseAutoFocus({preventDefault(){}});
assert(focusRestored,'Close returns focus without scrolling the table');
find(tree,node=>node.type==='button'&&node.props.children==='Back to findings').props.onClick();
assert(!h.params.has('feedbackFinding'));
assert.equal(globalThis.analyseTest.feedbackNavigation.scroll.get(`65:/admin/analyse/feedback?${h.params}:analyse-content`),480,'Closing the reader preserves the same table position');
assert(!html(renderFeedback()).includes('What Sapiens concluded'));
setupFeedback(feedbackPage,'feedbackFor=65&feedbackFinding=missing');
assert(html(renderFeedback()).includes('not in the returned page'));
assert(!html(renderFeedback()).includes('What Sapiens concluded'),'Do not silently substitute a different record');
setupFeedback(feedbackPage,'feedbackFor=65&feedbackLimit=10&feedbackOffset=10&feedbackFinding=finding-1');
tree=renderFeedback();controls=find(tree,node=>node.type===Controls);
find(controls.props.primary,node=>node.type==='input'&&node.props.value==='ambiguous').props.onChange({target:{checked:true}});
assert.equal(h.params.get('feedbackOffset'),null);assert.equal(h.params.get('feedbackFinding'),null);
assert.equal(h.params.get('feedbackState'),'ambiguous');
assert(!html(renderFeedback()).includes(feedbackRecord.meaning),'Old data disappears before the replacement request resolves');
for(const [params,page,expected] of [
  ['',{...feedbackPage,findings:[],count:0,total:0},'No saved findings yet'],
  ['feedbackFor=65&feedbackState=ambiguous',{...feedbackPage,findings:[],count:0,total:0},'No findings match these states'],
  ['feedbackFor=65&feedbackOffset=50',{...feedbackPage,findings:[],count:0,total:2},'No findings on this page'],
]){setupFeedback(page,params);assert(html(renderFeedback()).includes(expected));}
setupFeedback({...feedbackPage,total:undefined,has_more:true});tree=renderFeedback();
assert(!find(tree,node=>node.type==='button'&&node.props.children==='Next page').props.disabled,'has_more works without total');
find(tree,node=>node.type==='button'&&node.props.children==='Next page').props.onClick();
assert.equal(h.params.get('feedbackOffset'),'50');
h.reset([0,{key:feedbackKey(),error:{status:503,message:'Storage unavailable'}}]);
assert(html(renderFeedback()).includes('Saved feedback temporarily unavailable'));
assert(!html(renderFeedback()).includes('No saved findings'));
h.reset();assert(html(renderFeedback()).includes('Loading feedback findings'));
setupFeedback();h.begin();assert(!html(feedbackUI.FeedbackView({sapienId:'66'})).includes(feedbackRecord.meaning),'Never display another Sapien’s response');
assert(html(React.createElement(feedbackUI.FeedbackProcessing,{processing:{available:true}})).includes('Not recorded'),'Missing diagnostics are not zero');
// Exercise production read effects through cancellation, scope mismatch and errors.
globalThis.analyseTest.feedbackEffects=[];
const feedbackAsync=await load('components/analyse/FeedbackInspection.tsx',feedbackPrelude.replace('useEffect=()=>{}','useEffect=fn=>globalThis.analyseTest.feedbackEffects.push(fn)')+feedbackRowPrelude,'export {useFeedbackRead};');
const baseQuery=feedbackPresentation.feedbackQuery(new URLSearchParams(),'65');
let resolveOldFeedback;let oldFeedbackArgs;
globalThis.analyseTest.feedbackService.list=(...args)=>{oldFeedbackArgs=args;return new Promise(resolve=>resolveOldFeedback=resolve);};
h.reset();feedbackAsync.useFeedbackRead('65',baseQuery);
const cancelOldFeedback=globalThis.analyseTest.feedbackEffects.pop()();cancelOldFeedback();
assert.deepEqual(oldFeedbackArgs,['65',[],50,0]);
globalThis.analyseTest.feedbackService.list=async()=>({...feedbackPage,sapien_id:66,findings:[]});
h.begin();feedbackAsync.useFeedbackRead('66',baseQuery);
const stopNewFeedback=globalThis.analyseTest.feedbackEffects.pop()();
await new Promise(resolve=>setImmediate(resolve));
resolveOldFeedback(feedbackPage);await new Promise(resolve=>setImmediate(resolve));
assert.equal(h.values[1].data.sapien_id,66);stopNewFeedback();
h.reset();globalThis.analyseTest.feedbackService.list=async()=>feedbackPage;
feedbackAsync.useFeedbackRead('66',baseQuery);globalThis.analyseTest.feedbackEffects.pop()();
await new Promise(resolve=>setImmediate(resolve));
assert.match(h.values[1].error.message,/different Sapien/);assert(!h.values[1].data);
h.reset();globalThis.analyseTest.feedbackService.list=async()=>{throw {status:503,message:'Retry later'};};
feedbackAsync.useFeedbackRead('65',baseQuery);globalThis.analyseTest.feedbackEffects.pop()();
await new Promise(resolve=>setImmediate(resolve));assert.equal(h.values[1].error.status,503);
h.reset();globalThis.analyseTest.feedbackService.list=async()=>{throw null;};
feedbackAsync.useFeedbackRead('65',baseQuery);globalThis.analyseTest.feedbackEffects.pop()();
await new Promise(resolve=>setImmediate(resolve));assert.equal(h.values[1].error.message,'Could not load feedback findings.');
console.log('Feedback checks passed: table/detail selection, evidence, filters, pagination, focus return, missing data, escaping, timestamps and stale-response isolation.');
console.log('Analyse checks passed, including Feedback, Working Memory, Goals and existing Analyse checks. No network or server used.');
