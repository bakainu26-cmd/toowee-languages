'use strict';
(()=>{
 const n=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 let account=null,epoch=0,player=null,timer=null,lastActivity=Date.now(),state=null,playerCode=null,guest=null,waitingNext=false,playing=false,busy=false,playerRevision=0,playerName='';
 const names={quiz:'Quiz',write:'Wpisz odpowiedź',saper:'Saper',match:'Połącz w pary',memory:'Memory',dice:'Magic Dice',falling:'Spadające słówka'},goals={game:'Do końca gry',time:'Czas aktywnej gry',questions:'Liczba pytań',correct:'Liczba poprawnych odpowiedzi'};
 const usesPairBoard=kind=>kind==='match'||kind==='memory';
 function button(text,action){const b=n('button',text,'alt');b.type='button';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await action();}catch(e){let out=b.closest('dialog,section,form')?.querySelector('[data-hw-status]');if(!out){out=n('p');out.dataset.hwStatus='';b.after(out);}out.textContent=e.message;}finally{b.disabled=false;}};return b;}
 function statusNode(){const p=n('p',undefined,'hw-status');p.dataset.hwStatus='';p.setAttribute('role','status');return p;}
 async function rpc(action,data={}){const owner=account,version=epoch;if(!owner?.client)throw Error('Połączenie jest jeszcze wczytywane. Spróbuj za chwilę.');const r=await owner.client.rpc('toowee_homework_rpc',{p_action:action,p_data:data});if(owner!==account||version!==epoch)throw Error('Konto zostało zmienione.');if(r.error)throw Error(/PGRST202|42883/.test(r.error.code||'')?'Homework wymaga uruchomienia konfiguracji bazy danych.':r.error.message);return r.data;}
 const pretty=d=>d?new Date(d).toLocaleString('pl-PL'):'Bez terminu';
 function link(code,online=false){const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('homework',code);if(online)url.searchParams.set('tryb','online');return url.href;}
 async function copy(code,status){try{await navigator.clipboard.writeText(link(code));status.textContent='Link skopiowany.';}catch{status.textContent=link(code);}}
 function leaveSetup(){if(window.returnToTeacherGameCatalog?.(true))return;if(history.state?.tooweeNavigation||history.state?.tooweeTeacher)history.back();else if(window.restoreTeacherGameNavigation)return window.restoreTeacherGameNavigation({view:'catalog'});else window.showTeacherSection('games');}
 function createdHomework(code,title,online,kind){const d=dialog(online?'Ćwiczenie online gotowe':'Homework gotowe',online);const heading=n('h3',title);const icon=window.TooweeGameCards?.createIcon(kind);if(icon)heading.prepend(icon);d.append(heading);window.appendGameInvitation?.(d,{kind:'homework',code,link:link(code,online)});d.append(button('Wyjdź',()=>{d.close();if(!online)window.showTeacherSection('homework');}));}
 function field(host,text,input){const label=n('label',text);label.append(input);host.append(label);return input;}
 function select(host,text,options){const s=n('select');for(const [v,t]of options)s.add(new Option(t,v));return field(host,text,s);}
 function dialog(title,fullPage=false){const d=n('dialog',undefined,'hw-dialog');d.dataset.dialogLayout='viewport';const header=n('header'),close=button('×',()=>d.close());close.dataset.gameClose='';close.setAttribute('aria-label','Zamknij');header.append(n('h2',title),close);d.append(header);d.addEventListener('close',()=>{if(d===player){stopDice();playerRevision++;busy=false;clearInterval(timer);player=null;playing=false;state=null;}d.remove();});document.body.append(d);if(fullPage&&window.TooWeeGameUI?.openPage)window.TooWeeGameUI.openPage(d);else d.showModal();return d;}
 window.TooWeeHomework={supports:kind=>Boolean(names[kind]),async configure(kind,initial){
  if(!names[kind])throw Error('Ta gra wymaga prowadzącego lub innych graczy. Wybierz grę obsługującą Homework.');
  const matching=usesPairBoard(kind),falling=kind==='falling';
  const online=(kind==='write'||kind==='quiz'||matching||falling)&&initial.deliveryMode==='online';
  const deliveryMode=online?'online':'homework';
  const host=document.getElementById('teacherGameCatalog');host.tooweeSetupCleanup?.();host.replaceChildren();
  let ctx=initial,chosenIds=null,chosenExercises=initial.exercise_set_id?[initial.exercise_set_id]:null;const form=n('form'),language=n('select'),scope=n('select');language.add(new Option(({English:'Angielski',Japanese:'Japoński',Spanish:'Hiszpański'})[ctx.lang],ctx.lang));language.value=ctx.lang;language.disabled=true;
  const sourceLanguage=field(form,'Język',language),sourceScope=field(form,'Materiały',scope);
  scope.add(new Option('Wszystkie wybrane słówka','all'));for(const s of ctx.sets||[])scope.add(new Option(s.name,'set:'+s.id));for(const f of ctx.folders||[])scope.add(new Option('Folder: '+f.name,'folder:'+f.id));
  const title=field(form,online?'Tytuł ćwiczenia':'Tytuł pracy domowej',n('input'));title.value=(ctx.name||names[kind]).trim().slice(0,200)||names[kind];title.required=true;title.maxLength=200;
  const goal=select(form,'Warunek ukończenia',falling?[['questions','Liczba słówek'],['time','Limit czasu'],['correct','Liczba poprawnych odpowiedzi']]:matching?[['questions','Liczba słówek'],['time','Limit czasu']]:Object.entries(goals)),value=field(form,'Wartość celu',n('input'));value.type='number';value.min=1;value.max=1000;value.value=20;value.required=matching||falling;
  let saperTiles,saperBombs,diceSize,diceQuota;
  if(kind==='dice'){goal.value='game';goal.parentElement.hidden=true;value.parentElement.hidden=true;diceSize=select(form,'Wielkość planszy',[['3','3 × 3'],['4','4 × 4'],['5','5 × 5']]);diceSize.value='4';diceQuota=field(form,'Poprawne odpowiedzi przed ruchem',n('input'));diceQuota.type='number';diceQuota.min=1;diceQuota.max=10;diceQuota.value=1;diceQuota.required=true;form.append(n('p','Uczeń gra samodzielnie, układa witraż i zbiera punkty.','hw-hint'));}
  if(kind==='saper'){
   goal.value='game';goal.parentElement.hidden=true;value.parentElement.hidden=true;
   saperTiles=field(form,'Liczba okienek',n('input'));saperTiles.type='number';saperTiles.min=5;saperTiles.max=100;saperTiles.value=20;saperTiles.required=true;
   saperBombs=field(form,'Liczba bomb',n('input'));saperBombs.type='number';saperBombs.min=1;saperBombs.max=20;saperBombs.value=5;saperBombs.required=true;
   saperTiles.oninput=()=>{saperBombs.max=saperTiles.value;};
   form.append(n('p','Uczeń gra przeciwko komputerowi, który losuje nieodkryte pola. Gra kończy się po odkryciu całej planszy.','hw-hint'));
  }
  let deadlineEnabled=false;
  const deadlineGroup=n('fieldset',undefined,'hw-deadline');deadlineGroup.append(n('legend','Deadline'));
  const deadlineOptions=n('div',undefined,'hw-deadline-options'),dated=n('button','Deadline'),undated=n('button','Bez deadline');
  for(const b of [dated,undated]){b.type='button';b.className='alt';}deadlineOptions.append(dated,undated);deadlineGroup.append(deadlineOptions);form.append(deadlineGroup);
  const deadline=field(deadlineGroup,'Data i godzina',n('input'));deadline.type='datetime-local';deadline.required=true;
  function setDeadline(enabled){deadlineEnabled=enabled;dated.setAttribute('aria-pressed',String(enabled));undated.setAttribute('aria-pressed',String(!enabled));deadline.disabled=!enabled;deadline.parentElement.dataset.inactive=String(!enabled);deadline.parentElement.setAttribute('aria-hidden',String(!enabled));}
  dated.onclick=()=>setDeadline(true);undated.onclick=()=>setDeadline(false);setDeadline(false);
  const direction=select(form,'Kierunek odpowiedzi',[['toPolish','Język docelowy → tłumaczenie'],['toTarget','Tłumaczenie → język docelowy']]);direction.disabled=Boolean(ctx.exerciseSet);direction.setAttribute('aria-label','Kierunek języków');
  if(online){if(kind==='write'){goal.parentElement.remove();value.parentElement.remove();}deadlineGroup.remove();}
  form.append(n('p',online?(falling?'Każdy uczeń łapie tłumaczenia na własnej planszy.':matching?'Każdy uczeń samodzielnie dopasowuje pary.':kind==='quiz'?'Każdy uczeń rozwiązuje quiz we własnym tempie.':'Uczeń otwiera link i ćwiczy pisanie we własnym tempie.'):'Wiele podejść. Zapisujemy każde podejście i konkretne błędy. Po deadline link wygasa.','hw-hint'));
  const out=statusNode();form.append(out);
  function updateGoal(){value.parentElement.hidden=goal.value==='game';value.max=goal.value==='time'?60:1000;value.previousSibling.textContent=goal.value==='time'?'Liczba minut':goal.value==='correct'?'Liczba poprawnych odpowiedzi':(matching||falling)?'Liczba słówek':'Liczba odpowiedzi';if(goal.value==='time'&&Number(value.value)>60)value.value=10;}
  goal.onchange=updateGoal;updateGoal();let filter=()=>true;
  const selected=()=>{const ids=window.tooweeScopeSetIds?.(scope.value,ctx)||(scope.value.startsWith('set:')?new Set([scope.value.slice(4)]):scope.value.startsWith('folder:')?new Set((ctx.sets||[]).filter(s=>s.folder_id===scope.value.slice(7)).map(s=>s.id)):null);return(ctx.words||[]).filter(w=>(!w.lang||w.lang===ctx.lang)&&(!chosenIds||chosenIds.has(w.folder_id))&&(!ids||ids.has(w.folder_id))&&filter(w));};
  function updateFallingWordLimit(count=selected().length){
    if(!falling||goal.value!=='questions')return;
    const max=Math.max(1,Math.min(count,1000));
    value.max=max;
    if(Number(value.value)>max)value.value=max;
  }
  const requestId=crypto.randomUUID();const submit=n('button',online?'Wygeneruj link do ćwiczenia':'Utwórz Homework i wygeneruj link');submit.type='submit';submit.className='hw-primary';form.append(submit);host.append(form);
  if(window.createTeacherGameDateFilter)filter=window.createTeacherGameDateFilter(form,ctx,()=>updateFallingWordLimit());
  form.addEventListener('change',()=>updateFallingWordLimit());
  updateFallingWordLimit();
  form.onsubmit=async e=>{e.preventDefault();updateFallingWordLimit();if(!form.reportValidity()||submit.disabled)return;submit.disabled=true;out.textContent=online?'Zapisywanie ćwiczenia…':'Zapisywanie pracy domowej…';try{const words=selected();if(!words.length)throw Error('Wybierz materiały.');if(falling&&words.length<2)throw Error('Wybierz co najmniej dwa słówka z różnymi tłumaczeniami.');if((matching||falling)&&goal.value==='questions'&&Number(value.value)>words.length)throw Error('Wybierz maksymalnie '+words.length+' słówek.');const r=await rpc('create',{id:requestId,title:title.value.trim(),kind,lang:ctx.lang,target_lang:words[0]?.translation_lang||'Polish',exercise_set_id:ctx.exercise_set_id,exercise_set_ids:chosenExercises,word_ids:ctx.exerciseSet?undefined:words.map(w=>w.id),direction:direction.value,...(kind==='saper'?{saper_tiles:Number(saperTiles.value),saper_bombs:Number(saperBombs.value)}:{}),...(kind==='dice'?{dice_size:Number(diceSize.value),dice_quota:Number(diceQuota.value)}:{}),goal:goal.value,goal_value:goal.value==='game'?1:Number(value.value)*(goal.value==='time'?60:1),deadline:deadlineEnabled?new Date(deadline.value).toISOString():null});if(!/^[a-f0-9]{64}$/.test(r?.code||''))throw Error('Serwer nie zwrócił kodu ćwiczenia. Spróbuj ponownie.');
    const savedLink=n('a','Otwórz link do ćwiczenia');savedLink.href=link(r.code,online);savedLink.target='_blank';savedLink.rel='noopener';
    out.replaceChildren(savedLink);
    createdHomework(r.code,title.value.trim(),online,kind);submit.hidden=true;}catch(error){if(!out.querySelector('a'))out.textContent=error.message;}finally{submit.disabled=false;}};
  const setup=window.mountTooWeeGameForm?.({host,form,kind,title:online?names[kind]+' · Online':'Homework · '+names[kind],context:ctx,language,scope,submit,getWords:selected,getContext:()=>ctx,sourceFields:[sourceLanguage.parentElement,sourceScope.parentElement],close:leaveSetup,onLanguage:async lang=>{const next=await(ctx.profile_id?window.getStudentGameMaterials(ctx.profile_id,lang):window.getTeacherGameMaterials(lang));ctx={...next,deliveryMode};scope.replaceChildren(new Option('Wszystkie słówka','all'));for(const s of ctx.sets||[])scope.add(new Option(s.name,'set:'+s.id));for(const f of ctx.folders||[])scope.add(new Option('Folder: '+f.name,'folder:'+f.id));}});
  setup?.root.querySelector('.toowee-setup-footer')?.after(out);
  const materials=host.querySelector('.toowee-materials');
  const scopeSummary=n('strong'),scopeNote=statusNode();
  function updateScopeSummary(){updateFallingWordLimit();const labels=ctx.exerciseSet?(ctx.scopeNames||[initial.source_name||initial.name]):(ctx.sets||[]).filter(s=>!chosenIds||chosenIds.has(s.id)).map(s=>s.name);scopeSummary.textContent=(labels.length?labels.join(' + '):ctx.source_name||ctx.name||'Wszystkie słówka')+' · '+selected().length+(ctx.exerciseSet?' pytań':' słówek');}
  async function exerciseRpc(action,data){const owner=account,version=epoch;const r=await owner.client.rpc('toowee_exercise_sets',{p_action:action,p_data:data});if(owner!==account||version!==epoch)throw Error('Konto zostało zmienione.');if(r.error)throw Error(r.error.message);return r.data;}
  async function editScope(add){
   const version=epoch,d=dialog(add?'Dodaj zakres':'Zmień zakres'),note=statusNode();d.append(note);note.textContent='Wczytywanie materiałów…';
   let available;
   try{if(ctx.exerciseSet){const sets=[];for(let page=0;page<100;page++){const r=await exerciseRpc('list',{scope:'mine',lang:ctx.lang,page});sets.push(...r.sets.map(s=>({...s,name:s.title})));if(r.sets.length<24)break;}available={sets};}
   else available=await(ctx.profile_id?window.getStudentGameMaterials(ctx.profile_id,ctx.lang):window.getTeacherGameMaterials(ctx.lang));
   if(!d.isConnected||epoch!==version)return;note.textContent='';
   const current=ctx.exerciseSet?new Set(chosenExercises):new Set(chosenIds||ctx.sets?.map(s=>s.id)||[]),picked=new Set(add?current:[]),search=field(d,'Szukaj listy lub folderu',n('input')),list=n('div',undefined,'hw-scope-list');search.type='search';d.append(list);
   function draw(){list.replaceChildren();for(const item of available.sets||[]){const folder=(available.folders||[]).find(f=>f.id===item.folder_id)?.name||'';if(!(item.name+' '+folder).toLocaleLowerCase('pl').includes(search.value.toLocaleLowerCase('pl')))continue;const label=n('label',undefined,'hw-scope-option'),check=n('input');check.type='checkbox';check.checked=picked.has(item.id);check.onchange=()=>{if(check.checked)picked.add(item.id);else picked.delete(item.id);};label.append(check,n('span',item.name+(folder?' · '+folder:'')));list.append(label);}if(!list.childElementCount)list.append(n('p','Brak materiałów w tym języku.'));}search.oninput=draw;draw();
   d.append(button('Zastosuj zakres',async()=>{if(!picked.size){note.textContent='Wybierz co najmniej jedną listę.';return;}if(ctx.exerciseSet){const sets=await Promise.all([...picked].map(id=>exerciseRpc('get',{id})));if(!d.isConnected||epoch!==version)return;chosenExercises=[...picked];ctx={...ctx,scopeNames:sets.map(s=>s.title),words:sets.flatMap(s=>s.cards.map(c=>({id:c.id,word:c.prompt,translation:c.answer,lang:s.lang,translation_lang:s.target_lang||'Polish'})))};}
   else{chosenIds=picked;ctx={...available,profile_id:initial.profile_id,lang:ctx.lang,name:initial.name,deliveryMode};}
   scope.value='all';scope.dispatchEvent(new Event('change',{bubbles:true}));updateScopeSummary();setup?.refresh();d.close();}),button('Anuluj',()=>d.close()));
   }catch(error){note.textContent=error.message;}
  }
  if(materials){materials.replaceChildren(n('h4','Wybrane materiały'));const card=n('div',undefined,'hw-scope-summary'),actions=n('div',undefined,'hw-scope-actions');actions.append(button('Zmień zakres',()=>editScope(false)),button('Dodaj zakres',()=>editScope(true)));card.append(scopeSummary,actions);materials.append(card,scopeNote);updateScopeSummary();}
  const advanced=host.querySelector('.toowee-advanced');if(advanced){advanced.open=true;advanced.querySelector('summary').textContent=online?'Ustawienia ćwiczenia online':'Ustawienia Homework';}host.querySelector('.toowee-duration')?.remove();
 }};
 function table(headers,rows){const t=n('table');const h=n('tr');headers.forEach(x=>h.append(n('th',x)));const head=n('thead');head.append(h);const body=n('tbody');rows.forEach(row=>{const tr=n('tr');row.forEach(x=>{const td=n('td');td.append(x instanceof Node?x:document.createTextNode(String(x??'')));tr.append(td);});body.append(tr);});t.append(head,body);return t;}
 async function report(attemptId,code,token){
  const r=await rpc('report',{attempt_id:attemptId,guest_token:token}),d=dialog('Podsumowanie · '+r.nickname,true),content=n('section',undefined,'hw-report');
  content.append(n('h3',r.title),n('p',r.correct+' / '+r.position+' poprawnych · '+Math.floor(r.active_seconds/60)+' min '+r.active_seconds%60+' s aktywnej pracy · '+(r.finished_at?'Ukończono':'Nieukończone')));
  if(r.kind==='dice'&&r.dice_stats?.resume){window.renderMagicDiceBoard?.(content,r.dice_stats);window.renderMagicDiceStats?.(content,r.dice_stats);}
  if(r.kind==='saper')content.append(n('p','Bomby: '+r.nickname+' — '+r.student_bombs+' · Komputer — '+r.computer_bombs));
  content.append(table(['Pytanie','Odpowiedź ucznia','Poprawna odpowiedź','Wynik'],r.answers.map(a=>[a.prompt,a.response,a.answer,a.correct?'✓':'✗'])));
  content.append(n('h3','Trudne słówka / pytania'));if(!r.difficult.length)content.append(n('p','Brak błędnych odpowiedzi.'));
  else content.append(table(['Pytanie','Odpowiedź'],r.difficult.map(q=>[q.prompt,q.answer])));
  const status=statusNode();d.append(content,status);
  if(r.difficult.length&&r.source_kind==='vocabulary'&&account?.userId)d.append(button(r.review_folder?'Lista trudnych słówek zapisana':'Zapisz listę trudnych słówek',async()=>{const v=await rpc('review_list',{attempt_id:attemptId,guest_token:token});status.textContent=v.on_student_account?'Lista jest dostępna na koncie ucznia w słownictwie.':'Lista zapisana. Dla gościa trafia do słownictwa nauczyciela; po zalogowaniu uczeń może utworzyć swoją kopię.';}));
  d.append(button('Pobierz podsumowanie / PDF',()=>printReport(content)));
 }
 function printReport(content){const w=window.open('','_blank');if(!w)throw Error('Zezwól na otwieranie okien, aby zapisać PDF.');w.document.title='Homework — podsumowanie';const meta=w.document.createElement('meta');meta.setAttribute('charset','utf-8');const style=w.document.createElement('style');style.textContent='body{font:14px system-ui;padding:24px;color:#332333}table{border-collapse:collapse;width:100%;margin:16px 0}td,th{border:1px solid #ddd;padding:8px;text-align:left}tr{break-inside:avoid}@page{margin:15mm}';w.document.head.append(meta,style);w.document.body.append(w.document.importNode(content,true));w.print();}
 async function attempts(code,page=0,host){const r=await rpc('attempts',{code,page}),out=host||dialog('Wyniki · '+r.title);if(host)Array.from(out.children).filter(x=>x.tagName!=='HEADER').forEach(x=>x.remove());out.append(n('h3',r.title),table(['Uczeń','Odpowiedzi','Poprawne','Status',''],r.attempts.map(a=>[a.nickname,a.position,a.correct,a.finished_at?'Ukończono':'W toku',button('Błędy i podsumowanie',()=>report(a.id,code))])));const pages=n('div');if(page)pages.append(button('Poprzednie',()=>attempts(code,page-1,out)));if(r.attempts.length===100)pages.append(button('Następne',()=>attempts(code,page+1,out)));out.append(pages);}
 function confirmHideHistory(task,page){
  const confirmation=dialog('Usuń z historii');
  confirmation.append(n('p','Usunąć z historii wpis „'+task.title+'”? Ta operacja ukryje wpis w panelu nauczyciela. Link zachowa swoje ustawienia, a wyniki pozostaną zapisane.'),statusNode());
  confirmation.append(button('Anuluj',()=>confirmation.close()),button('Usuń z historii',async()=>{
   await rpc('hide_history',{code:task.code});
   confirmation.close();
   await loadHistory(page);
  }));
 }
 async function loadHistory(page=0){const teacher=window.tooweeView==='teacher',host=teacher?document.getElementById('teacherPanel-homework'):dialog('Moje Homework');if(!host)return;if(teacher)host.replaceChildren(n('h2','Homework'),statusNode());else host.append(statusNode());try{
  if(teacher){host.append(button('Zadaj pracę domową',()=>window.showTeacherSection('games')),n('p','Wybierz grę, a następnie tryb Homework.'));const r=await rpc('list',{page});if(!r.tasks.length&&page)return loadHistory(page-1);if(!r.tasks.length)host.append(n('p','Brak prac domowych.'));for(const h of r.tasks){const card=n('section',undefined,'hw-card'),out=statusNode();card.append(n('h3',h.title),n('p',names[h.kind]+' · '+goals[h.goal]+' · '+(h.disabled?'Link wyłączony':h.deadline&&new Date(h.deadline)<=new Date()?'Link wygasł':pretty(h.deadline))),n('p','Podejścia: '+h.attempts+' · Ukończone: '+h.completed),button('Kopiuj link',()=>copy(h.code,out)),button('Wyniki uczniów',()=>attempts(h.code)),button('Wyłącz link',async()=>{await rpc('disable',{code:h.code});await loadHistory(page);}),button('Usuń z historii',()=>confirmHideHistory(h,page)),out);host.append(card);}const pages=n('div');if(page)pages.append(button('Poprzednie',()=>loadHistory(page-1)));if(r.tasks.length===50)pages.append(button('Następne',()=>loadHistory(page+1)));host.append(pages);
  }else{const r=await rpc('mine',{page});for(const a of r.attempts){const card=n('section',undefined,'hw-card');card.append(n('h3',a.title),n('p',a.correct+' / '+a.position+' poprawnych · '+(a.finished_at?'Ukończono':'W toku')),button('Błędy, trudne słówka i podsumowanie',()=>report(a.id,a.code)));if(!a.finished_at)card.append(button('Kontynuuj',()=>openPlayer(a.code)));host.append(card);}if(!r.attempts.length)host.append(n('p','Nie masz jeszcze podejść do Homework.'));if(r.attempts.length===100)host.append(button('Starsze podejścia',()=>{host.close();loadHistory(page+1);}));}
 }catch(error){host.querySelector('[data-hw-status]').textContent=error.message;}}
 function active(){return document.visibilityState==='visible'&&document.hasFocus()&&Date.now()-lastActivity<30000;}
 function token(code){let v;try{v=localStorage.getItem('toowee-hw-guest:'+code);}catch{}if(!/^[a-f0-9]{64}$/.test(v||'')){v=(crypto.randomUUID()+crypto.randomUUID()).replaceAll('-','');try{localStorage.setItem('toowee-hw-guest:'+code,v);}catch{}}return v;}
 function storeAttempt(){try{localStorage.setItem('toowee-hw-last:'+playerCode,state.id);}catch{}}
 async function playCall(action,data={}){if(busy)return null;const version=playerRevision;busy=true;try{const result=await rpc(action,{...data,code:playerCode,guest_token:guest,attempt_id:state?.id,active:active()});return version===playerRevision?result:null;}finally{if(version===playerRevision)busy=false;}}
 function expired(message){clearInterval(timer);playing=false;const body=player?.querySelector('.hw-player-body');if(body)body.replaceChildren(n('h3',message),n('p','Zapisane wyniki pozostają w historii.'));}
 function saperArt(bomb,animate=false){
  const art=n('span',undefined,bomb?'saper-hw-bomb':'saper-hw-cat');
  if(bomb){const img=n('img');img.src='assets/sbh-bomb-watercolor.png';img.alt='Bomba';art.append(img);}
  else{art.setAttribute('role','img');art.setAttribute('aria-label','Kotek z koniczynką');art.append(n('span',undefined,'saper-hw-clover'));}
  if(!animate)return art;
  const wrapper=n('span',undefined,'saper-hw-art saper-hw-reveal'+(bomb?' bomb':' cat'));wrapper.append(art);
  if(bomb){const burst=n('span',undefined,'saper-hw-burst');burst.setAttribute('aria-hidden','true');wrapper.append(burst);}
  else{const sparkles=n('span',undefined,'saper-hw-sparkles');sparkles.setAttribute('aria-hidden','true');for(let i=0;i<6;i++){const star=n('span',i%2?'✦':'✧');star.style.setProperty('--spark',i);sparkles.append(star);}wrapper.append(sparkles);}return wrapper;
 }
 function renderSaper(){
  const current=player,body=current.querySelector('.hw-player-body'),game=state.saper;
  body.replaceChildren();body.classList.add('saper-hw');
  const scores=n('div',undefined,'saper-hw-scores');
  const score=(name,value,active)=>{const box=n('div',undefined,'saper-hw-player'+(active?' active':''));box.append(n('strong',name));const row=n('div',undefined,'saper-hw-counter');row.setAttribute('aria-label','Liczba bomb: '+value);for(let i=0;i<Math.max(1,Math.min(value,5));i++){const img=n('img');img.src='assets/sbh-bomb-watercolor.png';img.alt='';if(!value)img.className='empty';row.append(img);}if(!value||value>5)row.append(n('small',value?('+'+(value-5)):'0'));box.append(row);return box;};
  function drawScores(student,computer,turn){scores.replaceChildren(score(state.nickname,student,turn==='student'),score('Komputer',computer,turn==='computer'));}drawScores(game.student_bombs,game.computer_bombs,state.finished_at?null:'student');
  if(state.finished_at){body.append(scores);playing=false;clearInterval(timer);const result=game.student_bombs===game.computer_bombs?'Remis!':game.student_bombs<game.computer_bombs?'Wygrywasz!':'Wygrywa komputer!';body.append(n('h3',result),n('p',state.correct+' / '+state.position+' poprawnych odpowiedzi'),button('Zobacz błędy i trudne słówka',()=>report(state.id,playerCode,guest)),button('Zagraj ponownie',async()=>{state=null;waitingNext=false;await startAttempt();}));return;}
  const remaining=()=>game.count-game.student_tiles.length-game.computer_tiles.length;const status=n('p','Twój ruch — wybierz numer · Pozostało pól: '+remaining(),'saper-hw-turn');status.setAttribute('role','status');
  const grid=n('div',undefined,'saper-hw-board'),cols=Math.ceil(Math.sqrt(game.count*1.4));grid.style.setProperty('--cols',cols);grid.style.setProperty('--rows',Math.ceil(game.count/cols));
  const drawTile=(tile,i,board=game)=>{const opened=board.student_tiles.includes(i)||board.computer_tiles.includes(i);tile.replaceChildren();tile.classList.toggle('open',opened);tile.disabled=opened;tile.setAttribute('aria-label','Pole '+(i+1)+(opened?(board.revealed_bombs.includes(i)?' — bomba':' — bez bomby'):''));if(opened)tile.append(saperArt(board.revealed_bombs.includes(i)));else tile.textContent=String(i+1);};
  for(let i=0;i<game.count;i++){const tile=n('button',undefined,'saper-hw-tile');tile.type='button';drawTile(tile,i);tile.onclick=()=>choose(i);grid.append(tile);}
  body.append(status,scores,grid);
  function choose(i){
   if(waitingNext||busy||state.finished_at)return;waitingNext=true;Array.from(grid.children).forEach(b=>b.disabled=true);
   const stage=n('dialog',undefined,'saper-hw-question'),heading=n('h2',state.nickname+' · Pole '+(i+1)),prompt=n('p',state.question.prompt,'saper-hw-prompt'),form=n('form'),input=n('input'),submit=n('button','Sprawdź odpowiedź'),message=n('p');
   stage.dataset.dismissible='false';stage.dataset.dialogLayout='viewport';heading.id='saper-hw-question-title';stage.setAttribute('aria-labelledby',heading.id);stage.addEventListener('cancel',e=>e.preventDefault());
   input.required=true;input.maxLength=2000;input.autocomplete='off';input.placeholder='Wpisz odpowiedź';input.setAttribute('aria-label','Wpisz odpowiedź');submit.type='submit';message.setAttribute('role','status');form.append(input,submit,message);
   const closeStage=()=>{stage.close();stage.remove();};
   const back=button('Wróć do planszy',()=>{closeStage();waitingNext=false;renderSaper();});stage.append(heading,prompt,form,back);status.textContent='Twój ruch · pole '+(i+1);body.append(stage);stage.showModal();input.focus();
   function showOutcome(title,bomb,feedback){
    heading.textContent=title;const art=saperArt(bomb,true),result=n('h3',bomb?'Bomba!':'Bez bomby!');
    stage.classList.add('showing-result');stage.replaceChildren(heading,art,result);
    if(feedback)stage.append(n('p',feedback,'saper-hw-feedback'));
   }
   form.onsubmit=async e=>{e.preventDefault();if(busy||submit.disabled)return;submit.disabled=true;input.disabled=true;back.disabled=true;try{
    const before=state.position,r=await playCall('answer',{position:before,tile:i,text:input.value.trim()});if(!r)throw Error('Spróbuj ponownie.');if(current!==player||!current.open)return;state=r;storeAttempt();
    const studentBomb=r.saper.revealed_bombs.includes(i);
    drawTile(grid.children[i],i,r.saper);drawScores(r.saper.student_bombs,game.computer_bombs,'student');
    showOutcome(state.nickname+' · Pole '+(i+1),studentBomb,r.feedback.correct?'Poprawna odpowiedź!':'Poprawna odpowiedź: '+r.feedback.solution);
    const next=button('Dalej',async()=>{next.remove();if(current!==player||!current.open)return;const computer=r.saper.computer_tiles[game.computer_tiles.length];if(computer!==undefined){
      status.textContent='Ruch komputera…';drawScores(r.saper.student_bombs,game.computer_bombs,'computer');
      stage.classList.remove('showing-result');heading.textContent='Komputer wybiera pole…';stage.replaceChildren(heading,n('p','Pole '+(computer+1),'saper-hw-prompt'));
      await new Promise(resolve=>setTimeout(resolve,700));if(current!==player||!current.open)return;
      drawTile(grid.children[computer],computer,r.saper);drawScores(r.saper.student_bombs,r.saper.computer_bombs,'computer');showOutcome('Komputer · Pole '+(computer+1),r.saper.revealed_bombs.includes(computer));
      await new Promise(resolve=>setTimeout(resolve,1150));if(current!==player||!current.open)return;
    }closeStage();waitingNext=false;renderSaper();});next.classList.add('saper-hw-next');stage.append(next);next.focus();
   }catch(error){message.textContent=error.message;input.disabled=false;submit.disabled=false;back.disabled=false;}};
  }
 }
 let diceSession=null;
 function stopDice(){if(!diceSession)return;const d=diceSession;diceSession=null;d.closed=true;clearInterval(d.timer);window.TooweeMagicDice?.reset();}
 function renderDice(){
  stopDice();const current=player,attempt=state,config=attempt.dice,body=current.querySelector('.hw-player-body');
  body.replaceChildren();if(!config||!window.TooweeMagicDice)throw Error('Nie udało się wczytać Magic Dice. Odśwież stronę.');
  const mount=n('div'),actions=n('div',undefined,'hw-dice-actions'),note=statusNode();body.append(mount,note,actions);
  const d={current,closed:false,code:playerCode,guest,id:attempt.id,revision:config.revision||0,sent:config.revision||0,pending:null,busy:false,last:'',timer:null};diceSession=d;
  const key='toowee-hw-dice-pending:'+d.id;
  try{const local=JSON.parse(localStorage.getItem(key)||'null');if(local?.revision>d.revision&&local.stats?.resume&&!attempt.finished_at){d.pending=local;d.revision=local.revision;}}catch{}
  const initial=d.pending?.stats||config.stats||{};
  function complete(){if(d.closed||actions.childElementCount)return;playing=false;actions.append(n('strong','Homework ukończone!'),button('Zobacz wyniki i błędy',()=>report(d.id,d.code,d.guest)),button('Zagraj ponownie',async()=>{stopDice();state=null;await startAttempt();}));}
  async function flush(){
   if(d.closed||d.expired||d.busy||!d.pending)return;d.busy=true;const pending=d.pending;
   try{const r=await rpc('dice_sync',{code:d.code,attempt_id:d.id,guest_token:d.guest,revision:pending.revision,stats:pending.stats});
    if(d.closed)return;d.sent=r.dice.revision;state=r;if(d.pending?.revision<=d.sent){d.pending=null;try{localStorage.removeItem(key);}catch{}}
    note.textContent='';if(r.finished_at){clearInterval(d.timer);complete();}
   }catch(e){if(!d.closed){if(/wygasł/.test(e.message)){d.expired=true;clearInterval(d.timer);playing=false;note.textContent=e.message;window.TooweeMagicDice.updateControls();}else note.textContent='Nie udało się połączyć. Ponawiam zapis…';}}finally{d.busy=false;if(!d.closed&&d.pending&&d.pending.revision>pending.revision)void flush();}
  }
  function progress(stats){
   if(d.closed||d.expired||attempt.finished_at)return;const signature=JSON.stringify(stats.resume);if(signature===d.last)return;d.last=signature;
   d.pending={revision:++d.revision,stats:JSON.parse(JSON.stringify(stats))};try{localStorage.setItem(key,JSON.stringify(d.pending));}catch{}
   if(stats.finished)note.textContent='Zapisywanie wyniku…';void flush();
  }
  if(initial.resume)d.last=JSON.stringify(initial.resume);
  const words=config.questions.map(q=>({id:q.id,word:q.prompt,translation:q.answer,reading:'',quiz_options:(q.wrong||[]).filter(v=>v!==q.answer)}));
  window.TooweeMagicDice.start(words,{mount,isActive:()=>!d.closed&&!d.expired&&player===current&&current.open===true,size:config.size,quota:config.quota,language:config.lang,direction:'toPolish',resume:initial.resume,onProgress:progress,onFinish:()=>void flush()});
  if(attempt.finished_at)complete();else{d.timer=setInterval(flush,1500);void flush();}
 }
 function matchProgress(){
  const progress=state.correct+' / '+state.total+' par · '+state.position+' prób';
  if(state.goal!=='time')return progress;
  const seconds=Math.max(0,state.goal_value-state.active_seconds);
  return progress+' · Pozostało '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 }
 let memoryDeck=[],memoryRound='';
 function renderMatch(message=''){
  const body=player.querySelector('.hw-player-body');
  body.replaceChildren(n('p',matchProgress(),'hw-game-progress'));
  if(state.finished_at){
   playing=false;
   clearInterval(timer);
   body.append(n('h3',state.correct===state.total?'Wszystkie pary dopasowane!':'Czas minął!'),
    button('Zobacz podsumowanie',()=>report(state.id,playerCode,guest)),
    button('Zagraj ponownie',async()=>{state=null;await startAttempt();}));
   return;
  }
  if(state.kind==='memory'){renderMemoryBoard(body);return;}
  const status=statusNode(),board=n('div',undefined,'hw-match-board');
  const choices={left:null,right:null};
  status.textContent=message;
  function column(side,label,key,cards){
   const col=n('section',undefined,'hw-match-column');
   col.append(n('h3',label));
   for(const card of cards){
    const tile=button(card[key],async()=>{
     if(busy)return;
     choices[side]=choices[side]===card.id?null:card.id;
     for(const b of col.querySelectorAll('button')){
      b.setAttribute('aria-pressed',String(Number(b.dataset.card)===choices[side]));
     }
     if(choices.left===null||choices.right===null)return;
     const before=state.correct;
     try{
      const result=await playCall('answer',{position:state.position,...choices});
      if(!result)return;
      state=result;
      renderMatch(result.correct>before?'Dobra para!':'Spróbuj innego połączenia.');
     }catch(error){renderMatch(error.message);}
    });
    tile.dataset.card=card.id;
    tile.setAttribute('aria-pressed','false');
    col.append(tile);
   }
   return col;
  }
  const right=[...state.cards].sort((a,b)=>a.answer.localeCompare(b.answer,'pl'));
  board.append(column('left','Słówka','prompt',state.cards),column('right','Odpowiedniki','answer',right));
  body.append(board,status);
 }
 function renderMemoryBoard(body){
  const round=state.id+':'+Math.floor(state.correct/6);
  if(memoryRound!==round){
   memoryRound=round;
   memoryDeck=state.cards.flatMap(card=>[{card,side:'prompt'},{card,side:'answer'}]);
   for(let i=memoryDeck.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [memoryDeck[i],memoryDeck[j]]=[memoryDeck[j],memoryDeck[i]];
   }
  }
  const solved=new Set(state.cards.filter(card=>card.solved).map(card=>card.id));
  const board=n('div',undefined,'hw-memory-board'),status=statusNode();
  let first=null,checking=false;
  function show(tile,item,visible,index){
   tile.textContent=visible?item.card[item.side]:'?';
   tile.setAttribute('aria-label',visible?item.card[item.side]:'Odkryj kartę '+(index+1));
   tile.setAttribute('aria-pressed',String(visible));
  }
  memoryDeck.forEach((item,index)=>{
   const tile=button('',async()=>{
    if(busy||checking||tile===first?.tile)return;
    show(tile,item,true,index);
    if(!first){first={item,tile,index};return;}
    checking=true;
    const previous=first,before=state.correct,version=playerRevision;
    const sameSide=previous.item.side===item.side;
    const left=previous.item.side==='prompt'||sameSide?previous.item:item;
    const right=left===item?previous.item:item;
    try{
     const result=await playCall('answer',{position:state.position,left:left.card.id,right:right.card.id,same_side:sameSide});
     if(!result||!board.isConnected)return;
     state=result;
     const found=state.correct>before;
     status.textContent=found?'Para znaleziona!':'Spróbuj zapamiętać te karty.';
     if(!state.finished_at&&!found){
      await new Promise(resolve=>setTimeout(resolve,900));
      if(!board.isConnected||version!==playerRevision)return;
      show(previous.tile,previous.item,false,previous.index);
      show(tile,item,false,index);
      first=null;
      checking=false;
      return;
     }
     renderMatch();
     player?.querySelector('.hw-memory-board button:not(:disabled)')?.focus({preventScroll:true});
    }catch(error){
     if(!board.isConnected)return;
     status.textContent=error.message;
     show(previous.tile,previous.item,false,previous.index);
     show(tile,item,false,index);
     first=null;
     checking=false;
    }
   });
   const found=solved.has(item.card.id);
   tile.classList.toggle('hw-memory-found',found);
   tile.disabled=found;
   show(tile,item,found,index);
   board.append(tile);
  });
  body.append(board,status);
 }
 function fallingProgress(){
  const score=state.correct+' poprawnych · '+state.position+' słówek';
  if(state.goal==='correct')return score+' · Cel: '+state.goal_value+' poprawnych';
  if(state.goal==='questions')return score+' / '+state.goal_value;
  const seconds=Math.max(0,state.goal_value-state.active_seconds);
  return score+' · Pozostało '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 }
 function renderFallingQuestion(body){
  const current=player,question=state.question,position=state.position;
  const stage=n('div',undefined,'hw-falling-stage'),prompt=n('h3',question.prompt,'fall-word');
  const clock=n('progress'),answers=n('div',undefined,'hw-falling-answers'),line=n('div',undefined,'hw-falling-line'),feedback=statusNode();
  const duration=Math.max(5000,12000-Math.floor(state.correct/3)*900);
  clock.max=duration;clock.value=duration;clock.setAttribute('aria-label','Pozostały czas na odpowiedź');
  answers.style.setProperty('--fall-columns',question.options.length);
  const cards=question.options.map((label,index)=>{
   const card=n('button',(index+1)+'. '+label,'fall-answer hw-quiz-option');card.type='button';
   card.onclick=()=>void submit(performance.now()-started>=duration?null:index);
   answers.append(card);return card;
  });
  stage.append(prompt,clock,answers,line);body.append(stage,feedback);
  let frame,started=performance.now(),pending=false;
  function tick(now){
   if(!stage.isConnected||current!==player||waitingNext)return;
   const elapsed=now-started;
   const travel=Math.max(0,answers.clientHeight-(cards[0]?.offsetHeight||0));
   answers.style.setProperty('--hw-fall-distance',travel*Math.min(1,elapsed/(duration-2000))+'px');
   clock.value=Math.max(0,duration-elapsed);
   if(elapsed>=duration&&!busy)void submit(null);
   else frame=requestAnimationFrame(tick);
  }
  async function submit(choice){
   if(pending||waitingNext||!stage.isConnected)return;
   if(busy){frame=requestAnimationFrame(tick);return;}
   pending=true;cancelAnimationFrame(frame);cards.forEach(card=>card.disabled=true);
   try{
    const next=await playCall('answer',{position,...(choice===null?{timeout:true}:{choice})});
    if(!next||current!==player||!stage.isConnected)return;
    state=next;storeAttempt();
    if(next.position===position){renderQuestion();return;}
    waitingNext=true;
    cards.forEach((card,index)=>{
     const correct=question.options[index]===next.feedback?.solution;
     card.classList.toggle('correct',correct);
     card.classList.toggle('incorrect',!correct&&index===choice);
     card.style.pointerEvents='none';
    });
    feedback.textContent=(choice===null?'Czas minął. ':next.feedback?.correct?'Trafione! ':'Tym razem nie. ')+
      (!next.feedback?.correct?'Poprawna odpowiedź: '+next.feedback?.solution+'. ':'')+'Kliknij ekran lub naciśnij Enter, żeby przejść dalej.';
    const advance=button('Dalej',()=>{waitingNext=false;renderQuestion();});
    advance.dataset.hwNext='';feedback.after(advance);advance.focus({preventScroll:true});
    body.querySelector('.hw-game-progress').textContent=fallingProgress();
    if(next.finished_at){clearInterval(timer);playing=false;}
   }catch(error){
    feedback.textContent=error.message;
    const retry=button('Ponów zapis',()=>{retry.remove();pending=false;return submit(choice);});
    feedback.after(retry);
   }
  }
  frame=requestAnimationFrame(tick);
 }
 function renderQuestion(){if(!player||!state)return;if(usesPairBoard(state.kind)){renderMatch();return;}if(state.kind==='saper'){renderSaper();return;}if(state.kind==='dice'){renderDice();return;}const body=player.querySelector('.hw-player-body');body.replaceChildren();const progress=n('p',state.kind==='falling'?fallingProgress():state.correct+' poprawnych · '+state.position+' odpowiedzi · '+state.active_seconds+' s aktywnej gry');progress.className='hw-game-progress';body.append(progress);if(state.finished_at){playing=false;clearInterval(timer);body.append(n('h3',player.dataset.onlinePractice==='true'?'Ćwiczenie ukończone!':'Homework ukończone!'),button('Zobacz błędy i trudne słówka',()=>report(state.id,playerCode,guest)),button('Zagraj ponownie',async()=>{state=null;waitingNext=false;await startAttempt();}));return;}
  if(state.kind==='falling'){renderFallingQuestion(body);return;}
  const stage=n('div',undefined,'hw-game-stage'),card=n('div',undefined,'hw-question-card');card.append(n('p',state.question.format==='write'?'Wpisz odpowiedź':'Wybierz tłumaczenie'),n('h3',state.question.prompt));const answers=n('div',undefined,'hw-answers');stage.append(card,answers);body.append(stage);window.TooweeQuestions.remote(answers,state.question,async data=>{const before=state.position,r=await playCall('answer',{position:before,...data});if(!r)return;state=r;storeAttempt();waitingNext=true;for(const option of answers.querySelectorAll('button')){if(option.textContent===r.feedback?.solution)option.classList.add('hw-answer-correct');else if(option.textContent===r.feedback?.response)option.classList.add('hw-answer-wrong');}const feedback=n('section',undefined,'hw-feedback');feedback.append(n('strong',r.feedback?.correct?'Poprawna odpowiedź!':'Poprawna odpowiedź: '+r.feedback?.solution),button('Dalej',()=>{waitingNext=false;renderQuestion();}));feedback.querySelector('button').dataset.hwNext='';stage.append(feedback);if(player.dataset.onlinePractice==='true'&&answers.dataset.questionMode==='write'){
   const input=answers.querySelector('input'),next=feedback.querySelector('[data-hw-next]');
   input?.classList.add(r.feedback?.correct?'hw-answer-correct':'hw-answer-wrong');
   if(input?.form)window.showTooWeeWriteResult?.(input.form,input,feedback.querySelector('strong'),r.feedback?.correct,r.feedback?.solution,()=>{if(waitingNext&&next.isConnected)next.click();});
  }if(r.finished_at){feedback.append(button('Podsumowanie',()=>report(state.id,playerCode,guest)));clearInterval(timer);playing=false;}});
  if(player.dataset.onlinePractice==='true')answers.querySelector('input')?.focus();
  if(state.question.format==='quiz')for(const [i,b]of [...answers.querySelectorAll('button')].entries()){b.textContent=state.question.options[i];b.classList.add('hw-quiz-option');b.setAttribute('aria-label',String(i+1)+'. '+state.question.options[i]);}
 }
 async function startAttempt(){const name=player?.querySelector('input[name=nickname]')?.value.trim()||state?.nickname||playerName||'Uczeń';playerName=name;const r=await playCall('start',{nickname:name});if(!r)return;state=r;storeAttempt();playing=true;waitingNext=false;renderQuestion();if(r.kind==='dice')return;clearInterval(timer);timer=setInterval(async()=>{if(!playing||busy||!state||(!active()&&!usesPairBoard(state.kind))||waitingNext)return;try{const next=await playCall('pulse');if(!next||!player)return;state=next;if(next.finished_at&&!waitingNext)renderQuestion();const label=player.querySelector('.hw-player-body>p');if(label&&usesPairBoard(state.kind))label.textContent=matchProgress();else if(label&&state.kind==='falling')label.textContent=fallingProgress();else if(label&&state.kind!=='saper')label.textContent=state.correct+' poprawnych · '+state.position+' odpowiedzi · '+state.active_seconds+' s aktywnej gry';}catch(e){if(/wygasł/.test(e.message))expired(e.message);else{const out=player.querySelector('[data-hw-status]');if(out)out.textContent='Połączenie przerwane. Postęp jest zapisany. '+e.message;}}},usesPairBoard(r.kind)&&r.goal==='time'?1000:5000);}
 async function openPlayer(code,nickname,online=false){if(!/^[a-f0-9]{64}$/.test(code||''))return;if(player){stopDice();player.close();}playerRevision++;playerName='';playerCode=code;guest=token(code);state=null;waitingNext=false;player=dialog(online?'Gra online':'Homework',true);player.dataset.onlinePractice=String(online);player.classList.add('hw-game-play');const current=player;current.addEventListener('click',e=>{if(!waitingNext||!current.open||current!==[...document.querySelectorAll('dialog[open]')].at(-1)||e.target.closest('header,button,input,textarea,select,a')||window.getSelection()?.toString())return;const next=current.querySelector('[data-hw-next]');if(next){e.preventDefault();e.stopPropagation();next.click();}},{capture:true});player.append(statusNode());try{const info=await rpc('info',{code});if(player!==current)return;current.dataset.kind=info.kind||'quiz';const header=current.querySelector('header'),heading=header.querySelector('h2'),icon=n('img');icon.src=window.TooweeGameCards.iconFor(info.kind||'quiz');if(info.kind==='saper'){current.dataset.dismissible='false';current.querySelector(':scope>.tw-dialog-x')?.remove();}icon.alt='';heading.textContent=info.kind==='dice'?'Magic Dice':info.kind==='saper'?'Saper':info.kind==='write'?'Wpisz słówko':(usesPairBoard(info.kind)||info.kind==='falling')?names[info.kind]:'Wybierz tłumaczenie';header.prepend(icon);const help=button('Jak grać?',()=>{if(info.kind==='dice'){window.TooweeMagicDice.showHelp();return;}const d=dialog('Jak grać?');d.append(n('p',info.kind==='falling'?'Wybierz kartę z tłumaczeniem. Po odpowiedzi lub upływie czasu kliknij planszę, aby przejść dalej.':info.kind==='memory'?'Odkrywaj po dwie karty. Znajdź słówko i jego odpowiednik.':info.kind==='match'?'Wybierz słówko z jednej kolumny i jego odpowiednik z drugiej. Dopasowane pary znikają z planszy.':info.kind==='saper'?'Wybierz pole, odpowiedz na pytanie, a potem zobacz, czy pod polem jest bomba. Komputer losuje następne wolne pole. Wygrywa gracz z mniejszą liczbą bomb. Poprawność odpowiedzi nie wpływa na ukryte pola.':info.kind==='write'&&online?'Wpisz odpowiedź i zatwierdź. Po sprawdzeniu ćwiczenie samo przejdzie dalej.':info.kind==='write'?'Wpisz odpowiedź i zatwierdź. Po sprawdzeniu kliknij dowolne miejsce ekranu, aby przejść dalej.':'Wybierz właściwe tłumaczenie. Możesz używać klawiszy 1–4. Po sprawdzeniu kliknij dowolne miejsce ekranu lub naciśnij Enter, aby przejść dalej.'));});header.insertBefore(help,header.lastElementChild);window.TooWeeGameUI?.GameExit(header.lastElementChild);const description=n('div',undefined,'hw-game-description');description.append(n('strong',info.title));if(usesPairBoard(info.kind))description.append(n('p',(info.goal==='time'?'Limit czasu · '+info.goal_value/60+' min':'Liczba słówek · '+info.goal_value)+(!online?' · Termin: '+pretty(info.deadline):'')));else if(!online||info.kind==='quiz'||info.kind==='falling')description.append(n('p',goals[info.goal]+(info.goal==='game'?'':': '+(info.goal==='time'?info.goal_value/60+' min':info.goal_value))+(online?'':' · Termin: '+pretty(info.deadline))));player.append(description);const body=n('section',undefined,'hw-player-body');player.append(body);if(info.expired){expired('Link do pracy domowej wygasł.');return;}
  const form=n('form'),name=field(form,'Twoje imię',n('input'));name.name='nickname';name.required=true;name.maxLength=50;name.autocomplete='given-name';const go=n('button','Rozpocznij / kontynuuj');go.type='submit';const privacyNotice=n('p','Prowadzący otrzyma nazwę uczestnika, odpowiedzi i wynik. Możesz użyć pseudonimu. ','toowee-legal-note');const privacyLink=n('a','Prywatność w grach');privacyLink.href='prywatnosc.html#gry';privacyLink.target='_blank';privacyLink.rel='noopener';privacyNotice.append(privacyLink);form.append(privacyNotice,go);body.append(form,n('p','Wróć na tej samej przeglądarce, aby kontynuować jako gość. Zaloguj się, aby wyniki były dostępne na Twoim koncie.'));form.onsubmit=async e=>{e.preventDefault();if(!form.reportValidity())return;go.disabled=true;try{await startAttempt();}catch(error){current.querySelector('[data-hw-status]').textContent=error.message;}finally{go.disabled=false;}};
  if(nickname){name.value=nickname;form.requestSubmit();}
  if(!account?.userId)body.append(button('Zaloguj się',()=>{player.close();document.getElementById('authLoginTab').click();document.getElementById('loginEmail').focus();}));
 }catch(error){current.querySelector('[data-hw-status]').textContent=error.message;}}
 window.joinHomeworkByCode=openPlayer;
 window.openHomeworkHistory=()=>loadHistory();
 window.addEventListener('toowee-homework-open',()=>void loadHistory());
 document.addEventListener('keydown',e=>{if(!player?.open||e.isComposing||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,textarea,select'))return;const next=waitingNext&&e.key==='Enter'?player.querySelector('[data-hw-next]'):null;const option=!waitingNext&&/^[1-4]$/.test(e.key)?player.querySelectorAll('.hw-quiz-option')[Number(e.key)-1]:null;if(next||option){e.preventDefault();(next||option).click();}});
 for(const event of ['pointerdown','keydown','touchstart'])document.addEventListener(event,()=>lastActivity=Date.now(),{passive:true});
 window.addEventListener('toowee-account',async e=>{epoch++;account=e.detail;clearInterval(timer);document.querySelectorAll('.hw-dialog').forEach(d=>d.close());state=null;busy=false;
  const code=new URL(location.href).searchParams.get('homework');if(/^[a-f0-9]{64}$/.test(code||'')){if(account?.userId){try{const id=localStorage.getItem('toowee-hw-last:'+code);if(id)await rpc('claim',{attempt_id:id,guest_token:token(code)});}catch{}}void openPlayer(code,undefined,new URL(location.href).searchParams.get('tryb')==='online');}
 });
 window.addEventListener('toowee-profile',()=>{const menu=document.querySelector('#studentSidebar nav');if(menu&&!menu.querySelector('[data-homework-menu]')){const b=button('Homework',()=>loadHistory());b.dataset.homeworkMenu='';menu.append(b);}});
})();

