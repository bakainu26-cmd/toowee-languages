'use strict';
(()=>{
 let owner=null,initialized=false,restoring=false,timer=null,pending=null,roleRestoring=false,studentTimer=null;
 // Existing game/flashcard routes also write history with a null state.
 // Keep the authorized panel context on those entries without adding entries.
 for(const method of ['pushState','replaceState']){const native=history[method].bind(history);history[method]=(state,title,url)=>{if(state==null&&owner&&window.tooweeView){state={tooweeNavigation:{owner,role:window.tooweeView,...(window.captureStudentNavigation?.()||{})}};if(window.tooweeView==='teacher'){const teacher=capture();if(teacher)state.tooweeTeacher=teacher;}}return native(state,title,url);};}
 const capture=()=>{if(!owner||window.tooweeView!=='teacher')return null;const panel=window.captureTeacherPanelNavigation?.(),student=window.captureTeacherStudentNavigation?.();if(!panel||!student)return null;const game=panel.current==='games'&&!panel.home?window.captureTeacherGameNavigation?.():null;if(panel.current==='games'&&!panel.home&&!game)return null;return {owner,panel,game,resources:panel.current==='resources'?window.captureExerciseSetsNavigation?.():null,student:panel.current==='students'&&!panel.home?student:null,settings:document.body.dataset.teacherSettings==='open'};};
 const address=s=>{
  if(s.settings)return '#/nauczyciel/ustawienia';
  if(s.panel.home)return '#/nauczyciel/start';
  const base='#/nauczyciel/'+(s.panel.scope||'wszystkie')+'/'+s.panel.current;
  if(s.panel.current==='resources'&&s.resources?.view==='detail'&&s.resources.id)return base+'/zestaw/'+encodeURIComponent(s.resources.id);
  if(s.student?.profile)return base+'/uczen/'+encodeURIComponent(s.student.profile)+(s.student.editor?'/zestaw/'+encodeURIComponent(s.student.set):'');
  return base+(s.panel.openedSet?'/zestaw/'+encodeURIComponent(s.panel.openedSet):'');
 };
 window.tooweeExerciseSetUrl=id=>{
  const url=new URL(location.href);
  url.search="";
  url.hash=address({panel:{scope:window.tooweeTeacherLanguage,current:'resources'},resources:{view:'detail',id}});
  return url.href;
 };
 const decodeSegment=value=>{try{return decodeURIComponent(value);}catch{return null;}};

 function record(replace=false){clearTimeout(timer);timer=setTimeout(()=>{if(restoring||roleRestoring)return;const state=capture();if(!state)return;const previous=history.state?.tooweeTeacher;if(JSON.stringify(previous)===JSON.stringify(state))return;const content=s=>{if(!s)return null;const copy=JSON.parse(JSON.stringify(s));delete copy.settings;for(const k of ['navOpen','globalListsOpen','studentListsOpen','sectionListsOpen','folders'])delete copy.panel[k];return JSON.stringify(copy);};const disclosureOnly=content(previous)===content(state);history[initialized&&!replace&&!disclosureOnly?'pushState':'replaceState']({tooweeTeacher:state,tooweeNavigation:{owner,role:'teacher'}},'',address(state));initialized=true;},0);}
 window.recordTeacherNavigation=()=>{if(window.tooweeView==='teacher')record();else recordStudent();};window.replaceTeacherNavigation=()=>record(true);
 async function restore(){if(restoring)return;restoring=true;clearTimeout(timer);try{while(pending){const state=pending;pending=null;if(state.owner!==owner||window.tooweeView!=='teacher')continue;await window.restoreTeacherPanelNavigation(state.panel,{openResources:!state.resources});if(pending)continue;if(state.game)await window.restoreTeacherGameNavigation?.(state.game);if(state.resources)await window.restoreExerciseSetsNavigation?.(state.resources);if(pending)continue;if(state.student)await window.restoreTeacherStudentNavigation(state.student);if(pending)continue;window.restoreTeacherFolderNavigation(state.panel);if(state.settings)window.openTeacherSettings();}}catch(e){const note=document.getElementById('teacherPanelStatus');if(note)note.textContent='Nie udało się otworzyć poprzedniego widoku: '+e.message;}finally{clearTimeout(timer);restoring=false;}}
 async function restoreEntry(entry){
 const route=entry?.tooweeNavigation,state=entry?.tooweeTeacher;
 const role=route?.role||(state?'teacher':null);if(!role||((route||state).owner!==owner))return;
 if(!history.state?.tooweeNavigation&&!history.state?.tooweeTeacher)history.replaceState(entry,'');
 roleRestoring=true;clearTimeout(studentTimer);clearTimeout(timer);
 try{if(window.tooweeView!==role&&!window.restoreTooWeeRole?.(role))return;
 if(role==='teacher'&&state){if(!state.panel.home||state.settings)window.closeTooWeeHome?.();pending=state;await restore();}
 else if(role==='student'&&route?.tab){window.restoreStudentNavigation?.(route);}
 }finally{clearTimeout(timer);clearTimeout(studentTimer);roleRestoring=false;}
 }
 function recordStudent(replace=false){clearTimeout(studentTimer);studentTimer=setTimeout(()=>{
 if(roleRestoring||restoring||!owner||!window.tooweeView||window.tooweeView==='teacher')return;
 const route={owner,role:window.tooweeView,...(window.captureStudentNavigation?.()||{})};
 if(JSON.stringify(history.state?.tooweeNavigation)===JSON.stringify(route))return;
 history[replace||!initialized?'replaceState':'pushState']({tooweeNavigation:route},'', '#/panel/'+route.role+'/'+encodeURIComponent(route.language||'all')+'/'+encodeURIComponent(route.tab||'dashboard'));initialized=true;
 },0);}
 window.recordPlatformNavigation=()=>{if(window.tooweeView==='teacher')record();else recordStudent();};
 window.addEventListener('toowee-tab',()=>recordStudent());
 window.addEventListener('toowee-role',()=>window.recordPlatformNavigation());
 window.addEventListener('popstate',e=>{if(owner)void restoreEntry(entryForAddress(e.state));});
 window.addEventListener('toowee-account',e=>{clearTimeout(timer);owner=e.detail?.userId||null;initialized=false;pending=null;});
 function scheduleInitialRestore(entry){
 clearTimeout(timer);clearTimeout(studentTimer);
 window.tooweeInitialNavigation=new Promise((resolve,reject)=>{
  setTimeout(()=>{restoreEntry(entry).then(resolve,reject);},0);
 });
 // A failed route must not prevent the portal from becoming visible.
 window.tooweeInitialNavigation.catch(()=>{});
 }
 function teacherAddressEntry(){
 const teacherPath=location.hash.match(/^#\/nauczyciel\/(start|ustawienia|(?:English|Japanese|Spanish|wszystkie)\/(?:students|groups|games|statistics|vocabulary|resources))(.*)$/);
 if(!teacherPath)return null;
  const [scopeName,current]=teacherPath[1].split('/');
  const pupil=decodeSegment(teacherPath[2].match(/\/uczen\/([^/]+)/)?.[1]||'');
  const set=decodeSegment(teacherPath[2].match(/\/zestaw\/([^/]+)/)?.[1]||'');
  const scope=['English','Japanese','Spanish'].includes(scopeName)?scopeName:null;
  const state={
   owner,panel:{scope,current:current||'students',home:scopeName==='start',navOpen:true,openedSet:current==='vocabulary'?set:null},
   settings:scopeName==='ustawienia',
   resources:current==='resources'&&set?{id:set,view:'detail',language:scope}:null,
   student:pupil?{section:'list',profile:pupil,lang:scopeName,set:set||'all',editor:Boolean(set),tab:'vocabulary'}:null
  };
 return {tooweeTeacher:state,tooweeNavigation:{owner,role:'teacher'}};
 }
 function entryForAddress(entry){
  const linked=teacherAddressEntry(), saved=entry?.tooweeTeacher;
  if(linked?.tooweeTeacher.resources?.id&&(saved?.owner!==owner||address(saved)!==location.hash))return linked;
  return entry||linked;
 }
 window.addEventListener('toowee-profile',()=>{
 if(roleRestoring)return;
 if(!initialized){const entry=entryForAddress(history.state),route=entry?.tooweeNavigation;
 if((route?.owner||entry?.tooweeTeacher?.owner)===owner){initialized=true;scheduleInitialRestore(entry);return;}
 const teacherEntry=teacherAddressEntry();
 if(teacherEntry){initialized=true;scheduleInitialRestore(teacherEntry);return;}
 const match=location.hash.match(/^#\/panel\/(student|teacher|admin)\/(English|Japanese|Spanish|all)\/([a-z]+)$/);
 if(match){initialized=true;scheduleInitialRestore({tooweeNavigation:{owner,role:match[1],language:match[2]==='all'?null:match[2],tab:match[3]}});return;}
 }
 if(window.tooweeView==='teacher')record();else recordStudent();
 });
})();
