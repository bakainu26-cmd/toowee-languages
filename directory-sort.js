'use strict';
(() => {
 const collator = new Intl.Collator('pl', {numeric:true, sensitivity:'base'});
 const definitions = [
  ['#teacherStudentList', '.teacher-pupil-card, .question', '.pupil-card-name, strong'],
  ['#teacherGroupsList', '.teacher-group-card', '.teacher-group-open'],
  ['#studentMaterialFolders,#teacherVocabularyContent,#folderRows', 'details[data-navigation-folder], .material-set-card, .question[data-material-id]', 'summary, .material-set-open, strong'],
  ['#teacherVocabularyContent .teacher-folder-mini-list,#studentMaterialFolders details[data-navigation-folder]', '.material-set-card', '.material-set-open', true],
  ['#exerciseFolderCards', '.tw-material-heading', 'button'],
  ['#exerciseSetCards', '.exercise-set-shell', 'h3', false, true],
  ['.teacher-game-directory', '.cozy-game-choice', 'strong, h3']
 ];
 const labels = {name:'Nazwa', modified:'Ostatnia zmiana', played:'Ostatnio grane'};
 const states = new Map(), choices = new Map();
 let owner=window.tooweeAccount?.userId, recent={};
 function readRecent(){
  recent={};
  if(owner)try{recent=JSON.parse(localStorage.getItem('toowee-recent-play:'+owner))||{};}catch{}
 }
 readRecent();
 window.recordTooWeeGamePlayed=(kind,context=window.tooweeTeacherGameContext||window.captureTeacherGameNavigation?.()?.context||{})=>{
  if(!owner||window.tooweeView!=='teacher'||!kind)return;
  readRecent();
  const ids=new Set((context.words||[]).map(word=>word.folder_id).filter(Boolean));
  if(context.list_id)ids.add(context.list_id);
  const keys=['game:'+kind,...Array.from(ids,id=>'list:'+id)];
  for(const [field,prefix] of [['profile_id','pupil'],['group_id','group'],['exercise_set_id','exercise']]){
   if(context[field])keys.push(prefix+':'+context[field]);
  }
  for(const set of context.sets||[])if(ids.has(set.id)&&set.folder_id)keys.push('folder:'+set.folder_id);
  const date=new Date().toISOString();
  for(const key of keys)recent[key]=date;
  try{localStorage.setItem('toowee-recent-play:'+owner,JSON.stringify(recent));}catch{}
  scan();
 };
 function playKey(item){
  if(item.dataset.profileId)return 'pupil:'+item.dataset.profileId;
  if(item.dataset.teacherGameKind)return 'game:'+item.dataset.teacherGameKind;
  if(item.dataset.navigationFolder)return 'folder:'+item.dataset.navigationFolder;
  return item.dataset.playKey;
 }
 function stamp(item){
  const key=playKey(item);
  if(!key)return;
  item.dataset.recentPlayed=recent[key]||'';
 }
 function controlsFor(root){
  if(root.id==='teacherStudentList')return root.parentElement.querySelector('.teacher-pupil-actions');
  if(root.id==='teacherVocabularyContent')return document.getElementById('vocabularyViewControls');
  if(root.id==='exerciseFolderCards'||root.id==='exerciseSetCards')return root.parentElement.parentElement.querySelector('.exercise-view-controls');
  return null;
 }
 function dateFor(item,field){
  return Date.parse(field==='played'?(item.dataset.recentPlayed||item.dataset.played):item.dataset.modified);
 }
 const nameOf = (item, selector) => {
  if(item.dataset.sortName) return item.dataset.sortName;
  const title=item.querySelector(selector);
  return title?.textContent.trim() || item.textContent.trim();
 };
 function groups(root, selector) {
  const ranges=[];
  let run=[];
  for(const node of root.children){
   if(node.matches(selector)) run.push(node);
   else if(run.length){ranges.push([run,node]);run=[];}
  }
  if(run.length) ranges.push([run,null]);
  return ranges;
 }
 function enhance(root, key, selector, nameSelector, nested, paginated) {
  const ranges=groups(root,selector),items=ranges.flatMap(([run])=>run);
  if(!items.length){const state=states.get(root);if(state)state.bar.hidden=true;return;}
  items.forEach(stamp);
  const options=['name',...['modified','played'].filter(field=>items.some(item=>Number.isFinite(dateFor(item,field))||(field==='played'&&playKey(item))))];
  let state=states.get(root);
  if(!state&&!nested){
   const bar=document.createElement('div');bar.className='tw-sort-bar';bar.setAttribute('role','group');bar.setAttribute('aria-label','Sortowanie');
   const label=document.createElement('span');label.textContent=paginated?'Sortuj na tej stronie':'Sortuj według';bar.append(label);
   const buttons={};
   for(const [field,title] of Object.entries(labels)){
    const b=document.createElement('button');b.type='button';
    const arrow=document.createElement('span');arrow.setAttribute('aria-hidden','true');
    b.append(title,arrow);b.onclick=()=>{
     const current=choices.get(key);
     choices.set(key,{field,direction:current?.field===field?-current.direction:field==='name'?1:-1});
     scan();
    };
    buttons[field]={b,arrow};bar.append(b);
   }
   state={bar,buttons};states.set(root,state);
  }
  const picked=choices.get(key);
  const choice=picked&&options.includes(picked.field)?picked:null;
  if(state){
   const toolbar=controlsFor(root);
   if(toolbar&&state.bar.parentElement!==toolbar)toolbar.append(state.bar);
   else if(!toolbar&&state.bar.parentElement!==root.parentElement)root.before(state.bar);
   state.bar.hidden=false;
   for(const [field,{b,arrow}] of Object.entries(state.buttons)){
    b.hidden=!options.includes(field);
    const selected=choice?.field===field;
    b.setAttribute('aria-pressed',String(selected));
    const direction=selected&&choice.direction<0?'malejąco':'rosnąco';
    b.setAttribute('aria-label',selected?labels[field]+', '+direction:labels[field]);
    const symbol=selected?(choice.direction<0?'▼':'▲'):'↕';
    if(arrow.textContent!==symbol)arrow.textContent=symbol;
   }
  }
  if(!choice)return;
  for(const [run,anchor] of ranges){
   const sorted=[...run].sort((a,b)=>{
    if(choice.field!=='name'){
     const x=dateFor(a,choice.field),y=dateFor(b,choice.field);
     if(Number.isFinite(x)!==Number.isFinite(y))return Number.isFinite(x)?-1:1;
     if(Number.isFinite(x)&&x!==y)return (x-y)*choice.direction;
    }
    return collator.compare(nameOf(a,nameSelector),nameOf(b,nameSelector))*(choice.field==='name'?choice.direction:1);
   });
   if(sorted.some((node,i)=>node!==run[i])) for(const node of sorted)root.insertBefore(node,anchor);
  }
 }
 let queued=false;
 function scan(){
  queued=false;
  for(const [root,{bar}] of states)if(!root.isConnected){bar.remove();states.delete(root);}
  for(const [roots,items,title,nested,paginated] of definitions)for(const root of document.querySelectorAll(roots)){
   const key=nested?root.closest('#studentMaterialFolders,#teacherVocabularyContent').id:root.id||root.dataset.gameDirectorySource||'games';
   enhance(root,key,items,title,nested,paginated);
  }
 }
 new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(scan);}}).observe(document.querySelector('main')||document.body,{childList:true,subtree:true});
 window.addEventListener('toowee-account',e=>{owner=e.detail?.userId;readRecent();choices.clear();scan();});
 scan();
})();
