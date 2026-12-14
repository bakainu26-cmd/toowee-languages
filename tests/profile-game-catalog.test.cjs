const {JSDOM}=require(process.env.TOOWEE_JSDOM_MODULE||'jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8'),pause=()=>new Promise(r=>setTimeout(r,20));
(async()=>{const dom=new JSDOM(read('index.html'),{runScripts:'outside-only',url:'https://example.test'}),w=dom.window,d=w.document;
const panel=d.createElement('div');panel.id='teacherPanel-games';panel.innerHTML='<h3>Gry</h3>';d.getElementById('teacherControls').append(panel);
const words=['猫','犬','花','本'].map((word,i)=>({id:'jp'+i,word,translation:['kot','pies','kwiat','książka'][i],lang:'Japanese',folder_id:'jp-set'}));
const en={id:'en',word:'dog',translation:'pies',lang:'English',folder_id:'en-set'};
const ctx=()=>({profile_id:'p1',lang:'Japanese',folders:[],sets:[{id:'en-set',lang:'English',name:'EN'},{id:'jp-set',lang:'Japanese',name:'JP'}],words:[en,...words]});
let special,focused,materialCalls=[],modeCalls=[],errors=[];w.addEventListener('error',e=>{errors.push(e.error);e.preventDefault();});
Object.assign(w,{ready:true,saving:false,account:{userId:'teacher'},activeLanguage:'English',tooweeView:'teacher',languageInfo:{Japanese:{code:'ja'},English:{code:'en'}},activeWords:()=>[en],activeFolders:()=>[],tab(){},chooseLanguage:l=>{w.activeLanguage=l;},tooweeStudentProfiles:[{id:'p1',first_name:'Magda',last_name:'Test',languages:['English','Japanese']}],captureTeacherStudentNavigation:()=>({profile:'p1',lang:'Japanese'}),getStudentGameMaterials:async(id,l)=>{materialCalls.push([id,l]);return ctx();},TooweeGameDelivery:{pick:async(kind)=>{modeCalls.push(kind);return ['sophie','collections'].includes(kind)?'online':'classroom';}},openSophieForStudentProfile:async c=>{special=c;},openCollectionsForStudent:async c=>{special=c;},openActivityFocus:(id,name,playing,kind)=>{if(playing)focused=kind;}});
for(const [key,kind] of [['TooweeMagicDice','dice'],['TooweeFalling','falling']])w[key]={reset(){},updateControls(){},start(rows){assert.deepEqual(Array.from(rows,r=>r.id).sort(),words.map(r=>r.id).sort());focused=kind;}};
w.TooweeSwordsBombsHearts={open:async c=>{special=c;}};
w.eval(read('pictionary.js'));w.eval(read('game-ui.js'));w.eval(read('games.js'));w.eval(read('teacher-game-setup.js'));w.eval(read('teacher-game-catalog.js'));
w.showTeacherSection=()=>w.openTeacherGameCatalog('English');
w.openTeacherGameCatalog(null);
const profileGrid=d.querySelector('#profileGamesPanel>.teacher-game-directory');assert(profileGrid);w.TooweeSaper={open:async c=>{special=c;}};const expected=['saper','dice','collections','sophie','match','memory','quiz','write','pictionary','falling','sbh'];
assert.deepEqual([...profileGrid.children].map(b=>b.dataset.teacherGameKind),expected);
assert.deepEqual([...d.querySelectorAll('#teacherGameCatalog>.teacher-game-directory>button')].map(b=>b.textContent),[...profileGrid.children].map(b=>b.textContent));
assert.equal(d.querySelectorAll('#profileGamesPanel>.sophie-launch').length,0);
for(const kind of expected){special=null;focused=null;profileGrid.querySelector('[data-teacher-game-kind="'+kind+'"]').click();await pause();const state=w.captureTeacherGameNavigation();assert.equal(state.context.profile_id,'p1',kind);assert.equal(state.context.lang,'Japanese',kind);assert.equal(state.language,'Japanese',kind);assert(!d.querySelector('.teacher-source-picker'),kind+' must skip pupil reselection');
 if(['sophie','collections'].includes(kind)){assert.equal(special.profile_id,'p1');assert.equal(special.lang,'Japanese');continue;}
 if(kind==='pictionary'){assert(d.querySelector('.pictionary-setup'));continue;}
 if(kind==='sbh'||kind==='saper'){const start=[...d.querySelectorAll('#teacherGameCatalog button')].find(b=>b.textContent==='Rozpocznij grę →');assert(start);start.click();await pause();assert(special.configured);assert.equal(special.language,'Japanese');assert.equal(special.questions.length,4);continue;}
 assert.equal(d.querySelector('[aria-label="Język gry"]').value,'Japanese');assert.equal(w.tooweeTeacherGameContext.profile_id,'p1');assert.equal(w.tooweeTeacherGameContext.words.length,4);
 d.getElementById('startGame').click();assert.equal(focused,kind,kind+' starts');
}
assert.deepEqual(errors,[]);assert.deepEqual(modeCalls,expected);assert(materialCalls.every(([id,l])=>id==='p1'&&l==='Japanese'));
// Directly opening one list must not include another list from the same pupil/language.
w.getStudentGameMaterials=async()=>({...ctx(),sets:[...ctx().sets,{id:'other-jp',name:'Inna lista',lang:'Japanese'}],words:[...ctx().words,{id:'excluded',folder_id:'other-jp',lang:'Japanese',word:'秘密',translation:'sekret'}]});
for(const kind of ['write','sophie','collections']){await w.openTeacherListGameCatalog('p1','jp-set','Japanese');assert.equal(d.querySelectorAll('[data-game-directory-source="list"] [data-teacher-game-kind]').length,11);d.querySelector('[data-game-directory-source="list"] [data-teacher-game-kind="'+kind+'"]').click();await pause();const scoped=w.captureTeacherGameNavigation().context;assert.equal(scoped.list_id,'jp-set');assert.equal(scoped.sets.length,1);assert.deepEqual(Array.from(scoped.words,x=>x.id).sort(),words.map(x=>x.id).sort());if(kind==='write')assert.equal(w.tooweeTeacherGameContext.words.length,4);else assert.equal(special.words.length,4);}
// The general game directory must open configuration immediately after mode selection.
w.eval(read('clear-game-setup.js'));
w.getTeacherGameMaterials=async l=>({name:l,lang:l,folders:[],sets:[{id:'jp-set',lang:'Japanese',name:'JP'}],words:words.filter(x=>x.lang===l)});
w.TooweeGameDelivery.pick=async kind=>['dice','sophie','collections'].includes(kind)?'online':'classroom';
for(const kind of expected){special=null;w.openTeacherGameCatalog('Japanese');d.querySelector('#teacherGameCatalog [data-teacher-game-kind="'+kind+'"]').click();await pause();
 assert(!d.querySelector('.teacher-source-picker'),kind+' must skip separate material page');
 const state=w.captureTeacherGameNavigation();assert.equal(state.context.directSource,'language',kind);assert.equal(state.context.lang,'Japanese');
 if(['sophie','collections'].includes(kind)){assert.equal(special.directSource,'language');continue;}
 const root=d.querySelector('.toowee-clear-setup');assert(root,kind+' direct configuration');assert.deepEqual([...root.querySelectorAll('.toowee-source-mode-tabs button')].map(x=>x.textContent),['Język','Uczeń']);
 if(kind==='dice'){assert.equal(state.context.deliveryMode,'online');assert.equal(root.querySelector('.toowee-setup-actions button:first-child').hidden,true);}
}
w.openTeacherGameCatalog('Japanese');d.querySelector('#teacherGameCatalog [data-teacher-game-kind="dice"]').click();await pause();
let root=d.querySelector('.toowee-clear-setup');root.querySelector('[data-source="student"]').click();let select=root.querySelector('.toowee-source-mode-pane select');select.value='p1';select.dispatchEvent(new w.Event('change'));await pause();
assert.equal(w.tooweeTeacherGameContext.profile_id,'p1');assert.equal(w.captureTeacherGameNavigation().context.directSource,'student');
root=d.querySelector('.toowee-clear-setup');assert(!root.querySelector('[data-source="set"]'));assert(root.querySelector('.toowee-quick-scope button[data-scope-index="2"]'),'vocabulary lists remain available');
root.querySelector('[data-source="language"]').click();await pause();assert.equal(w.captureTeacherGameNavigation().context.directSource,'language');assert(!d.querySelector('.teacher-source-picker'));
// An exercise set is launched from its library and stays locked to the original pool.
await w.openTeacherExerciseGame('dice',{name:'Zestaw ćwiczeń',lang:'Japanese',exerciseSet:true,exercise_set_id:'ex-1',folders:[],sets:[],words});
root=d.querySelector('.toowee-clear-setup');assert(root);assert.equal(root.dataset.fixedSource,'true');assert(!root.querySelector('.toowee-source-mode-tabs'));assert(!root.querySelector('.toowee-quick-scope'));assert(root.querySelector('.toowee-material-selected button').hidden);assert.equal(w.tooweeTeacherGameContext.exercise_set_id,'ex-1');assert.equal(w.tooweeTeacherGameContext.words.length,4);
assert.deepEqual(errors,[]);
w.close();console.log('PASS all profile games share catalog and launch with selected pupil and Japanese, without reselection');})().catch(e=>{console.error(e);process.exit(1)});
