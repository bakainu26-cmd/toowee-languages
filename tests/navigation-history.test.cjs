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
