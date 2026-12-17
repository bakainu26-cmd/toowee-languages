const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const tick=()=>new Promise(r=>setTimeout(r,35));
(async()=>{const dom=new JSDOM('<body><p id="teacherPanelStatus"></p></body>',{url:'https://test.local/#/nauczyciel/start',runScripts:'outside-only'}),w=dom.window;let tab='dashboard',language='English',panel={home:true,current:'students',scope:null};
w.tooweeView='teacher';w.captureTeacherPanelNavigation=()=>panel;w.captureTeacherStudentNavigation=()=>({});w.restoreTeacherPanelNavigation=async s=>{panel=s};w.restoreTeacherFolderNavigation=()=>{};
w.captureStudentNavigation=()=>({tab,language});w.restoreStudentNavigation=s=>{tab=s.tab;language=s.language};w.restoreTooWeeRole=r=>{if(!['teacher','student','admin'].includes(r))return false;w.tooweeView=r;return true};w.eval(fs.readFileSync(__dirname+'/../teacher-history.js','utf8'));w.dispatchEvent(new w.CustomEvent('toowee-account',{detail:{userId:'a'}}));w.dispatchEvent(new w.Event('toowee-profile'));await tick();const length=w.history.length;
w.tooweeView='student';w.dispatchEvent(new w.Event('toowee-role'));await tick();assert.equal(w.history.length,length+1);tab='progress';w.dispatchEvent(new w.Event('toowee-tab'));await tick();assert.equal(w.history.length,length+2);
w.history.back();await tick();assert.equal(w.tooweeView,'student');assert.equal(tab,'dashboard');w.history.back();await tick();assert.equal(w.tooweeView,'teacher');w.history.forward();await tick();assert.equal(w.tooweeView,'student');assert.equal(tab,'dashboard');w.history.forward();await tick();assert.equal(tab,'progress');const size=w.history.length;w.recordTeacherNavigation();await tick();assert.equal(w.history.length,size,'unchanged view does not pollute history');w.history.replaceState({tooweeNavigation:{owner:'other',role:'admin'}},'');w.dispatchEvent(new w.PopStateEvent('popstate',{state:w.history.state}));await tick();assert.equal(w.tooweeView,'student','foreign account history ignored');dom.window.close();console.log('PASS role-aware browser Back/Forward, unchanged views, account isolation');})().catch(e=>{console.error(e);process.exit(1)});

(async()=>{
 const source=fs.readFileSync(__dirname+'/../teacher-history.js','utf8');
 function setup(url){
  const {window:w}=new JSDOM('<body></body>',{url,runScripts:'outside-only'});
  let panel={home:false,current:'resources',scope:'English'};
  let resources={id:'set-123',view:'detail',language:'English'};
  w.tooweeView='teacher';
  w.captureTeacherPanelNavigation=()=>panel;
  w.captureTeacherStudentNavigation=()=>({});
  w.captureExerciseSetsNavigation=()=>resources;
  w.restoreTeacherPanelNavigation=async state=>{panel=state;};
  w.restoreExerciseSetsNavigation=async state=>{resources=state;w.openedSet=state.id;};
  w.restoreTeacherFolderNavigation=()=>{};
  w.document.body.dataset.portalHome='open';
  w.closeTooWeeHome=()=>{delete w.document.body.dataset.portalHome;};
  w.eval(source);
  w.dispatchEvent(new w.CustomEvent('toowee-account',{detail:{userId:'teacher'}}));
  w.dispatchEvent(new w.Event('toowee-profile'));
  return w;
 }
 const current=setup('https://test.local/');
 await tick();
 assert.equal(current.location.hash,'#/nauczyciel/English/resources/zestaw/set-123');
 const fresh=setup(current.location.href);
 assert.equal(fresh.openedSet,undefined);
 await fresh.tooweeInitialNavigation;
 assert.equal(fresh.openedSet,'set-123');
 assert.equal(fresh.document.body.dataset.portalHome,undefined);
 current.close();fresh.close();
 console.log('PASS exercise set links restore details in a fresh tab');
})().catch(error=>{console.error(error);process.exit(1);});

(async()=>{
 const dom=new JSDOM('<body><div id="teacherPanel-resources"></div></body>',{
  url:'https://test.local/?ignored=1#/nauczyciel/wszystkie/resources/zestaw/private-set',
  runScripts:'outside-only'
 });
 const w=dom.window,d=w.document;
 w.tooweeView='teacher';
 w.restoreTeacherPanelNavigation=async(_,options)=>assert.equal(options.openResources,false);
 w.restoreTeacherFolderNavigation=()=>{};
 for(const file of ['exercise-sets-core.js','exercise-sets.js','teacher-history.js'])w.eval(fs.readFileSync(__dirname+'/../'+file,'utf8'));
 w.history.replaceState({tooweeNavigation:{owner:'teacher',role:'teacher'},tooweeTeacher:{owner:'teacher',panel:{current:'resources'}}},'');
 const calls=[];
 let completeGet;
 const getResult=new Promise(resolve=>{completeGet=resolve;});
 const client={rpc:async(_,args)=>{
  calls.push(args.p_action);
  if(args.p_action==='get'){
   assert.equal(args.p_data.id,'private-set');
   await getResult;
   return {data:{id:'private-set',title:'Mój zestaw na zajęcia',description:'',lang:'English',mine:true,cards:[]}};
  }
  if(args.p_action==='folders')return {data:{library:'exercise',folders:[]}};
  throw Error('Unexpected request: '+args.p_action);
 }};
 w.dispatchEvent(new w.CustomEvent('toowee-account',{detail:{userId:'teacher',client}}));
 w.dispatchEvent(new w.Event('toowee-profile'));
 await tick();
 await w.openExerciseSets();
 completeGet();
 await w.tooweeInitialNavigation;
 await w.openExerciseSets();
 assert.deepEqual(calls,['get']);
 assert.equal(w.location.hash,'#/nauczyciel/wszystkie/resources/zestaw/private-set');
 assert.match(d.getElementById('teacherPanel-resources').textContent,/Mój zestaw na zajęcia/);
 let copied;
 Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async url=>{copied=url;}}});
 await [...d.querySelectorAll('button')].find(b=>b.textContent==='Kopiuj link').onclick();
 assert.equal(copied,'https://test.local/#/nauczyciel/wszystkie/resources/zestaw/private-set');
 await [...d.querySelectorAll('button')].find(b=>b.textContent==='← Biblioteka').onclick();
 assert.equal(d.getElementById('teacherPanel-resources').dataset.exerciseView,'list');
 assert.deepEqual(calls,['get','folders']);
 dom.window.close();
 console.log('PASS actual exercise detail rendering and copy-link action');
})().catch(error=>{console.error(error);process.exit(1);});
