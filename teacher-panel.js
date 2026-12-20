'use strict';
(()=>{
 const el=id=>document.getElementById(id),node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};let scope=null,catalogLanguage=null,catalogGlossary=false,openedSet=null;const languageNames={Japanese:'Japoński',English:'Angielski',Spanish:'Hiszpański'};let account=null,revision=0,current='students',libraryView='classes',data={groups:[],folders:[],sets:[]},editingGroup=null,groupEditSaved=null,busy=false,profileScope=null,profileRevision=0;
 const status=t=>{el('teacherPanelStatus').textContent=t;};
 function button(text,fn){const b=node('button',text);b.type='button';b.className='alt';b.onclick=()=>run(async()=>{await fn();if(b.closest('#teacherSidebar')&&!b.classList.contains('teacher-sidebar-toggle'))highlightNavigation(b);});return b;}
 async function rpc(action,p={}){const a=account,v=revision;if(!a?.userId||window.tooweeView!=='teacher')throw Error('Wybierz widok nauczyciela.');const r=await a.client.rpc('toowee_teacher',{p_action:action,p_data:p});if(v!==revision||a!==account)throw Error('Konto zostało zmienione.');if(r.error)throw Error('Panel nauczyciela wymaga konfiguracji. Kliknij „Aktualizuj panel nauczyciela”, skopiuj kod i uruchom w Supabase SQL Editor. '+r.error.message);if(action!=='words_update')data=r.data;return r.data;}
 async function run(fn){if(busy)return;const v=revision;busy=true;try{await fn();}catch(e){if(v===revision)status(e.message);}finally{if(v===revision){busy=false;window.recordTeacherNavigation?.();}}}
 const teacher=()=>window.tooweeView==='teacher';
 const allProfiles=()=>window.tooweeStudentProfiles||[];const profiles=()=>allProfiles().filter(p=>!scope||(p.languages||window.teacherProfileLanguages(p.id)).includes(scope));
 // Keep existing forms, handlers and imported material data; only reorganize their containers.
 const root=el('teacherControls'),nav=node('nav');nav.id='teacherNavigation';nav.setAttribute('aria-label','Panel nauczyciela');const panels={};for(const [key,label] of [['students','Moi uczniowie'],['groups','Grupy'],['games','Gry'],['homework','Homework'],['statistics','Statystyki'],['vocabulary','Słówka'],['resources','Zestawy']]){const b=button(label,async()=>{show(key,{showLibrary:true});if(key==='students')el('teacherListStudents').click();if(['groups','statistics','vocabulary'].includes(key))await refresh();});b.id='teacherNav-'+key;b.setAttribute('aria-controls','teacherPanel-'+key);nav.append(b);const panel=node('div');panel.id='teacherPanel-'+key;panel.hidden=key!=='students';panels[key]=panel;}
 // The label opens the main list; its separate chevron only expands sidebar shortcuts.
 const studentNavRow=node('div');studentNavRow.className='teacher-sidebar-nav-row';const studentNav=nav.querySelector('#teacherNav-students');studentNav.before(studentNavRow);studentNavRow.append(studentNav);
 const sidebarStudents=node('div');sidebarStudents.id='teacherSidebarStudents';sidebarStudents.className='teacher-sidebar-submenu';sidebarStudents.hidden=true;sidebarStudents.setAttribute('role','group');sidebarStudents.setAttribute('aria-label','Uczniowie w wybranym języku');studentNavRow.after(sidebarStudents);let studentListsOpen={};
 const studentToggle=button('',()=>{if(!scope)return;studentListsOpen[scope]=!studentListsOpen[scope];renderSidebarStudents();});studentToggle.id='teacherStudentsToggle';studentToggle.classList.add('teacher-sidebar-toggle');studentToggle.setAttribute('aria-controls',sidebarStudents.id);const chevron=node('span');chevron.setAttribute('aria-hidden','true');studentToggle.append(chevron);studentNavRow.append(studentToggle);
 function renderSidebarStudents(){const expanded=Boolean(scope&&studentListsOpen[scope]);sidebarStudents.hidden=!expanded;studentToggle.setAttribute('aria-expanded',String(expanded));studentToggle.setAttribute('aria-label',(expanded?'Zwiń':'Rozwiń')+' listę uczniów');sidebarStudents.replaceChildren();if(!scope)return;const list=profiles();for(const p of list){const name=((p.first_name||'')+' '+(p.last_name||'')).trim()+(p.student_id===account?.userId?' (Ty)':'');const b=button(name,async()=>{show('students');el('teacherListStudents').click();await window.openTeacherStudentProfile(p.id);});b.dataset.sidebarProfileId=p.id;sidebarStudents.append(b);}if(!list.length)sidebarStudents.append(node('p','Brak uczniów w tym języku.'));}
 const sidebarSections={},sectionListsOpen={};
 for(const [key,label] of [['groups','grupy'],['games','gry'],['statistics','statystyki'],['vocabulary','słownictwo']]){const row=node('div');row.className='teacher-sidebar-nav-row';const link=nav.querySelector('#teacherNav-'+key);link.before(row);row.append(link);const list=node('div');list.id='teacherSidebar-'+key;list.className='teacher-sidebar-submenu';list.hidden=true;list.setAttribute('role','group');list.setAttribute('aria-label',label);row.after(list);const toggle=button('',()=>{if(!scope)return;const state=sectionListsOpen[scope]||(sectionListsOpen[scope]={});state[key]=!state[key];renderSidebarSections();});toggle.id='teacherToggle-'+key;toggle.classList.add('teacher-sidebar-toggle');toggle.setAttribute('aria-controls',list.id);const arrow=node('span');arrow.setAttribute('aria-hidden','true');toggle.append(arrow);row.append(toggle);sidebarSections[key]={list,toggle,label};}
 function renderSidebarSections(){for(const [key,{list,toggle,label}] of Object.entries(sidebarSections)){const open=Boolean(scope&&sectionListsOpen[scope]?.[key]);list.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',(open?'Zwiń':'Rozwiń')+' '+label);list.replaceChildren();if(!scope)continue;
 if(key==='groups'){for(const g of (data.groups||[]).filter(g=>g.lang===scope))list.append(button(g.name,async()=>{show('groups');await window.openTeacherGroup(g);}));if(!list.children.length)list.append(node('p','Brak grup w tym języku.'));}
 if(key==='games')for(const [kind,name] of Object.entries({collections:'Kolekcje Sophisi',sophie:'Saszetki Sophie',match:'Połącz w pary',memory:'Memory',quiz:'Wybierz tłumaczenie',write:'Wpisz słówko',pictionary:'Pictionary',falling:'Spadające słówka'}))list.append(button(name,()=>{show('games');window.openTeacherGameKind?.(kind);}));
 if(key==='statistics'){list.append(button('Podsumowanie',async()=>{show('statistics');await refresh();}));for(const p of profiles())list.append(button(((p.first_name||'')+' '+(p.last_name||'')).trim(),async()=>{show('students');el('teacherListStudents').click();await window.openTeacherStudentProfile(p.id);el('profileStatisticsTab').click();}));}
 if(key==='vocabulary')for(const [view,label] of [['classes','Klasy i foldery'],['sets','Listy słówek'],['base','Baza słów']])list.append(button(label,async()=>{libraryView=view;show('vocabulary');await refresh();}));
 }}
 const heading=[...root.children].find(n=>n.tagName==='H3'&&n.textContent==='Zarządzaj uczniami');let next=heading;while(next){const n=next.nextSibling;panels.students.append(next);next=n;}heading.textContent='Moi uczniowie';heading.hidden=true;
 panels.games.append(node('h3','Gry dla uczniów'),root.querySelector('.sophie-launch'));
 panels.statistics.append(node('h3','Statystyki'),node('p','Przegląd ogólny, wyniki każdej gry i statystyki poszczególnych uczniów.'));
 const statisticsMenu=node('div');statisticsMenu.className='teacher-statistics-menu';statisticsMenu.setAttribute('role','group');statisticsMenu.setAttribute('aria-label','Działy statystyk');const statisticSections={},statisticsButtons={};
 for(const [key,label,description,icon] of [['overview','Przegląd','Podsumowanie wybranego języka','statistics'],['students','Uczniowie','Nauka, postępy i trudne słówka','words'],['games','Historia gier','Wyniki i odpowiedzi uczestników','games']]){const section=node('section');section.id='teacherStatisticsSection-'+key;section.hidden=key!=='overview';section.className='teacher-statistics-section';statisticSections[key]=section;const b=button('',()=>window.selectTeacherStatisticsView(key));b.className='teacher-statistics-menu-item';b.setAttribute('aria-controls',section.id);b.setAttribute('aria-pressed',String(key==='overview'));const image=node('img');image.src='assets/profile-'+icon+'-pastel.svg';image.alt='';const text=node('span');text.append(node('strong',label),node('small',description));b.append(image,text);statisticsButtons[key]=b;statisticsMenu.append(b);}
 panels.statistics.append(statisticsMenu,...Object.values(statisticSections));
 const overview=node('div');overview.id='teacherOverview';statisticSections.overview.append(node('h4','Przegląd języka'),overview,node('p','Wybierz „Uczniowie”, aby sprawdzić indywidualne postępy, lub „Historia gier”, aby zobaczyć wyniki rozgrywek.'));
 const statSelect=node('select');statSelect.id='teacherStatisticsStudent';statSelect.setAttribute('aria-label','Uczeń — statystyki');const studentStatsOpen=button('Pokaż statystyki ucznia',async()=>{if(!statSelect.value)throw Error('Wybierz ucznia.');show('students');await window.openTeacherStudentProfile(statSelect.value);el('profileStatisticsTab').click();});studentStatsOpen.disabled=true;statSelect.onchange=()=>{studentStatsOpen.disabled=!statSelect.value;};statisticSections.students.append(node('h4','Statystyki ucznia'),node('p','Wybierz ucznia z tego języka, aby zobaczyć jego naukę, postępy i wyniki gier.'),statSelect,studentStatsOpen);
 const gamesRefresh=el('statisticsGames');gamesRefresh.textContent='Odśwież historię';const specialHistory=node('div');specialHistory.id='teacherSpecialGameHistories';specialHistory.className='actions';specialHistory.setAttribute('aria-label','Historie pozostałych trybów gier');const collectionHistory=button('Kolekcje Sophisi',()=>window.openCollectionsHistory?.()),diceHistory=button('Magic Dice',async()=>{if(!window.MagicDiceClassroom)throw Error('Nie udało się wczytać Magic Dice. Odśwież stronę.');await window.MagicDiceClassroom.history(account.client,account.userId);});for(const [card,kind] of [[collectionHistory,'collections'],[diceHistory,'magic-dice']]){card.classList.add('cozy-game-choice','teacher-history-choice');card.dataset.teacherGameKind=kind;card.setAttribute('aria-label','Historia gier: '+card.textContent);const label=node('strong',card.textContent);card.replaceChildren(label,node('small','Zobacz rozgrywki i wyniki →'));specialHistory.append(card);}statisticSections.games.append(node('h4','Historia gier'),node('p','Poniżej znajdziesz wyniki gier. Kolekcje Sophisi i Magic Dice mają osobne widoki szczegółów.'),specialHistory);const historyToolbar=node('div');historyToolbar.className='teacher-history-toolbar';historyToolbar.append(node('h4','Pozostałe rozgrywki'),gamesRefresh);const legacyHistoryTitle=el('gameStatisticsPanel').querySelector('h3');if(legacyHistoryTitle)legacyHistoryTitle.hidden=true;statisticSections.games.append(historyToolbar,el('gameStatisticsPanel'));panels.statistics.append(el('statisticsStatus'));
 window.selectTeacherStatisticsView=(key,load=true)=>{if(!statisticSections[key])return;for(const k of Object.keys(statisticSections)){statisticSections[k].hidden=k!==key;statisticsButtons[k].setAttribute('aria-pressed',String(k===key));}if(key==='games'&&load)gamesRefresh.click();};

 const setup=el('statisticsSetup');setup.textContent='Aktualizuj panel nauczyciela';const setupSql=el('statisticsSql');
 // Empty legacy toolbar wrappers no longer occupy the top of the teacher page.
 const entry=node('div');entry.id='teacherEntry';const entries=node('div');entries.className='teacher-entry-grid';for(const [value,label] of [...Object.entries(languageNames),['all-students','Wszyscy uczniowie'],['all-groups','Wszystkie grupy'],['all-homework','Homework'],['all-vocabulary','Wszystkie słówka'],['all-resources','Zestawy'],['all-games','Gry']]){const flag=Object.hasOwn(languageNames,value);const b=button(label,()=>enter(value));b.id='teacherEntry-'+value;if(flag){b.prepend(languageFlag(value));b.classList.add('teacher-language-toggle');b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls',nav.id);const arrow=node('span');arrow.className='teacher-language-chevron';arrow.setAttribute('aria-hidden','true');b.append(arrow);}entries.append(b);}const languageList=node('div');languageList.id='teacherLanguageList';languageList.className='teacher-entry-grid teacher-language-list';languageList.hidden=true;languageList.setAttribute('role','group');languageList.setAttribute('aria-label','Języki');for(const lang of Object.keys(languageNames))languageList.append(entries.querySelector('#teacherEntry-'+lang));for(const code of Object.keys(languageNames)){const b=languageList.querySelector('#teacherEntry-'+code),arrow=b.querySelector('.teacher-language-chevron');arrow.removeAttribute('aria-hidden');arrow.setAttribute('role','button');arrow.tabIndex=0;arrow.setAttribute('aria-label','Rozwiń '+languageNames[code]);const expand=e=>{e.preventDefault();e.stopPropagation();if(scope!==code){scope=code;window.tooweeTeacherLanguage=code;el('profileLanguage').value=code;el('profileLanguage').disabled=true;b.after(nav);nav.hidden=false;renderSidebarStudents();renderSidebarSections();}else nav.hidden=!nav.hidden;b.setAttribute('aria-expanded',String(!nav.hidden));arrow.setAttribute('aria-expanded',String(!nav.hidden));};arrow.addEventListener('click',expand);arrow.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')expand(e);});}

 const languageToggle=button('Języki',()=>{scope=null;window.tooweeTeacherLanguage=null;showHome();});languageToggle.id='teacherLanguagesToggle';languageToggle.classList.add('teacher-language-toggle');languageToggle.setAttribute('aria-controls',languageList.id);const languageArrow=node('span');languageArrow.className='teacher-language-chevron';languageArrow.setAttribute('aria-hidden','true');const languageRow=node('div');languageRow.className='teacher-sidebar-nav-row teacher-global-nav-row';const expandLanguages=button('',()=>setLanguagesOpen(languageList.hidden));expandLanguages.id='teacherLanguagesExpand';expandLanguages.classList.add('teacher-sidebar-toggle');expandLanguages.setAttribute('aria-label','Rozwiń języki');expandLanguages.setAttribute('aria-controls',languageList.id);expandLanguages.append(languageArrow);languageRow.append(languageToggle,expandLanguages);entries.prepend(languageRow,languageList);
 function setLanguagesOpen(open){languageList.hidden=!open;languageToggle.setAttribute('aria-expanded',String(open));expandLanguages.setAttribute('aria-expanded',String(open));}
 setLanguagesOpen(false);entry.append(entries);const back=button('← Języki i widoki ogólne',async()=>{scope=null;window.tooweeTeacherLanguage=null;showHome();});back.id='teacherHome';const sidebar=node('aside');sidebar.id='teacherSidebar';sidebar.setAttribute('aria-label','Nawigacja nauczyciela');sidebar.append(node('h2','Nauczyciel'),entry,back);languageList.append(nav);document.body.prepend(sidebar);const welcome=node('div');welcome.id='teacherWelcome';root.replaceChildren(welcome,...Object.values(panels));const note=node('p');note.id='teacherPanelStatus';note.setAttribute('role','status');root.append(note,setup,setupSql);
 const globalSections={},globalListsOpen={};
 for(const [key,label] of [['students','wszystkich uczniów'],['groups','wszystkie grupy'],['games','gry'],['vocabulary','całe słownictwo']]){const link=el('teacherEntry-all-'+key),row=node('div');row.className='teacher-sidebar-nav-row teacher-global-nav-row';link.before(row);row.append(link);const list=node('div');list.id='teacherGlobalList-'+key;list.className='teacher-sidebar-submenu';list.hidden=true;list.setAttribute('role','group');list.setAttribute('aria-label',label);row.after(list);const toggle=button('',async()=>{globalListsOpen[key]=!globalListsOpen[key];renderGlobalSidebar();if(globalListsOpen[key]){await rpc('load');renderGlobalSidebar();}});toggle.id='teacherGlobalToggle-'+key;toggle.classList.add('teacher-sidebar-toggle');toggle.setAttribute('aria-controls',list.id);const arrow=node('span');arrow.setAttribute('aria-hidden','true');toggle.append(arrow);row.append(toggle);globalSections[key]={list,toggle,label};}
 const playEntry=button('Graj',()=>window.openTooWeeGameJoin?.());playEntry.id='teacherPlayEntry';globalSections.games.list.after(playEntry);
 function renderGlobalSidebar(){for(const [key,{list,toggle,label}] of Object.entries(globalSections)){const open=Boolean(globalListsOpen[key]);list.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',(open?'Zwiń':'Rozwiń')+' '+label);list.replaceChildren();if(!account?.userId||!teacher())continue;
 if(key==='students'){for(const p of allProfiles()){const name=((p.first_name||'')+' '+(p.last_name||'')).trim()+(p.student_id===account.userId?' (Ty)':'');list.append(button(name,async()=>{await enter('all-students');await window.openTeacherStudentProfile(p.id);}));}if(!list.children.length)list.append(node('p','Nie masz jeszcze uczniów.'));}
 if(key==='groups'){for(const g of data.groups||[])list.append(button(g.name+' · '+(languageNames[g.lang]||g.lang||''),async()=>{await enter('all-groups');const latest=(data.groups||[]).find(item=>item.id===g.id);if(latest)await window.openTeacherGroup(latest);}));if(!list.children.length)list.append(node('p','Nie masz jeszcze grup.'));}
 if(key==='games')for(const [kind,name] of Object.entries({collections:'Kolekcje Sophisi',sophie:'Saszetki Sophie',match:'Połącz w pary',memory:'Memory',quiz:'Wybierz tłumaczenie',write:'Wpisz słówko',pictionary:'Pictionary',falling:'Spadające słówka'}))list.append(button(name,async()=>{await enter('all-games');window.openTeacherGameKind?.(kind);}));
 if(key==='vocabulary')for(const language of window.tooweeTeacherPreferences?.languages||Object.keys(languageNames))list.append(button(languageNames[language]||language,async()=>{await enter('all-vocabulary');catalogLanguage=language;await renderAllWords();}));
 }}
 function field(parent,label,input){const l=node('label',label);l.append(input);parent.append(l);return input;}
 function input(){return node('input');}
 const groupActions=node('div');groupActions.className='actions';const groupList=node('div');groupList.id='teacherGroupsList';const groupForm=node('form');groupForm.id='teacherGroupForm';groupForm.hidden=true;const groupLang=node('select');for(const [v,n] of Object.entries(languageNames))groupLang.add(new Option(n,v));field(groupForm,'Język grupy',groupLang);const gn=field(groupForm,'Nazwa grupy',input());gn.id='teacherGroupName';gn.required=true;gn.maxLength=200;const members=node('div');members.id='teacherGroupMembers';const save=node('button','Zapisz grupę');save.type='submit';groupForm.append(members,save);groupActions.append(button('Lista grup',async()=>{groupForm.hidden=true;groupList.hidden=false;groupActions.firstElementChild.hidden=true;await refresh();}),button('Stwórz grupę',async()=>{editingGroup=null;groupActions.firstElementChild.hidden=false;groupLang.value=scope||'English';gn.value='';groupList.hidden=true;groupForm.hidden=false;renderMembers([]);}));groupActions.firstElementChild.hidden=true;const groupViews=node('div');groupViews.className='material-view-switch teacher-group-view-switch';groupViews.setAttribute('role','group');groupViews.setAttribute('aria-label','Widok grup');const groupViewButtons=[];function setGroupView(mode){groupList.dataset.groupView=mode;for(const b of groupViewButtons)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));try{localStorage.setItem('toowee-group-view',mode);}catch{}}for(const [mode,label] of [['tiles','▦ Kafelki'],['list','☰ Lista']]){const b=button(label,()=>setGroupView(mode));b.dataset.mode=mode;groupViewButtons.push(b);groupViews.append(b);}let savedGroupView='tiles';try{savedGroupView=localStorage.getItem('toowee-group-view')||'tiles';}catch{}setGroupView(savedGroupView==='list'?'list':'tiles');const groupToolbar=node('div');groupToolbar.id='teacherGroupToolbar';groupToolbar.className='teacher-directory-toolbar';groupActions.lastElementChild.classList.add('teacher-primary-add');groupActions.lastElementChild.textContent='＋ Dodaj grupę';groupActions.classList.add('teacher-directory-create');groupToolbar.append(groupViews,groupActions);panels.groups.append(node('h3','Grupy'),groupToolbar,groupList,groupForm);
 function renderMembers(chosen){members.replaceChildren(node('p','Dodaj uczniów do grupy:'));for(const p of profiles()){const label=node('label'),check=input();check.type='checkbox';check.value=p.id;check.checked=chosen.includes(p.id);label.append(check,document.createTextNode(p.first_name+' '+p.last_name));members.append(label);}if(!profiles().length)members.append(node('p','Najpierw dodaj uczniów w „Moi uczniowie”.'));}
 groupForm.onsubmit=e=>{e.preventDefault();void run(async()=>{const students=[...members.querySelectorAll('input:checked')].map(i=>i.value);await rpc(editingGroup?'group_save':'group_create',{id:editingGroup,name:gn.value,lang:groupLang.value,students});groupForm.hidden=true;groupActions.firstElementChild.hidden=true;if(groupEditSaved){const done=groupEditSaved;groupEditSaved=null;done(data.groups.find(g=>g.id===editingGroup));}else{groupList.hidden=false;renderGroups();}status('Grupa zapisana.');});};
 function renderGroups(){renderSidebarSections();renderGlobalSidebar();groupList.replaceChildren();for(const g of data.groups.filter(g=>!scope||g.lang===scope)){const card=node('div');card.className='question teacher-group-card';card.dataset.sortName=g.name;card.dataset.playKey='group:'+g.id;if(g.updated_at)card.dataset.modified=g.updated_at;const open=button(g.name+' · '+(languageNames[g.lang]||'Bez przypisanego języka'),async()=>{await window.openTeacherGroup(g);});open.className='teacher-group-open';const icon=node('img');icon.src='assets/group-people.png';icon.alt='';icon.className='teacher-group-icon';icon.width=48;icon.height=40;open.prepend(icon);card.append(open,node('p','Uczniowie: '+g.students.length));groupList.append(card);}if(!data.groups.length)groupList.append(node('p','Nie masz jeszcze grup. Wybierz „Stwórz grupę”.'));}
 window.mountTeacherGroupEditor=(g,parent,onSaved)=>{editingGroup=g.id;groupLang.value=g.lang||scope||'English';gn.value=g.name;renderMembers(g.students);groupEditSaved=onSaved;groupForm.hidden=false;parent.append(groupForm);return()=>{groupEditSaved=null;groupForm.hidden=true;panels.groups.insertBefore(groupForm,el('groupVocabulary'));};};
 const lang=node('select');lang.id='teacherLibraryLanguage';lang.setAttribute('aria-label','Język słownictwa');for(const [v,n] of [['English','Angielski'],['Japanese','Japoński'],['Spanish','Hiszpański']])lang.add(new Option(n,v));const vocabActions=node('div');vocabActions.className='actions';for(const [v,n] of [['classes','Klasy'],['sets','Listy słówek'],['base','Baza słów']]){const b=button(n,async()=>{libraryView=v;renderVocabulary();});b.id='teacherVocabulary-'+v;vocabActions.append(b);}const vocab=node('div');vocab.id='teacherVocabularyContent';const vocabCreationBar=node('div');vocabCreationBar.id='vocabularyCreationBar';const vocabSearchHost=node('div');vocabSearchHost.id='vocabularySearchHost';const vocabViewControls=node('div');vocabViewControls.id='vocabularyViewControls';vocabViewControls.append(vocabActions);panels.vocabulary.append(node('h3','Słówka'),lang,vocabCreationBar,vocabSearchHost,vocabViewControls,vocab);lang.onchange=()=>{renderVocabulary();};

 const materialDialog=node('dialog');materialDialog.id='teacherMaterialDialog';document.body.append(materialDialog);
 function showMaterialForm(title,build){materialDialog.replaceChildren(node('h3',title));const content=node('div'),note=node('p');note.setAttribute('role','status');materialDialog.append(content,note,button('Anuluj',async()=>{materialDialog.close?.();materialDialog.removeAttribute('open');}));build(content,note);if(materialDialog.showModal)materialDialog.showModal();else materialDialog.setAttribute('open','');}
 async function materialChange(action,p){const changedSet=data.sets.find(s=>s.id===(p.id||p.set_id)),changedFolder=data.folders.find(f=>f.id===(p.id||changedSet?.folder_id)),groupId=changedSet?.group_id||changedFolder?.group_id;await rpc(action,p);materialDialog.close?.();materialDialog.removeAttribute('open');await refresh();if(current==='students'&&profileScope)await window.openTeacherStudentProfile(profileScope.id);if(typeof loadLibrary==='function')await loadLibrary();if(current==='resources')await window.openExerciseSets?.();if(current==='groups'&&groupId){const g=data.groups.find(g=>g.id===groupId);if(g)await window.openTeacherGroup?.(g,{tab:'vocabulary'});}}
 async function sharedMaterials(action, params){
  const a=account,v=revision;
  const result=await a.client.rpc('toowee_shared_materials',{p_action:action,p_data:params});
  if(a!==account||v!==revision)throw Error('Konto zostało zmienione.');
  if(result.error)throw Error(result.error.message);
  return result.data;
 }
 function closeSharedMaterialForm(){
  materialDialog.close?.();
  materialDialog.removeAttribute('open');
 }
 let closeLibraryScreen=null;
 document.addEventListener('click',event=>{
  if(closeLibraryScreen&&event.target.closest('#teacherSidebar button, .site-logo-button'))closeLibraryScreen();
 },true);
 for(const event of ['toowee-account','toowee-role','toowee-tab']){
  window.addEventListener(event,()=>closeLibraryScreen?.());
 }
 function shareFromLibrary(profile,folders){
  closeLibraryScreen?.();
  const opener=document.activeElement,scrollPosition=window.scrollY;
  const area=node('section'),heading=node('div'),title=node('h2','Biblioteka słówek'),note=node('p');
  let savingShare=false;
  area.id='teacherSharedLibraryScreen';
  title.id='teacherSharedLibraryTitle';
  area.setAttribute('aria-labelledby',title.id);
  heading.className='shared-library-heading';
  note.className='shared-library-status';
  note.setAttribute('role','status');
  const back=button('← Wróć do profilu',()=>{if(!savingShare)close(true);});
  heading.append(title,back);
  area.append(heading);
  function close(restoreFocus=false){
   closeLibraryScreen=null;
   area.remove();
   delete document.body.dataset.sharedLibrary;
   if(restoreFocus){
    opener?.focus({preventScroll:true});
    window.scrollTo(0,scrollPosition);
   }
  }
  closeLibraryScreen=close;
  document.querySelector('main').append(area);
  document.body.dataset.sharedLibrary='open';
  const form=node('form'),filters=node('div'),kind=node('select'),studentFilter=node('select'),search=input();
  const results=node('div'),preview=node('ul'),destination=node('select'),save=node('button','Udostępnij');
  form.className='shared-library-picker';filters.className='shared-library-filters';
  results.className='shared-library-results';results.setAttribute('role','group');results.setAttribute('aria-label','Materiały z biblioteki');
  preview.className='shared-library-preview';
  const libraryFolders=[...data.folders],librarySets=[...data.sets];
  const folderById=new Map(libraryFolders.map(f=>[f.id,f]));
  const normalize=value=>value.toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu,'').replace(/ł/g,'l');
  const pupils=allProfiles().filter(p=>p.id!==profile.id);
  const pupilName=p=>[p.first_name,p.last_name].filter(Boolean).join(' ');
  const namesById=new Map(pupils.map(p=>[p.id,pupilName(p)]));
  let selection=null,shared=null,loading=false,filterRequest=0;

  function lineage(id){
   const chain=[],seen=new Set();
   while(folderById.has(id)&&!seen.has(id)){
    const folder=folderById.get(id);
    chain.unshift(folder);seen.add(id);id=folder.parent_id;
   }
   return chain;
  }
  function folderName(id){return lineage(id).map(f=>f.name).join(' / ');}
  const folderPaths=new Map(libraryFolders.map(folder=>[folder.id,folderName(folder.id)]));
  const labelFor=item=>languageNames[item.lang]||item.lang||'';
  const byName=(a,b)=>a.localeCompare(b,'pl');
  kind.add(new Option('Listy słówek','set'));kind.add(new Option('Foldery','folder'));
  studentFilter.add(new Option('Cała biblioteka',''));
  for(const pupil of [...pupils].sort((a,b)=>byName(pupilName(a),pupilName(b)))){
   studentFilter.add(new Option(pupilName(pupil),pupil.id));
  }
  search.type='search';search.placeholder='Szukaj listy lub folderu…';
  field(filters,'Szukaj',search);field(filters,'Materiały ucznia',studentFilter);field(filters,'Pokaż',kind);
  const details=node('div'),footer=node('div');
  details.className='shared-library-details';footer.className='shared-library-footer';
  details.append(preview);field(details,'Folder docelowy u ucznia',destination);
  footer.append(note,save);
  form.append(filters,results,details,footer);area.append(form);

  function updateSelection(){
   destination.replaceChildren(new Option('Główny poziom profilu',''));
   destination.parentElement.hidden=kind.value==='folder'||!selection;
   if(kind.value==='set'&&selection){
    for(const folder of folders.filter(f=>!f.shared&&f.lang===selection.lang))destination.add(new Option(folder.name,folder.id));
   }
   preview.replaceChildren();preview.hidden=kind.value!=='folder'||!selection;
   if(!preview.hidden){
    const lists=librarySets.filter(list=>lineage(list.folder_id).some(folder=>folder.id===selection.id));
    for(const list of lists)preview.append(node('li',list.name));
    if(!lists.length)preview.append(node('li','Ten folder jest pusty.'));
   }
   save.disabled=!selection;
  }
  function renderResults(){
   const filter=studentFilter.value,query=normalize(search.value.trim());
   const all=kind.value==='set'?librarySets:libraryFolders;
   const sharedIds=new Set((kind.value==='set'?shared?.sets:shared?.folders)?.map(item=>item.id));
   if(loading){
    results.replaceChildren(node('p','Wczytywanie materiałów ucznia…'));
    updateSelection();
    return;
   }
   const matches=all.filter(item=>{
    const folderId=kind.value==='set'?item.folder_id:item.id;
    const owner=item.profile_id||folderById.get(folderId)?.profile_id;
    const matchesPupil=!filter||owner===filter||sharedIds.has(item.id);
    return matchesPupil&&normalize([item.name,folderPaths.get(folderId),labelFor(item),namesById.get(owner)].filter(Boolean).join(' ')).includes(query);
   }).sort((a,b)=>byName(a.name,b.name));
   if(selection&&!matches.some(item=>item.id===selection.id))selection=null;
   results.replaceChildren();
   for(const item of matches){
    const row=node('label'),choice=input(),text=node('span'),illustration=node('img');
    illustration.src=kind.value==='folder'?'assets/exercise-folder-box.webp':'assets/exercise-set-cards.webp';
    illustration.alt='';illustration.loading='lazy';row.classList.add('shared-library-tile');
    choice.type='radio';choice.name='shared-material';choice.value=item.id;choice.checked=selection?.id===item.id;
    const path=folderPaths.get(kind.value==='set'?item.folder_id:item.id);
    text.append(node('strong',item.name),node('small',[labelFor(item),path&&path!==item.name?path:''].filter(Boolean).join(' · ')));
    choice.onchange=()=>{selection=item;updateSelection();};
    row.append(choice,illustration,text);results.append(row);
   }
   if(!matches.length)results.append(node('p','Brak materiałów pasujących do wyszukiwania.'));
   updateSelection();
  }
  kind.onchange=()=>{selection=null;renderResults();};
  search.oninput=renderResults;
  studentFilter.onchange=async()=>{
   const pupil=studentFilter.value,request=++filterRequest;
   selection=null;shared=null;loading=Boolean(pupil);note.textContent='';renderResults();
   if(!pupil)return;
   try{
    const materials=await sharedMaterials('profile',{profile_id:pupil});
    if(request===filterRequest)shared=materials;
   }catch(error){
    if(request===filterRequest)note.textContent='Nie udało się wczytać udostępnionych materiałów ucznia. '+error.message;
   }finally{
    if(request===filterRequest){loading=false;renderResults();}
   }
  };
  renderResults();
  form.onsubmit=async e=>{
   e.preventDefault();if(!selection||save.disabled)return;
   const params={profile_id:profile.id,kind:kind.value,id:selection.id,destination_id:kind.value==='set'?destination.value:null};
   savingShare=true;back.disabled=true;
   const controls=[...form.elements];controls.forEach(control=>{control.disabled=true;});
   try{
    await sharedMaterials('share',params);
    if(!area.isConnected)return;
    close(true);
    await window.openTeacherStudentProfile(profile.id,selection.lang);
   }catch(error){note.textContent=error.message;}finally{savingShare=false;back.disabled=false;controls.forEach(control=>{control.disabled=false;});updateSelection();}
  };
  window.scrollTo(0,0);
  search.focus({preventScroll:true});
 }
 function sharedMenu(parent,kind,item,profile,folders=[]){
  labelMaterialLanguage(parent,item.lang||profile.lang);
  const {control,options}=materialMenuControls(item.name);
  options.addEventListener('click',()=>closeMaterialMenus());
  if(kind==='set')options.append(button('Wygeneruj grę',()=>window.openTeacherListGameCatalog(profile.id,item.id,profile.lang)));
  if(kind==='folder')options.append(button('Wygeneruj grę',()=>window.openTeacherFolderGameCatalog(item.id,item.lang||profile.lang,profile.id)));
  if(kind==='set'&&item.direct)options.append(button('Zmień folder u ucznia',()=>showMaterialForm('Przenieś listę u ucznia',(area,note)=>{
   const form=node('form'),destination=node('select');destination.add(new Option('Główny poziom profilu',''));for(const f of folders.filter(f=>!f.shared))destination.add(new Option(f.name,f.id));
   destination.value=item.folder_id||'';field(form,'Folder docelowy',destination);const save=node('button','Zapisz');form.append(save);area.append(form);
   form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{await sharedMaterials('share',{profile_id:profile.id,kind,id:item.id,destination_id:destination.value});closeSharedMaterialForm();await window.openTeacherStudentProfile(profile.id);}catch(error){note.textContent=error.message;save.disabled=false;}};
  })));
  if(kind==='folder'||item.direct)options.append(button('Odepnij od ucznia',async()=>{
   await sharedMaterials('unshare',{profile_id:profile.id,kind,id:item.id});
   await window.openTeacherStudentProfile(profile.id);
  }));
  if(options.childElementCount)parent.append(control);
 }
 function materialOwner(kind,item){return (kind==='folder'?data.folders:data.sets).find(m=>m.id===item.id)?.profile_id||item.profile_id||null;}
 function appendMaterialOwner(parent,kind,item){const owner=allProfiles().find(p=>p.id===materialOwner(kind,item));if(!owner)return;const list=node('div'),label=node('label'),check=input();list.className='material-recipient-list';check.type='checkbox';check.value=owner.id;check.checked=true;check.disabled=true;check.setAttribute('aria-label',owner.first_name+' '+owner.last_name);label.append(check,document.createTextNode((owner.first_name+' '+owner.last_name).trim()+' — przypisano'));list.append(label);parent.append(node('p','Przypisany uczeń'),list);}
 function closeMaterialMenus(except){for(const menu of document.querySelectorAll('.material-actions'))if(menu!==except){menu.querySelector('.material-menu-options').hidden=true;menu.querySelector('.material-menu-toggle').setAttribute('aria-expanded','false');}}
 document.addEventListener('click',e=>{if(!e.target.closest('.material-actions'))closeMaterialMenus();},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMaterialMenus();});
 async function groupMaterialRpc(action,params){const a=account,v=revision;const r=await a.client.rpc('toowee_group_vocabulary',{p_action:action,p_data:params});if(v!==revision||a!==account)throw Error('Konto zostało zmienione.');if(r.error)throw Error(r.error.message);return r.data;}
 function assignMaterialToGroup(kind,item){showMaterialForm('Przypisz do grupy',(area,note)=>{const form=node('form'),select=node('select'),label=node('label','Grupa');select.required=true;select.setAttribute('aria-label','Grupa docelowa');select.add(new Option('Wybierz grupę',''));for(const g of data.groups.filter(g=>g.lang===item.lang&&g.id!==item.group_id))select.add(new Option(g.name,g.id));label.append(select);form.append(label,node('p','Dodamy wspólną kopię materiałów dla wszystkich uczniów grupy. Oryginał pozostanie na miejscu.'),node('button','Przypisz do grupy'));form.onsubmit=e=>{e.preventDefault();void run(async()=>{try{if(!select.value)throw Error('Wybierz grupę w języku materiału.');const params={group_id:select.value,kind,source_id:item.id};if(kind==='set'){let m=await groupMaterialRpc('load',{group_id:select.value});let folder=m.folders[0];if(!folder){m=await groupMaterialRpc('folder_create',{group_id:select.value,name:'Ogólne'});folder=m.folders[0];}params.folder_id=folder.id;}await groupMaterialRpc('copy',params);if(kind==='folder')await window.assignExerciseFolder?.(item.id,{group_id:select.value});materialDialog.close?.();materialDialog.removeAttribute('open');await refresh();status('Materiał przypisany całej grupie.');}catch(err){note.textContent=err.message;}});};area.append(form);if(select.options.length===1)note.textContent='Brak innych grup w tym języku.';});}
 function addSetToFolder(folder){createSetForm(null,[folder],folder.profile_id||null,folder);}
 function copyMaterial(kind,item){
  const source={...((kind==='folder'?data.folders:data.sets).find(x=>x.id===item.id)||{}),...item};
  const sourceFolder=kind==='folder'?source:data.folders.find(f=>f.id===source.folder_id);
  const ownerProfile=source.profile_id||sourceFolder?.profile_id||null,groupId=source.group_id||sourceFolder?.group_id||null;
  const language=source.lang||sourceFolder?.lang||profileScope?.lang||scope||catalogLanguage||lang.value;
  const folders=data.folders.filter(f=>f.lang===language&&(groupId?f.group_id===groupId:!f.group_id&&(f.profile_id||null)===ownerProfile));
  showMaterialForm('Utwórz kopię',(area,note)=>{
   const form=node('form'),name=field(form,'Nazwa kopii',input());name.value=(source.name+' · kopia').slice(0,200);name.required=true;name.maxLength=200;
   const target=node('select');target.setAttribute('aria-label','Folder docelowy kopii');for(const f of folders)target.add(new Option(f.name,f.id));target.add(new Option('Nowy folder',''));target.value=source.folder_id||folders[0]?.id||'';
   if(kind==='set'){const label=node('label','Folder docelowy');label.append(target);form.append(label);}
   form.append(node('p','Powstanie osobna kopia z własnymi słówkami. Zmiany w kopii nie zmienią oryginału ani jego przypisań.'),node('button','Utwórz kopię'));
   form.onsubmit=e=>{e.preventDefault();void run(async()=>{try{
    await rpc('load');let copiedId=null;
    if(groupId){
     const before=await groupMaterialRpc('load',{group_id:groupId});let folder=target.value;
     if(kind==='set'&&!folder){const old=new Set(before.folders.map(f=>f.id));const created=await groupMaterialRpc('folder_create',{group_id:groupId,name:'Kopie list słówek'});folder=created.folders.find(f=>!old.has(f.id))?.id;if(!folder)throw Error('Nie udało się ustalić folderu kopii.');}
     const copied=await groupMaterialRpc('copy',{group_id:groupId,kind,source_id:source.id,folder_id:folder||null});
     copiedId=kind==='set'?copied.created_set_id:copied.folders.find(f=>!before.folders.some(old=>old.id===f.id))?.id;
     if(!copiedId)throw Error('Kopia została wysłana, ale nie udało się jej odczytać. Odśwież materiały przed ponowieniem.');
    }else{
     const sourceSets=kind==='folder'?data.sets.filter(s=>s.folder_id===source.id):data.sets.filter(s=>s.id===source.id);
     if(sourceSets.some(s=>s.words>500))throw Error('Jednorazowo można skopiować listę zawierającą maksymalnie 500 słówek.');
     let folder=kind==='set'?target.value:null;
     if(!folder){const before=new Set(data.folders.map(f=>f.id));const created=await rpc('folder_create',{profile_id:ownerProfile,lang:language,name:kind==='folder'?name.value:'Kopie list słówek'});folder=created.folders.find(f=>!before.has(f.id))?.id;if(!folder)throw Error('Nie udało się ustalić folderu kopii.');}
     if(kind==='folder')copiedId=folder;
     for(const set of sourceSets){const r=await rpc('set_copy',{set_id:set.id,folder_id:folder});if(kind==='set')copiedId=r.created_set_id;}
     if(!copiedId)throw Error('Lista nie jest już dostępna. Odśwież widok.');
    }
    await rpc('material_edit',{kind,id:copiedId,name:name.value});materialDialog.close?.();materialDialog.removeAttribute('open');await refresh();if(groupId)await window.refreshOpenGroupMaterials?.();else if(ownerProfile&&current==='students')await window.openTeacherStudentProfile(ownerProfile);if(typeof loadLibrary==='function')await loadLibrary();status('Utworzono niezależną kopię. Oryginał pozostał bez zmian.');
   }catch(err){note.textContent=err.message;}});};area.append(form);
  });
 }
 window.openTeacherMaterialCopy=copyMaterial;
 window.attachTeacherCopyMenu=(parent,kind,item)=>{
  if(kind==='set'){if(teacher())materialMenu(parent,kind,item);return;}
  if(parent.querySelector(':scope > .material-actions'))return;if(kind==='folder'&&parent.tagName==='SUMMARY')bindListDrag(parent.parentElement,kind,item);if(kind==='set'&&parent.classList.contains('material-set-card'))bindListDrag(parent,kind,item);
  const control=node('div'),toggle=button('⋯',async()=>{closeMaterialMenus(control);options.hidden=!options.hidden;toggle.setAttribute('aria-expanded',String(!options.hidden));}),options=node('div');control.className='material-actions';toggle.className='material-menu-toggle';toggle.setAttribute('aria-label','Opcje: '+item.name);toggle.setAttribute('aria-expanded','false');options.className='material-menu-options';options.hidden=true;options.append(button('Utwórz kopię',async()=>{options.hidden=true;toggle.setAttribute('aria-expanded','false');copyMaterial(kind,item);}));control.append(toggle,options);control.addEventListener('click',e=>e.stopPropagation());parent.append(control);
 };
 async function saveWordCorrection(word,values){
 const a=account;if(!teacher()||!a?.userId)throw Error('Zaloguj się jako nauczyciel.');
 const set=data.sets.find(s=>s.id===word.folder_id),folder=data.folders.find(f=>f.id===set?.folder_id),groupId=set?.group_id||folder?.group_id;
 if(groupId)await groupMaterialRpc('words_save',{group_id:groupId,set_id:word.folder_id,words:[{id:word.id,...values}]});
 else{const r=await a.client.from('vocabulary_words').update(values).eq('owner_id',a.userId).eq('id',word.id).select('id').single();if(r.error)throw r.error;if(a!==account)throw Error('Konto zostało zmienione.');}
 Object.assign(word,values);if(typeof library!=='undefined'){const stored=library.words.find(w=>w.id===word.id);if(stored)Object.assign(stored,values);}status('Poprawka słówka zapisana.');
 }
 function wordCorrectionForm(area,word,done,allowDelete=false){
 const form=node('form');form.className='teacher-word-correction';const fields={};
 for(const [key,label,max] of [['word','Słówko',500],['reading','Czytanie (japoński)',500],['translation','Tłumaczenie',1000],['example','Przykładowe zdanie',2000]]){const control=field(form,label,input());control.value=word[key]||'';control.maxLength=max;control.required=['word','translation'].includes(key);control.parentElement.hidden=key==='reading'&&word.lang!=='Japanese';fields[key]=control;}
 const saveImage=window.TooWeeTools?.imageEditor(form,word);const note=node('p');note.setAttribute('role','status');const save=node('button','Zapisz poprawkę');save.type='submit';form.append(save,button('Anuluj',()=>done?.()),note);if(allowDelete){let confirmed=false;const remove=button('Usuń słówko',async()=>{if(!confirmed){confirmed=true;remove.textContent='Potwierdź usunięcie';note.textContent='Usunąć „'+word.word+'” z tej listy?';return;}remove.disabled=save.disabled=true;try{const a=account;if(!teacher()||!a?.userId)throw Error('Zaloguj się jako nauczyciel.');const set=data.sets.find(s=>s.id===word.folder_id),folder=data.folders.find(f=>f.id===set?.folder_id),groupId=set?.group_id||folder?.group_id;if(groupId)await groupMaterialRpc('word_delete',{group_id:groupId,set_id:word.folder_id,word_id:word.id});else{const r=await a.client.from('vocabulary_words').delete().eq('owner_id',a.userId).eq('id',word.id).select('id').single();if(r.error)throw r.error;}if(a!==account)throw Error('Konto zostało zmienione.');if(typeof loadLibrary==='function')await loadLibrary();await done?.();status('Słówko usunięte.');}catch(error){note.textContent=error.message;remove.disabled=save.disabled=false;}});remove.classList.add('teacher-word-delete');form.insertBefore(remove,note);}
 form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{await saveImage?.();await saveWordCorrection(word,Object.fromEntries(Object.entries(fields).map(([k,i])=>[k,i.value.trim()])));await done?.();}catch(error){note.textContent=error.message;}finally{save.disabled=false;}};area.append(form);fields.word.focus();
 }
 window.openTeacherWordEditor=(word,onSaved)=>showMaterialForm('Edytuj słówko',(area)=>wordCorrectionForm(area,word,async()=>{materialDialog.close?.();materialDialog.removeAttribute('open');await onSaved?.();},true));
 async function listWords(item){const a=account,rows=[];for(let offset=0;;offset+=500){const r=await a.client.from('vocabulary_words').select('id,lang,word,reading,translation,example,folder_id').eq('owner_id',a.userId).eq('folder_id',item.id).order('id').range(offset,offset+499);if(a!==account)throw Error('Konto zostało zmienione.');if(r.error)throw r.error;rows.push(...r.data);if(r.data.length<500)break;}return rows;}
 function exportList(item){window.TooWeeMaterialExport.choose(item.name,'vocabulary',()=>listWords(item));}
 const listDragType='application/x-toowee-word-list';
 let draggedList=null;
 function canMoveListTo(item,folder){
  return item.lang===folder.lang
   && materialOwner('set',item)===materialOwner('folder',folder)
   && (item.group_id||null)===(folder.group_id||null);
 }
 async function saveListFolder(item,folderId){
  if((item.folder_id||null)===folderId)return;
  await materialChange('set_move',{set_id:item.id,folder_id:folderId});
  status('Przypisanie listy zapisane.');
 }
 function bindListDrag(tile,kind,item){
  if(item.group_id)return;
  if(kind==='set'){
   tile.draggable=true;
   tile.addEventListener('dragstart',event=>{
    if(!event.dataTransfer||event.target.closest('.material-actions')){event.preventDefault();return;}
    draggedList=item;
    event.dataTransfer.effectAllowed='move';
    event.dataTransfer.setData(listDragType,item.id);
    tile.classList.add('material-list-dragging');
   });
   tile.addEventListener('dragend',()=>{
    draggedList=null;
    tile.classList.remove('material-list-dragging');
    for(const target of document.querySelectorAll('.material-folder-drop-active'))target.classList.remove('material-folder-drop-active');
   });
   return;
  }
  const accepts=()=>draggedList&&draggedList.folder_id!==item.id&&canMoveListTo(draggedList,item)&&!busy;
  tile.addEventListener('dragover',event=>{
   if(!accepts()||!event.dataTransfer?.types.includes(listDragType))return;
   event.preventDefault();
   event.stopPropagation();
   event.dataTransfer.dropEffect='move';
   tile.classList.add('material-folder-drop-active');
  });
  tile.addEventListener('dragleave',event=>{
   if(!tile.contains(event.relatedTarget))tile.classList.remove('material-folder-drop-active');
  });
  tile.addEventListener('drop',event=>{
   tile.classList.remove('material-folder-drop-active');
   if(!accepts()||event.dataTransfer?.getData(listDragType)!==draggedList.id)return;
   event.preventDefault();
   event.stopPropagation();
   const itemToMove=draggedList;
   draggedList=null;
   void run(()=>saveListFolder(itemToMove,item.id));
  });
 }
 function moveList(item){
  showMaterialForm('Przenieś do folderu',(area,note)=>{
   const form=node('form'),search=input(),choices=node('div'),save=node('button','Zapisz');
   form.className='material-move-form';
   search.type='search';search.placeholder='Szukaj folderu…';search.setAttribute('aria-label','Szukaj folderu');
   choices.className='material-move-choices';choices.setAttribute('role','group');choices.setAttribute('aria-label','Folder docelowy');
   const folders=data.folders.filter(folder=>canMoveListTo(item,folder));
   const options=[...folders.map(folder=>{
    const names=[folder.name],seen=new Set([folder.id]);
    let parent=folders.find(candidate=>candidate.id===folder.parent_id);
    while(parent&&!seen.has(parent.id)){
     names.unshift(parent.name);seen.add(parent.id);
     parent=folders.find(candidate=>candidate.id===parent.parent_id);
    }
    return {id:folder.id,name:names.join(' / ')};
   }).sort((a,b)=>a.name.localeCompare(b.name,'pl'))];
   if(!materialOwner('set',item)&&!item.group_id)options.unshift({id:null,name:'Bez folderu'});
   let selected=item.folder_id||null;
   const empty=node('p','Brak pasujących folderów.');
   const rows=options.map(folder=>{
    const row=node('label'),radio=input();
    radio.type='radio';radio.name='destinationFolder';radio.checked=folder.id===selected;
    radio.onchange=()=>{selected=folder.id;save.disabled=selected===(item.folder_id||null);};
    row.append(radio,node('span',folder.name));choices.append(row);
    return {row,name:folder.name.toLocaleLowerCase('pl')};
   });
   choices.append(empty);empty.hidden=rows.length>0;
   search.oninput=()=>{
    const query=search.value.trim().toLocaleLowerCase('pl');
    for(const {row,name} of rows)row.hidden=!name.includes(query);
    empty.hidden=rows.some(({row})=>!row.hidden);
   };
   save.type='submit';save.disabled=true;
   form.append(search,choices,save);
   form.onsubmit=event=>{
    event.preventDefault();
    if(save.disabled||busy)return;
    save.disabled=true;
    void run(async()=>{
     try{await saveListFolder(item,selected);}catch(error){note.textContent=error.message;}finally{save.disabled=selected===(item.folder_id||null);}
    });
   };
   area.append(form);
  });
 }
 async function editWordList(item){
 const a=account,v=revision;if(!teacher()||!a?.userId)throw Error('Zaloguj się jako nauczyciel.');
 const words=await listWords(item);if(a!==account||v!==revision)return;
 const original=new Map(words.map(w=>[w.id,{...w}])),groupId=item.group_id||data.folders.find(f=>f.id===item.folder_id)?.group_id,profileId=materialOwner('set',item);let saveColor;
 window.openTeacherVocabularyCreator({setId:item.id,name:item.name,words,language:item.lang||words[0]?.lang||'English',target:window.TooWeeTools?.pair(item.id)?.target||'Polish',folders:data.folders,folderId:item.folder_id,decorate:meta=>{saveColor=window.materialColorPicker?.(meta,'set',item.id);appendMaterialOwner(meta,'set',item);},
 saveWords:async(id,language,entries,config)=>{
  if(a!==account||v!==revision||id!==item.id)throw Error('Konto lub lista zostały zmienione.');
  const fields=['word','reading','translation','example'],changes=entries.filter(w=>original.has(w.id)&&fields.some(k=>String(w[k]||'')!==String(original.get(w.id)[k]||''))),added=entries.filter(w=>!original.has(w.id));
  if(changes.length){const changed=changes.map(w=>({id:w.id,...Object.fromEntries(fields.map(k=>[k,w[k]||'']))}));if(groupId)await groupMaterialRpc('words_save',{group_id:groupId,set_id:id,words:changed});else{const result=await rpc('words_update',{set_id:id,words:changed});if(result.saved!==changed.length)throw Error('Baza nie potwierdziła wszystkich poprawek.');}}
  if(added.length){const found=[];for(let offset=0;offset<added.length;offset+=100){const check=await a.client.from('vocabulary_words').select('id,folder_id').eq('owner_id',a.userId).in('id',added.slice(offset,offset+100).map(w=>w.id));if(check.error)throw check.error;found.push(...check.data||[]);}if(found.some(w=>w.folder_id!==id))throw Error('Wykryto wpis przypisany do innej listy. Zapis zatrzymano.');const known=new Set(found.map(w=>w.id)),missing=added.filter(w=>!known.has(w.id));if(missing.length){const result=await a.client.from('vocabulary_words').insert(missing.map(w=>({id:w.id,...Object.fromEntries(fields.map(k=>[k,w[k]||''])),owner_id:a.userId,folder_id:id,lang:language}))).select('id');if(result.error)throw result.error;const confirmed=new Set((result.data||[]).map(w=>w.id));if(missing.some(w=>!confirmed.has(w.id)))throw Error('Baza nie potwierdziła nowych słówek. Nie zamykaj edytora.');}}
  if(a!==account||v!==revision)throw Error('Konto zostało zmienione.');
  const result=await rpc('material_edit',{kind:'set',id,name:config.name});if(!result.sets?.some(s=>s.id===id&&s.name===config.name))throw Error('Baza nie potwierdziła nazwy listy.');saveColor?.();
 },done:async id=>{if(a!==account||v!==revision)return;if(typeof loadLibrary==='function')await loadLibrary();await refresh();if(groupId){const g=data.groups.find(g=>g.id===groupId);if(g)await window.openTeacherGroup?.(g,{tab:'vocabulary',set:id});}else if(profileId){await window.openTeacherStudentProfile?.(profileId);await window.selectTeacherStudentSet?.(id);}else{const set=data.sets.find(s=>s.id===id);if(set)await openSet(set);}status('Lista słówek i zmiany zapisane.');}});
 }
 const languageCodes={English:'EN',Japanese:'JP',Spanish:'ES'};
 function languageBadges(languages){
  const badges=node('span');badges.className='tw-language-badges';
  for(const language of new Set(languages)){
   if(!Object.hasOwn(languageCodes,language))continue;
   const badge=node('span',languageCodes[language]);badge.className='tw-language-badge';
   badge.title=languageNames[language];badge.setAttribute('role','img');badge.setAttribute('aria-label',languageNames[language]);
   const globe=node('i');globe.className='tw-language-globe';globe.setAttribute('aria-hidden','true');badge.prepend(globe);badges.append(badge);
  }
  return badges;
 }
 function labelMaterialLanguage(parent,language){
  if(parent.querySelector(':scope > .tw-language-badges'))return;
  const badges=languageBadges([language]);
  if(badges.childElementCount)parent.append(badges);
 }
 function materialMenuControls(name){const control=node('div');control.className='material-actions';const toggle=node('button','⋯');toggle.type='button';toggle.className='material-menu-toggle';toggle.setAttribute('aria-label','Opcje: '+name);toggle.setAttribute('aria-expanded','false');const options=node('div');options.className='material-menu-options';options.hidden=true;control.append(toggle,options);control.onclick=e=>{e.stopPropagation();};toggle.onclick=e=>{e.preventDefault();e.stopPropagation();closeMaterialMenus(control);options.hidden=!options.hidden;toggle.setAttribute('aria-expanded',String(!options.hidden));};return {control,toggle,options};}
 function materialMenu(parent,kind,item){const stored=(kind==='folder'?data.folders:data.sets).find(m=>m.id===item.id);item={...stored,...item,lang:item.lang||stored?.lang};labelMaterialLanguage(parent,item.lang);window.applyMaterialTileColor?.(parent.tagName==='SUMMARY'?parent.parentElement:parent,kind,item.id);if(parent.querySelector(':scope > .material-actions'))return;const {control,toggle,options}=materialMenuControls(item.name);const params={kind,id:item.id};
 if(kind==='folder')options.append(button('Wygeneruj grę',()=>{closeMaterialMenus();return window.openTeacherFolderGameCatalog(item.id,item.lang,materialOwner(kind,item));}));
 options.append(button('Ucz się',async()=>{options.hidden=true;toggle.setAttribute('aria-expanded','false');await window.openMaterialStudy(kind,item.id);}),button('Edytuj',async()=>{options.hidden=true;if(kind==='set'){await editWordList(item);return;}showMaterialForm('Edytuj '+(kind==='folder'?'folder':'zestaw'),(area,note)=>{const form=node('form'),name=field(form,'Nazwa',input());name.value=item.name;name.required=true;name.maxLength=200;const saveColor=window.materialColorPicker?.(form,kind,item.id);appendMaterialOwner(form,kind,item);const folderPicker=kind==='set'&&!materialOwner(kind,item)&&!item.group_id?window.createMaterialFolderPicker(form,data.folders.filter(f=>!f.profile_id&&!f.group_id),item.folder_id,()=>{},()=>item.lang):null;if(kind==='set')form.append(button('Edytuj listę słówek',()=>editWordList(item)));form.append(node('button','Zapisz'));form.onsubmit=e=>{e.preventDefault();void run(async()=>{try{if(folderPicker&&folderPicker.value!==(item.folder_id||''))await rpc('set_move',{set_id:item.id,folder_id:folderPicker.value||null});await materialChange('material_edit',{...params,name:name.value});saveColor?.();status('Nazwa i wygląd kafelka zapisane.');}catch(err){note.textContent=err.message;}});};area.append(form);});}),button('Przypisz do ucznia',async()=>{options.hidden=true;showMaterialForm('Przypisz do ucznia',(area,note)=>{area.append(node('p','Uczeń otrzyma dostęp do materiału. Zmiany w oryginale będą widoczne u ucznia.'));const form=node('form'),list=node('div');list.className='material-recipient-list';const sourceProfile=materialOwner(kind,item);for(const p of allProfiles().filter(p=>!p.blocked||p.id===sourceProfile)){const label=node('label'),check=input();check.type='checkbox';check.value=p.id;check.checked=p.id===sourceProfile;check.disabled=p.id===sourceProfile;check.setAttribute('aria-label',p.first_name+' '+p.last_name);label.append(check,document.createTextNode((p.first_name+' '+p.last_name).trim()+(p.id===sourceProfile?' — przypisano':'')));list.append(label);}if(!list.children.length)list.append(node('p','Brak aktywnych uczniów.'));form.append(list,node('button','Przypisz zaznaczonym uczniom'));form.onsubmit=e=>{e.preventDefault();void run(async()=>{try{const ids=[...list.querySelectorAll('input:checked:not(:disabled)')].map(c=>c.value);if(!ids.length)throw Error('Zaznacz co najmniej jednego ucznia.');await sharedMaterials('share_many',{...params,profile_ids:ids});closeSharedMaterialForm();el('portalRefresh').click();status('Materiały przypisane zaznaczonym uczniom.');}catch(err){note.textContent=err.message;}});};area.append(form);});}),button('Usuń',async()=>{options.hidden=true;showMaterialForm('Usuń '+(kind==='folder'?'folder':'zestaw'),(area,note)=>{const source=(kind==='folder'?data.folders:data.sets).find(m=>m.id===item.id)||item;const pupil=allProfiles().find(p=>p.id===source.profile_id);area.append(node('p','Wybierz, skąd usunąć „'+item.name+'”.'));const choices=node('div');choices.className='material-delete-choices';for(const [value,label] of [['student','Usuń tylko u tego ucznia'+(pupil?' — '+pupil.first_name+' '+pupil.last_name:'')],['permanent','Usuń trwale z glosariusza']]){const l=node('label'),radio=input();radio.type='radio';radio.name='materialDeleteScope';radio.value=value;radio.disabled=value==='student'&&!pupil;l.append(radio,document.createTextNode(label));choices.append(l);}area.append(choices,node('p',pupil?'Usunięcie tylko u ucznia zachowa folder, zestawy i słówka w Twoim glosariuszu.':'Ten materiał nie jest w profilu ucznia. Aby usunąć tylko jego kopię, otwórz profil tego ucznia.'));area.append(button('Dalej',async()=>{const value=choices.querySelector('input:checked')?.value;if(!value){note.textContent='Wybierz sposób usunięcia.';return;}note.textContent='';area.replaceChildren(node('p',value==='student'?'Czy na pewno chcesz usunąć u ucznia „'+item.name+'”? Materiał pozostanie w glosariuszu.':'Czy na pewno chcesz trwale usunąć „'+item.name+'”? '+(kind==='folder'?'Usuniemy folder, jego zestawy i słówka.':'Usuniemy zestaw i jego słówka.')+' Niezależne kopie w innych profilach pozostaną.'));area.append(button(value==='student'?'Tak, usuń u ucznia':'Tak, usuń trwale',async()=>{try{await materialChange('material_delete',{...params,delete_scope:value,profile_id:source.profile_id||null,confirm_id:item.id,confirmation:'DELETE'});status(value==='student'?'Usunięto z profilu ucznia. Materiał pozostał w glosariuszu.':'Trwale usunięto materiał.');}catch(err){note.textContent=err.message;}}));}));});}));options.insertBefore(button('Przypisz do grupy',async()=>{options.hidden=true;assignMaterialToGroup(kind,item);}),options.lastElementChild);if(kind==='set'&&materialOwner(kind,item))options.insertBefore(button('Wygeneruj grę',async()=>{options.hidden=true;toggle.setAttribute('aria-expanded','false');if(!window.openTeacherListGameCatalog)throw Error('Nie wczytano katalogu gier. Odśwież stronę.');await window.openTeacherListGameCatalog(materialOwner(kind,item),item.id,item.lang);}),options.firstChild);if(kind==='set')options.insertBefore(button('Edytuj listę słówek',()=>{options.hidden=true;return editWordList(item);}),options.lastElementChild);if(kind==='folder')options.insertBefore(button('Dodaj listę słówek',async()=>{options.hidden=true;addSetToFolder(item);}),options.lastElementChild);if(kind==='folder')options.insertBefore(button('Utwórz kopię',async()=>{options.hidden=true;copyMaterial(kind,item);}),options.lastElementChild);if(kind==='set'){options.insertBefore(button(item.folder_id?'Przenieś do folderu':'Dodaj do folderu',()=>{options.hidden=true;moveList(item);}),options.lastElementChild);options.insertBefore(button('Eksportuj listę',()=>{options.hidden=true;exportList(item);}),options.lastElementChild);}parent.append(control);
 }
 function setCard(set,fn,label,sharedProfile,folders){const card=node('div');card.className='material-set-card';card.dataset.sortName=set.name;card.dataset.playKey='list:'+set.id;if(set.updated_at)card.dataset.modified=set.updated_at;const open=button(label||set.name+' · '+set.words+' słówek',fn||(()=>openSet(set)));open.className='material-set-open';card.append(open);if(set.shared&&sharedProfile)sharedMenu(card,'set',set,sharedProfile,folders);else materialMenu(card,'set',set);card.style.cursor='pointer';card.addEventListener('click',e=>{if(e.target.closest('button,a,input,select,textarea,label,.material-actions'))return;open.click();});return card;}
 window.attachTeacherMaterialMenu=(parent,kind,item)=>{if(teacher())materialMenu(parent,kind,item);};
 async function openSet(set){show('vocabulary');libraryView='base';lang.value=set.lang;renderVocabulary();if(typeof tab==='function')tab('words');el('filterFolder').value=set.id;if(typeof renderWords==='function')renderWords();openedSet=set.id;const heading=node('div');heading.className='tw-material-heading';heading.append(node('h3','Lista słówek: '+set.name));materialMenu(heading,'set',set);vocab.replaceChildren(heading);if(!scope&&catalogLanguage)vocab.prepend(button('← Foldery i listy słówek',async()=>{await renderAllWords();}));}
 function createFolderForm(profileId,language){
  showMaterialForm('Dodaj folder',(area,note)=>{
   const form=node('form'),name=field(form,'Nazwa folderu',input()),save=node('button','Dodaj folder');
   form.className='material-create-form';
   name.required=true;name.maxLength=200;name.placeholder='np. Z zajęć';
   form.append(save);
   form.onsubmit=event=>{
    event.preventDefault();
    if(busy)return;
    save.disabled=true;
    void run(async()=>{
     try{
      const title=name.value.trim();
      if(!title)throw Error('Wpisz nazwę folderu.');
      const before=new Set(data.folders.map(f=>f.id));
      const saved=await rpc('folder_create',{name:title,lang:language,profile_id:profileId,parent_id:null});
      if(!saved.folders?.some(f=>!before.has(f.id)&&f.name===title&&f.lang===language&&(f.profile_id||null)===(profileId||null)))throw Error('Baza nie potwierdziła zapisu folderu.');
      materialDialog.close?.();materialDialog.removeAttribute('open');
      if(current==='resources')await window.openExerciseSets?.();
      else if(profileId)await renderStudentFolders(profileScope);
      else if(!scope&&catalogLanguage)await renderAllWords();
      else renderVocabulary();
      status('Zapisano folder.');
     }catch(error){note.textContent=error.message;}finally{save.disabled=false;}
    });
   };
   area.append(form);
  });
 }
 window.manageTeacherMaterial=(parent,kind,item)=>materialMenu(parent,kind,item);
 window.createTeacherMaterialFolder=()=>createFolderForm(null,window.tooweeTeacherLanguage||lang.value||'English');
 window.createMaterialFolderPicker=(parent,folders,value='',onchange=()=>{},language=()=>null)=>{
 const box=node('fieldset'),legend=node('legend','Przypisz do folderu'),search=input(),list=node('select');search.type='search';search.placeholder='Szukaj folderu…';search.setAttribute('aria-label','Szukaj folderu');list.setAttribute('aria-label','Przypisz do folderu');let selected=value||'';
 const path=f=>{const parts=[f.name],seen=new Set([f.id]);let p=folders.find(x=>x.id===f.parent_id);while(p&&!seen.has(p.id)){seen.add(p.id);parts.unshift(p.name);p=folders.find(x=>x.id===p.parent_id);}return parts.join(' / ');};
 function draw(){const lang=language();list.replaceChildren(new Option('Bez folderu',''));for(const f of folders.filter(f=>(!lang||f.lang===lang)&&(!search.value||path(f).toLocaleLowerCase('pl').includes(search.value.toLocaleLowerCase('pl'))||f.id===selected)).sort((a,b)=>path(a).localeCompare(path(b),'pl'))){list.add(new Option((f.parent_id?'↳ ':'')+path(f),f.id));}if(![...list.options].some(o=>o.value===selected)){selected='';onchange('');}list.value=selected;}
 search.oninput=draw;list.onchange=()=>{selected=list.value;onchange(selected);};box.append(legend,search,list);parent.append(box);draw();return {get value(){return selected;},refresh:draw};
 };
 function createSetForm(parent,folders,profileId,initialFolder=null){const a=account,v=revision;window.openTeacherVocabularyCreator({folders,folderId:initialFolder?.id,language:initialFolder?.lang||(profileId&&profileScope?.lang)||scope||catalogLanguage||folders[0]?.lang||'English',create:async config=>{if(a!==account||v!==revision)throw Error('Konto zostało zmienione.');let result;let folder=folders.find(f=>f.id===config.folder_id);if(profileId){if(folder&&folder.profile_id!==profileId)throw Error('Wybierz folder tego ucznia.');if(!folder){const current=await rpc('profile',{profile_id:profileId});folder=current.folders.find(f=>f.profile_id===profileId&&f.lang===config.lang&&!f.group_id);if(!folder){const created=await rpc('folder_create',{profile_id:profileId,lang:config.lang,name:'Listy słówek'});folder=created.folders.find(f=>f.profile_id===profileId&&f.lang===config.lang&&!f.group_id&&f.name==='Listy słówek');}if(!folder)throw Error('Nie udało się przypisać listy do ucznia. Spróbuj ponownie.');}config={...config,folder_id:folder.id};} if(config.target==='Polish')result=folder?.group_id?await groupMaterialRpc('set_create',{folder_id:config.folder_id,group_id:folder.group_id,name:config.name}):await rpc('set_create',{folder_id:config.folder_id,lang:config.lang,name:config.name});else{if(folder?.group_id)throw Error('Listę z innym językiem tłumaczenia utwórz w glosariuszu, a następnie przypisz grupie.');if(!window.TooWeeTools)throw Error('Nie wczytano obsługi języków. Odśwież stronę.');result=await window.TooWeeTools.rpc('set_create',{folder_id:config.folder_id,name:config.name,source:config.lang,target:config.target});data=result;await window.TooWeeTools.loadMetadata();}const saved=result.sets?.find(s=>s.id===result.created_set_id);if(!result.created_set_id||!saved||saved.name!==config.name.trim())throw Error('Nie potwierdzono zapisu listy pod wpisaną nazwą. Słówka nie zostały dodane.');return result.created_set_id;},saveWords:async(id,language,words)=>{if(a!==account||v!==revision)throw Error('Konto zostało zmienione.');const result=await a.client.from('vocabulary_words').insert(words.map(w=>({id:w.id,word:w.word,translation:w.translation,reading:w.reading||'',example:w.example||'',owner_id:a.userId,folder_id:id,lang:language}))).select('id');if(result.error)throw Error(result.error.message);if(a!==account||v!==revision)throw Error('Konto zostało zmienione.');const savedIds=new Set((result.data||[]).map(w=>w.id));if(words.some(w=>!savedIds.has(w.id)))throw Error('Baza nie potwierdziła zapisu wszystkich słówek. Nie zamykaj tego okna; odśwież bibliotekę przed ponownym zapisem.');},done:async id=>{if(a!==account||v!==revision)return;if(typeof loadLibrary==='function')await loadLibrary();await refresh();if(initialFolder?.group_id){const g=data.groups.find(g=>g.id===initialFolder.group_id);show('groups');await window.openTeacherGroup(g,{tab:'vocabulary',mode:'word',set:id});}else if(profileId){await window.openTeacherStudentProfile(profileId);await window.selectTeacherStudentSet(id);}else{const set=data.sets.find(s=>s.id===id);if(set)await openSet(set);}status('Lista słówek zapisana.');}});}

 function reuseSetForm(parent,folders,profileId,language){const available=data.sets.filter(s=>s.lang===language&&(profileId||!s.profile_id));if(!folders.length||!available.length)return;const form=node('form'),source=node('select'),target=node('select');source.setAttribute('aria-label','Istniejąca lista słówek');target.setAttribute('aria-label','Folder lub klasa docelowa');for(const s of available)source.add(new Option(s.name,s.id));for(const f of folders)target.add(new Option(f.name,f.id));form.append(source,target,node('button',profileId?'Skopiuj zestaw do ucznia':'Przypisz istniejący zestaw do klasy'));form.onsubmit=e=>{e.preventDefault();void run(async()=>{const r=await rpc(profileId?'set_copy':'set_move',{set_id:source.value,folder_id:target.value});if(profileId)await window.selectTeacherStudentSet(r.created_set_id);else renderVocabulary();status(profileId?'Kopia zestawu zapisana w profilu ucznia.':'Zestaw przypisany do klasy.');});};parent.append(form);}
 function languageFlag(language){return window.createTooWeeLanguageFlag(language);}
 function decorateLanguageCard(b,l){b.classList.add('teacher-language-card');b.replaceChildren();const flag=node('span');flag.className='teacher-language-card-flag';flag.setAttribute('aria-hidden','true');flag.replaceChildren(languageFlag(l));const copy=node('span');copy.className='teacher-language-card-copy';const native=node('small',({Japanese:'日本語',English:'English',Spanish:'Español'}[l]||l));native.lang=({Japanese:'ja',English:'en',Spanish:'es'}[l]||'');native.className='teacher-language-native';copy.append(node('strong',languageNames[l]||l),native);b.append(flag,copy);return b;}
 window.decorateTeacherLanguageCard=decorateLanguageCard;
 function renderVocabulary(){vocabCreationBar.replaceChildren();openedSet=null;vocab.dataset.materialLanguage=scope||lang.value;vocabActions.hidden=false;lang.hidden=Boolean(scope);if(scope)lang.value=scope;document.body.dataset.teacherLibrary=current==='vocabulary'&&libraryView==='base'?'open':'closed';for(const v of ['classes','sets','base'])el('teacherVocabulary-'+v).classList.toggle('alt',libraryView!==v);vocab.style.minHeight='';vocab.replaceChildren();if(libraryView==='base'){if(typeof chooseLanguage==='function')chooseLanguage(lang.value);if(typeof tab==='function')tab('words');vocab.append(node('p','Cała baza słów w wybranym języku. Możesz dodawać słówka i importować listy poniżej.'));return;}const folders=data.folders.filter(f=>f.lang===lang.value);const sets=data.sets.filter(s=>s.lang===lang.value);const actions=node('div');actions.append(button('Dodaj folder',async()=>{createFolderForm(null,lang.value);}),button('Dodaj listę słówek',async()=>{createSetForm(null,folders,null);}));actions.classList.add('vocabulary-create-actions');window.decorateMaterialCreationActions?.(actions);vocabCreationBar.replaceChildren(actions);if(libraryView==='classes'){for(const f of folders){const card=node('details');card.className='material-folder-card teacher-vocab-folder';const contents=sets.filter(s=>s.folder_id===f.id);const summary=node('summary');summary.className='material-folder-title';summary.append(node('span',f.name));const count=node('small',contents.length+' '+(contents.length===1?'lista':contents.length>1&&contents.length<5?'listy':'list'));count.className='teacher-folder-count';summary.append(count);card.append(summary);materialMenu(summary,'folder',f);const mini=node('div');mini.className='teacher-folder-mini-list';for(const set of contents)mini.append(setCard(set));if(!contents.length)mini.append(node('p','Ten folder nie ma jeszcze list słówek.'));card.append(mini);vocab.append(card);}}else{for(const set of sets)vocab.append(setCard(set));if(!sets.length)vocab.append(node('p','Brak list słówek w tym języku.'));}}
 async function refresh(){await rpc('load');filterStudents();renderGroups();const selector=el('teacherStatisticsStudent'),selected=selector.value;selector.replaceChildren(new Option('Wybierz ucznia',''));for(const p of profiles())selector.add(new Option(p.first_name+' '+p.last_name,p.id));selector.value=selected;const o=data.overview||{};const counts=[['Uczniowie',profiles().length],['Grupy',data.groups.filter(g=>!scope||g.lang===scope).length],['Listy słówek',data.sets.filter(s=>!scope||s.lang===scope).length]];if(!scope)counts.push(['Słówka',o.words??'—'],['Zakończone gry',o.games??'—']);overview.replaceChildren();for(const [label,value] of counts){const card=node('div');card.className='teacher-statistics-count';card.append(node('strong',String(value)),node('span',label));overview.append(card);}studentStatsOpen.disabled=!selector.value;if(current==='vocabulary'){if(scope)renderVocabulary();else await renderAllWords();}}
 function highlightNavigation(id){for(const b of sidebar.querySelectorAll('.active,[aria-current="page"],button[aria-pressed="true"]')){b.classList.remove('active');b.removeAttribute('aria-current');if(b.hasAttribute('aria-pressed'))b.setAttribute('aria-pressed','false');}const selected=typeof id==='string'?el(id):id;if(selected){selected.classList.add('active');selected.setAttribute('aria-current','page');selected.setAttribute('aria-pressed','true');}}
 function show(key,{openResources=true,showLibrary=false}={}){if(!teacher())return;const enteringResources=current!=='resources'||!el('teacherWelcome').hidden||panels.resources.hidden;highlightNavigation(scope?'teacherNav-'+key:'teacherEntry-all-'+key);el('connectionsPanel').hidden=false;root.hidden=false;window.closeGroupVocabularyView?.();window.recordTeacherNavigation?.();if(el('teacherSettings'))el('teacherSettings').hidden=true;delete document.body.dataset.teacherSettings;entry.hidden=false;back.hidden=false;el('teacherWelcome').hidden=true;nav.hidden=!scope;current=key;el('connectionsTitle').textContent='Panel nauczyciela · '+(scope?languageNames[scope]+' · ':'')+({students:'Moi uczniowie',groups:'Grupy',games:'Gry',homework:'Homework',statistics:'Statystyki',vocabulary:'Słówka',resources:'Zestawy'}[key]||'');for(const k of Object.keys(panels)){panels[k].hidden=k!==key;el('teacherNav-'+k).classList.toggle('alt',k!==key);el('teacherNav-'+k).setAttribute('aria-pressed',String(k===key));}document.body.dataset.teacherSection=key;document.body.dataset.teacherLibrary=key==='vocabulary'&&libraryView==='base'?'open':'closed';if(key==='homework')window.dispatchEvent(new Event('toowee-homework-open'));if(key==='games')window.openTeacherGameCatalog?.(scope);if(key==='resources'&&openResources)void window.openExerciseSets?.({showLibrary:showLibrary||enteringResources});if(key!=='vocabulary'&&typeof window.pauseStudySession==='function')window.pauseStudySession();}

 function renderLanguagePage(){const area=el('teacherWelcome');if(!area)return;area.replaceChildren(node('h3','Języki'));const list=node('div');list.className='language-options';for(const code of window.tooweeTeacherPreferences?.languages||Object.keys(languageNames)){if(!languageNames[code])continue;const card=button(languageNames[code],()=>enter(code));card.classList.add('language-choice');card.prepend(languageFlag(code));list.append(card);}area.append(node('p','Wybierz język ze swojego profilu.'),list);if(!list.children.length)area.append(node('p','Dodaj języki w ustawieniach profilu.'));}
 function showHome(){highlightNavigation('teacherLanguagesToggle');if(teacher()){el('connectionsPanel').hidden=false;root.hidden=false;}renderLanguagePage();window.recordTeacherNavigation?.();if(el('teacherSettings'))el('teacherSettings').hidden=true;delete document.body.dataset.teacherSettings;el('teacherWelcome').hidden=false;entry.hidden=false;back.hidden=true;nav.hidden=true;for(const p of Object.values(panels))p.hidden=true;document.body.dataset.teacherLibrary='closed';el('connectionsTitle').textContent='Panel nauczyciela';}
 function filterStudents(){
  renderSidebarStudents();renderSidebarSections();renderGlobalSidebar();
  const byId=new Map(allProfiles().map(profile=>[String(profile.id),profile]));
  const filter=el('teacherPupilLanguage');
  if(filter)filter.hidden=Boolean(scope);
  const language=scope||filter?.value;
  const query=(el('teacherPupilSearch')?.value||'').trim().toLocaleLowerCase('pl');
  let visible=0;
  for(const row of el('teacherStudentList').children){
   const profile=byId.get(row.dataset.profileId);
   const languages=profile?(profile.languages||window.teacherProfileLanguages(profile.id)):[];
   const state=row.querySelector('.pupil-card-state');
   if(state){
    const old=row.querySelector(':scope > .tw-language-badges'),badges=languageBadges(languages);
    if(old)old.remove();
    if(badges.childElementCount)state.after(badges);
   }
   const name=row.querySelector('strong')?.textContent||row.textContent;
   row.hidden=Boolean(language&&!languages.includes(language)||query&&!name.toLocaleLowerCase('pl').includes(query));
   if(!row.hidden)visible++;
  }
  const count=visible===1?'1 uczeń':visible+' uczniów';
  el('teacherStudentCount').textContent=(scope?languageNames[scope]+' · ':'')+count;
  const empty=el('teacherPupilSearchEmpty');
  if(empty)empty.hidden=!(language||query)||visible>0;
 }
 async function enter(value){if(languageNames[value])setLanguagesOpen(true);if(value==='all-vocabulary')catalogLanguage=null;for(const l of Object.keys(languageNames))el('teacherEntry-'+l).setAttribute('aria-expanded',String(l===value));if(languageNames[value])el('teacherEntry-'+value).after(nav);el('gameStatisticsPanel').hidden=true;el('gameStatisticsHistory').replaceChildren();el('gameStatisticsDetail').replaceChildren();for(const b of [...Object.keys(languageNames),'all-students','all-groups','all-games','all-homework','all-vocabulary','all-resources'].map(value=>el('teacherEntry-'+value))){b.classList.toggle('active',b.id==='teacherEntry-'+value);b.setAttribute('aria-pressed',String(b.id==='teacherEntry-'+value));}scope=languageNames[value]?value:null;window.tooweeTeacherLanguage=scope;el('profileLanguage').value=scope||'English';el('profileLanguage').disabled=Boolean(scope);if(scope&&typeof chooseLanguage==='function')chooseLanguage(scope);el('teacherListStudents').click();show(scope?'students':value==='all-groups'?'groups':value==='all-vocabulary'?'vocabulary':value==='all-homework'?'homework':value==='all-games'?'games':value==='all-resources'?'resources':'students',{showLibrary:true});highlightNavigation('teacherEntry-'+value);await refresh();}
 async function renderAllWords(glossary=false){vocabCreationBar.replaceChildren();catalogGlossary=glossary;openedSet=null;vocab.dataset.materialLanguage=catalogLanguage||'all';document.body.dataset.teacherLibrary='closed';lang.hidden=true;vocabActions.hidden=true;vocab.style.minHeight='';vocab.replaceChildren();const languages=window.tooweeTeacherPreferences?.languages||Object.keys(languageNames);if(!catalogLanguage){vocab.append(node('h4','Wszystkie słówka — wybierz język'));const choices=node('div');choices.className='teacher-language-cards';for(const l of languages){const b=button(languageNames[l],async()=>{catalogLanguage=l;await renderAllWords();});b.dataset.catalogLanguage=l;decorateLanguageCard(b,l);choices.append(b);}vocab.append(choices);return;}const selectedLanguage=catalogLanguage;vocab.append(button('← Wybierz język',async()=>{catalogLanguage=null;await renderAllWords();}),node('h4','Wszystkie słówka · '+languageNames[catalogLanguage]));if(!glossary){vocab.append(button('Cały glosariusz',async()=>{await renderAllWords(true);}));const folders=data.folders.filter(f=>f.lang===catalogLanguage),sets=data.sets.filter(s=>s.lang===catalogLanguage);const actions=node('div');actions.append(button('Dodaj folder',async()=>{createFolderForm(null,catalogLanguage);}),button('Dodaj listę słówek',async()=>{createSetForm(null,folders,null);}));actions.classList.add('vocabulary-create-actions');window.decorateMaterialCreationActions?.(actions);vocabCreationBar.replaceChildren(actions);vocab.append(node('h4','Foldery'));for(const f of folders){const box=node('details');box.dataset.sortName=f.name;if(f.updated_at)box.dataset.modified=f.updated_at;box.dataset.navigationFolder=f.id;box.append(node('summary',f.name+(f.profile_id?' · '+(allProfiles().find(p=>p.id===f.profile_id)?.first_name||'Uczeń'):'')));materialMenu(box.querySelector('summary'),'folder',f);for(const s of sets.filter(s=>s.folder_id===f.id))box.append(setCard(s));if(!sets.some(s=>s.folder_id===f.id))box.append(node('p','Brak list słówek.'));vocab.append(box);}if(!folders.length)vocab.append(node('p','Brak folderów w tym języku.'));vocab.append(node('h4','Listy słówek'));for(const s of sets)vocab.append(setCard(s));if(!sets.length)vocab.append(node('p','Brak list słówek w tym języku.'));return;}vocab.append(node('p','Wczytywanie glosariusza…'));const a=account,v=revision;let words=[];for(let offset=0;;offset+=500){const r=await a.client.from('vocabulary_words').select('id,lang,word,reading,translation,folder_id').eq('owner_id',a.userId).order('id').range(offset,offset+499);if(v!==revision||scope||current!=='vocabulary'||catalogLanguage!==selectedLanguage)return;if(r.error)throw r.error;words.push(...r.data);if(r.data.length<500)break;}words=words.filter(w=>w.lang===selectedLanguage);vocab.replaceChildren(button('← Foldery i listy słówek',async()=>{await renderAllWords();}),node('h4','Cały glosariusz · '+languageNames[selectedLanguage]+' · '+words.length+' słówek'));const search=input();search.placeholder='Szukaj słówka lub tłumaczenia';search.setAttribute('aria-label','Szukaj w całym słownictwie');const list=node('div');list.className='material-word-items';function draw(){list.replaceChildren();for(const w of words.filter(w=>(w.word+' '+w.reading+' '+w.translation).toLowerCase().includes(search.value.toLowerCase()))){const row=node('p',w.word+(w.reading?' ('+w.reading+')':'')+' — '+w.translation+' · '+(languageNames[w.lang]||w.lang));row.className='material-word-card';list.append(row);}}search.oninput=draw;vocab.append(search,list);draw();}
 async function renderStudentFolders(scope){if(!scope)return;profileScope=scope;const v=++profileRevision;const r=await rpc('profile',{profile_id:scope.id});filterStudents();if(v!==profileRevision||profileScope!==scope)return;const area=el('studentMaterialFolders');area.style.minHeight='';area.replaceChildren();const allButton=button('Wszystkie słówka · '+(scope.total??0)+' słówek',async()=>{await window.selectTeacherStudentSet('all');});allButton.classList.add('material-all-words');allButton.setAttribute('aria-pressed',String(scope.set_id==='all'));area.append(allButton);const ownFolders=r.folders.filter(f=>f.profile_id===scope.id&&f.lang===scope.lang);const folders=[...ownFolders,...(scope.shared?.folders||[]).filter(f=>!ownFolders.some(own=>own.id===f.id))];const actions=node('div');actions.className='actions vocabulary-create-actions';actions.append(button('Dodaj folder',async()=>{createFolderForm(scope.id,scope.lang);}),button('Dodaj listę słówek',async()=>{createSetForm(null,folders,scope.id);}));window.decorateMaterialCreationActions?.(actions);const addExisting=button('',()=>shareFromLibrary(scope,folders));addExisting.classList.add('shared-library-entry');addExisting.setAttribute('aria-label','Dodaj materiały z biblioteki');addExisting.title='Dodaj materiały z biblioteki';const libraryIcon=node('img');libraryIcon.src='assets/exercise-set-cards.webp';libraryIcon.alt='';const libraryArrow=node('i','↓');libraryArrow.className='shared-library-arrow';libraryArrow.setAttribute('aria-hidden','true');addExisting.append(libraryIcon,libraryArrow);actions.append(addExisting);area.append(actions,node('h4','Foldery'));const ownSets=r.sets.filter(s=>s.profile_id===scope.id&&s.lang===scope.lang);const displaySets=[...ownSets,...(scope.shared?.sets||[]).filter(s=>!ownSets.some(own=>own.id===s.id))];const visibleFolders=folders.filter(f=>!(['Ogólne','Słówka bez zestawu','Słówka luzem'].includes(f.name)&&!displaySets.some(s=>s.folder_id===f.id&&s.id!==scope.default_set_id)));if(!visibleFolders.length)area.append(node('p','Nie masz jeszcze folderów. Dodaj folder, aby uporządkować listy słówek.'));for(const f of visibleFolders){const box=node('details');box.open=false;box.dataset.navigationFolder=f.id;box.append(node('summary',f.name==='Ogólne'?'Słówka luzem':f.name));if(f.shared)sharedMenu(box.querySelector('summary'),'folder',f,scope);else materialMenu(box.querySelector('summary'),'folder',f);for(const set of displaySets.filter(s=>s.folder_id===f.id)){const b=setCard(set,async()=>{await window.selectTeacherStudentSet(set.id);},undefined,scope,folders);b.querySelector('.material-set-open').setAttribute('aria-pressed',String(scope.set_id===set.id));box.append(b);}area.append(box);}area.append(node('h4','Listy słówek'));for(const set of displaySets.filter(s=>!s.shared||!s.folder_id))area.append(setCard(set,async()=>{await window.selectTeacherStudentSet(set.id);},undefined,scope,folders));const selected=displaySets.find(s=>s.id===scope.set_id);el('profileListGames')?.remove();if(selected&&scope.set_id!=='all'){const play=button('Wygeneruj grę',async()=>{if(!window.openTeacherListGameCatalog)throw Error('Nie wczytano katalogu gier. Odśwież stronę.');await window.openTeacherListGameCatalog(scope.id,selected.id,scope.lang);});play.id='profileListGames';play.classList.add('alt');play.setAttribute('aria-label','Graj z listy: '+selected.name);el('profileWordEditor').prepend(play);}const editorTitle=el('profileWordEditor').querySelector('h4');if(editorTitle)editorTitle.textContent=scope.set_id==='all'?'Wszystkie słówka':'Lista słówek: '+(selected?.name||'Wybierz listę');if(editorTitle&&selected&&scope.set_id!=='all'){editorTitle.classList.add('tw-material-heading');if(selected.shared)sharedMenu(editorTitle,'set',selected,scope,folders);else materialMenu(editorTitle,'set',selected);}const hint=node('p',scope.set_id==='all'?'Wszystkie słówka — słówka ze wszystkich folderów i zestawów ucznia w wybranym języku. Nowe słówka i import zapisują się w „Słówka luzem” i są od razu widoczne tutaj.':'Otwarta lista słówek: '+(selected?.name||'Materiały ucznia')+'. Słówka i import poniżej zapisują się do tego zestawu.');hint.hidden=true;area.append(hint);}
 window.getStudentGameMaterials=async(profileId,language,setId)=>{const currentAccount=account,v=revision;if(!currentAccount?.userId||!teacher())throw Error('Wybierz widok nauczyciela.');const r=await rpc('profile',{profile_id:profileId});const folders=r.folders.filter(f=>f.profile_id===profileId),folderIds=new Set(folders.map(f=>f.id));const sets=r.sets.filter(s=>s.profile_id===profileId&&folderIds.has(s.folder_id));if(setId&&!sets.some(set=>set.id===setId&&set.lang===language)){
 const shared=await sharedMaterials('profile',{profile_id:profileId,lang:language});
 if(v!==revision||currentAccount!==account||!teacher())throw Error('Konto lub widok zostały zmienione.');
 const set=shared?.sets?.find(item=>item.id===setId&&item.lang===language);
 if(set)return {profile_id:profileId,lang:language,folders:[...folders,...(shared.folders||[])],sets:[set],words:(shared.words||[]).filter(word=>word.folder_id===setId&&word.lang===language)};
 }const words=[];for(let i=0;i<sets.length;i+=80){const ids=sets.slice(i,i+80).map(s=>s.id);for(let offset=0;;offset+=500){const result=await currentAccount.client.from('vocabulary_words').select('id,owner_id,lang,word,reading,translation,example,folder_id,created_at').eq('owner_id',currentAccount.userId).in('folder_id',ids).order('id').range(offset,offset+499);if(v!==revision||account!==currentAccount)throw Error('Konto zostało zmienione.');if(result.error)throw Error('Nie udało się wczytać słownictwa ucznia: '+result.error.message);words.push(...(result.data||[]));if((result.data||[]).length<500)break;}}return{profile_id:profileId,lang:language,folders,sets,words};};
 window.getMaterialStudyContext=async(kind,id)=>{if(!['folder','set'].includes(kind))throw Error('Nieznany rodzaj materiału.');await rpc('load');const item=(kind==='folder'?data.folders:data.sets).find(x=>x.id===id);if(!item)throw Error('Materiał nie jest już dostępny.');const context=await window.getTeacherGameMaterials(item.lang);const ids=new Set(kind==='folder'?context.sets.filter(s=>s.folder_id===id).map(s=>s.id):[id]);return{name:item.name,lang:item.lang,words:context.words.filter(w=>ids.has(w.folder_id))};};
 window.getTeacherGameMaterials=async language=>{const a=account,v=revision;if(!a?.userId||!teacher())throw Error('Wybierz widok nauczyciela.');await rpc('load');const folders=data.folders.filter(f=>f.lang===language),sets=data.sets.filter(s=>s.lang===language),words=[];for(let offset=0;;offset+=500){const r=await a.client.from('vocabulary_folders').select('id,created_at').eq('owner_id',a.userId).eq('lang',language).order('id').range(offset,offset+499);if(a!==account||v!==revision)throw Error('Konto zostało zmienione.');if(r.error)throw r.error;for(const meta of r.data||[]){const set=sets.find(s=>s.id===meta.id);if(set)set.created_at=meta.created_at;}if((r.data||[]).length<500)break;}for(let offset=0;;offset+=500){const r=await a.client.from('vocabulary_words').select('id,owner_id,lang,word,reading,translation,example,folder_id,created_at').eq('owner_id',a.userId).eq('lang',language).order('id').range(offset,offset+499);if(a!==account||v!==revision)throw Error('Konto zostało zmienione.');if(r.error)throw r.error;words.push(...(r.data||[]));if((r.data||[]).length<500)break;}return{lang:language,name:languageNames[language],folders,sets,words};};
 window.saveQuickGameWords=async(language,rows)=>{const a=account,v=revision;if(!a?.userId||!teacher())throw Error('Wybierz widok nauczyciela.');if(!languageNames[language]||!rows.length||rows.length>500)throw Error('Wklej od 1 do 500 słówek.');const name='Szybka gra · '+new Date().toLocaleString('pl-PL');const f=await a.client.from('vocabulary_folders').insert({owner_id:a.userId,lang:language,name}).select('id').single();if(a!==account||v!==revision)throw Error('Konto zostało zmienione.');if(f.error)throw f.error;const r=await a.client.from('vocabulary_words').insert(rows.map(w=>({owner_id:a.userId,lang:language,folder_id:f.data.id,word:w.word,reading:w.reading||'',translation:w.translation,example:w.example||''}))).select('id,lang,word,reading,translation,example,folder_id,created_at');if(a!==account||v!==revision)throw Error('Konto zostało zmienione.');if(r.error)throw r.error;return{lang:language,name,folders:[],sets:[{id:f.data.id,name,lang:language}],words:r.data};};
 window.renderStudentMaterialFolders=async scope=>{try{await renderStudentFolders(scope);}catch(e){el('studentMaterialFolders').textContent=e.message;}};
 window.addEventListener('toowee-profile',()=>{if(teacher()){filterStudents();if(document.body.dataset.teacherSettings!=='open'){if(!window.tooweeTeacherLanguage&&back.hidden===true)showHome();else show(current,{openResources:false});}if(current==='students'){const s=el('teacherStatisticsStudent');s.replaceChildren(new Option('Wybierz ucznia',''));for(const p of profiles())s.add(new Option(p.first_name+' '+p.last_name,p.id));}}else{delete document.body.dataset.teacherSection;delete document.body.dataset.teacherLibrary;}});
 window.addEventListener('toowee-account',e=>{setLanguagesOpen(false);revision++;profileRevision++;studentListsOpen={};for(const k of Object.keys(sectionListsOpen))delete sectionListsOpen[k];for(const k of Object.keys(globalListsOpen))delete globalListsOpen[k];sidebarStudents.replaceChildren();sidebarStudents.hidden=true;studentToggle.setAttribute('aria-expanded','false');scope=null;catalogLanguage=null;window.tooweeTeacherLanguage=null;el('profileLanguage').disabled=false;showHome();account=e.detail;current='students';libraryView='classes';profileScope=null;data={groups:[],folders:[],sets:[]};renderSidebarSections();renderGlobalSidebar();busy=false;for(const id of ['teacherGroupsList','teacherGroupMembers','teacherVocabularyContent','studentMaterialFolders'])el(id).replaceChildren();gn.value='';status('');delete document.body.dataset.teacherSection;delete document.body.dataset.teacherLibrary;});

 window.captureTeacherPanelNavigation=()=>busy?null:({groupVocabulary:window.captureGroupVocabularyNavigation?.()||null,scope,current,home:!el('teacherWelcome').hidden,navOpen:!nav.hidden,globalListsOpen:{...globalListsOpen},studentListsOpen:{...studentListsOpen},sectionListsOpen:JSON.parse(JSON.stringify(sectionListsOpen)),languagesOpen:!languageList.hidden,catalogLanguage,catalogGlossary,libraryView,openedSet,folders:[...root.querySelectorAll('details[data-navigation-folder][open]')].map(n=>n.dataset.navigationFolder)});
 window.restoreTeacherPanelNavigation=async(state,options)=>{for(const k of Object.keys(globalListsOpen))delete globalListsOpen[k];Object.assign(globalListsOpen,state.globalListsOpen||{});renderGlobalSidebar();for(const k of Object.keys(sectionListsOpen))delete sectionListsOpen[k];Object.assign(sectionListsOpen,JSON.parse(JSON.stringify(state.sectionListsOpen||{})));studentListsOpen={...(state.studentListsOpen||{})};scope=state.scope&&languageNames[state.scope]?state.scope:null;window.tooweeTeacherLanguage=scope;catalogLanguage=state.catalogLanguage||null;libraryView=['classes','sets','base'].includes(state.libraryView)?state.libraryView:'classes';el('profileLanguage').value=scope||'English';el('profileLanguage').disabled=Boolean(scope);for(const value of [...Object.keys(languageNames),'all-students','all-groups','all-games','all-homework','all-vocabulary','all-resources']){const b=el('teacherEntry-'+value);b.classList.toggle('active',value===(scope||'all-'+(state.current==='vocabulary'?'vocabulary':state.current)));b.setAttribute('aria-pressed',String(b.classList.contains('active')));}if(scope){el('teacherEntry-'+scope).after(nav);if(typeof chooseLanguage==='function')chooseLanguage(scope);}el('teacherListStudents').click();if(state.home){current=state.current||'students';showHome();setLanguagesOpen(state.languagesOpen??false);return;}show(panels[state.current]?state.current:'students',options);await refresh();if(current==='groups'&&state.groupVocabulary){const g=data.groups.find(g=>g.id===state.groupVocabulary.id);if(g)await window.openTeacherGroup(g,state.groupVocabulary);}if(current==='vocabulary'){if(state.openedSet){const set=data.sets.find(s=>s.id===state.openedSet);if(set)await openSet(set);}else if(!scope&&catalogLanguage&&state.catalogGlossary)await renderAllWords(true);}nav.hidden=!scope||!state.navOpen;setLanguagesOpen(state.languagesOpen??Boolean(scope));};
 window.restoreTeacherFolderNavigation=state=>{for(const n of root.querySelectorAll('details[data-navigation-folder]'))n.open=(state.folders||[]).includes(n.dataset.navigationFolder);};
 root.addEventListener('toggle',()=>window.recordTeacherNavigation?.(),true);
 window.tooweeTeacherMaterialSources=()=>({folders:data.folders,sets:data.sets});
 window.teacherProfileLanguages=id=>[...new Set((data.profile_languages||data.folders).filter(f=>f.profile_id===id).map(f=>f.lang))];
 window.filterTeacherStudents=filterStudents;
 window.refreshTeacherWorkspace=()=>{void run(refresh);};
 window.tooweeTeacherHome=()=>{scope=null;window.tooweeTeacherLanguage=null;showHome();};
 window.showTeacherSection=key=>{show(key);if(['groups','statistics','vocabulary'].includes(key))void run(refresh);};
})();
