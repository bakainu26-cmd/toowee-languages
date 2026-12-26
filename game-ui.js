'use strict';
// Presentation adapters: retain existing DOM nodes, handlers, room protocols and scoring.
(()=>{
 const mark=(node,cls)=>{if(node)node.classList.add(cls);return node;};
 function GameControls(node){if(!node)return;mark(node,'tw-game-controls');if(!node.hasAttribute('role'))node.setAttribute('role','group');if(!node.hasAttribute('aria-label'))node.setAttribute('aria-label','Sterowanie grą');}
 function showHelp(kind){
 const instructions={dice:'Odpowiadaj na pytania i układaj kostki na planszy zgodnie z zasadami pól. Szczegółowe cele i punktacja pozostają widoczne w grze.',sophie:'Odpowiadaj na pytania i wybieraj saszetki. Efekty saszetek i ranking rozlicza gra; pytania zmieniają się zgodnie z ustawieniami pokoju.',collections:'Odpowiadaj na pytania, dobieraj zabawki ze wspólnych koszyków i układaj kolekcje. Poprawne odpowiedzi określają możliwość dobrania.',match:'Łącz słówka z pasującymi tłumaczeniami.',memory:'Odkrywaj po dwie karty i szukaj pasujących par.',quiz:'Wybierz poprawną odpowiedź.',write:'Wpisz odpowiedź. Enter sprawdza ją, a kolejny Enter przechodzi dalej.',escape:'Rozwiązuj pytania i zagadki kolejnych pomieszczeń.',falling:'Wybierz płatek z tłumaczeniem. Na ostatnie dwie sekundy karty zatrzymują się na dole. W rundach pomylone słówko wraca raz do powtórki.',sbh:'Odkrywaj pola. Serduszko dodaje życie, bomba je zabiera, a miecz pozwala wskazać przeciwnika.'};
 const dialog=document.createElement('dialog');dialog.className='tw-game-help-dialog tw-game-ui';const title=document.createElement('h2');title.textContent='Jak grać?';const text=document.createElement('p');text.textContent=instructions[kind]||'Postępuj zgodnie z instrukcjami i celami widocznymi w grze.';const close=document.createElement('button');close.type='button';close.textContent='Wróć do gry';close.onclick=()=>dialog.close();dialog.append(title,text,close);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
 }
 function GameExit(button){
  mark(button,'tw-game-exit');
  button.setAttribute('aria-label','Wyjdź z gry');
  button.title='Wyjdź z gry';
  return button;
 }
 function appendExit(controls,action){
  if(!controls||controls.querySelector('.tw-game-exit'))return;
  const exit=document.createElement('button');
  exit.type='button';exit.textContent='×';exit.onclick=action;
  controls.append(GameExit(exit));
 }
 function GameHeader(node){if(!node)return;mark(node,'tw-game-header');mark(node.querySelector('h1,h2,h3,strong'),'tw-game-title');let controls=node.querySelector('.activity-header-actions,.tw-online-actions,.controls,.tw-game-controls');
 if(!controls){controls=document.createElement('div');node.append(controls);}GameControls(controls);
 for(const action of [...node.children].filter(e=>e.tagName==='BUTTON'&&(!/^←|^Wróć/.test(e.textContent.trim())||e.id==='sophieBack')))controls.append(action);
 if(![...node.querySelectorAll('button')].some(b=>/Jak grać/.test(b.textContent))){const help=document.createElement('button');help.type='button';help.textContent='Jak grać?';help.dataset.gameUiHelp='';help.onclick=()=>showHelp(node.closest('[data-game-ui-kind]')?.dataset.gameUiKind);controls.prepend(help);}
 const buttons=[...node.querySelectorAll('button')];
 const exit=buttons.find(b=>/^(Wyjdź|×)$/.test(b.textContent.trim()));
 if(exit)GameExit(exit);
 else {
  const back=buttons.find(b=>/^(←|Wróć)/.test(b.textContent.trim()));
  const end=buttons.find(b=>/^(Zakończ|Zamknij)(?: teraz| grę)?$/.test(b.textContent.trim()));
  if(back)appendExit(controls,()=>back.click());
  else if(end)GameExit(end);
 }
 }
 function GameFeedback(node){if(!node)return;mark(node,'tw-game-feedback');if(!node.hasAttribute('role'))node.setAttribute('role','status');if(!node.hasAttribute('aria-live'))node.setAttribute('aria-live','polite');}
 function GameLayout(root,o={}){if(!root)return;mark(root,'tw-game-ui');if(o.kind)root.dataset.gameUiKind=o.kind;if(o.phase){const began=o.phase==='playing'&&o.role==='host'&&root.dataset.gameUiSortPhase!=='playing';root.dataset.gameUiSortPhase=o.phase;root.dataset.gamePhase=o.phase;if(began)window.recordTooWeeGamePlayed?.(o.kind);if(o.phase!=='results'){for(const node of [root,...root.querySelectorAll('.tw-game-results')]){node.classList.remove('tw-game-results');if(node.dataset.gameResultsLabel==='true'){node.removeAttribute('aria-label');delete node.dataset.gameResultsLabel;}}}}if(o.role)root.dataset.gameRole=o.role;if(o.viewport){mark(root,'tw-game-viewport');if(root.tagName==='DIALOG')root.dataset.dialogLayout='viewport';}GameHeader(o.header);mark(o.body,'tw-game-body');mark(o.footer,'tw-game-footer');GameControls(o.footer);GameFeedback(o.feedback);return root;}
 function GameSetupLayout(root){if(!root)return;mark(root,'tw-game-ui');mark(root,'tw-game-setup');const header=root.querySelector('.toowee-setup-heading');GameHeader(header);const controls=header?.querySelector('.tw-game-controls');
 controls?.prepend(...header.querySelectorAll(':scope > button'));
 if(controls&&!controls.querySelector('.tw-game-exit')){
  const back=root.closest('#teacherGameCatalog')?.querySelector(':scope > button');
  const dialog=root.closest('dialog');
  if(back)appendExit(controls,()=>back.click());
  else if(dialog)appendExit(controls,()=>{if(dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close();});
 }const footer=root.querySelector('.toowee-setup-footer');mark(footer,'tw-game-footer');GameControls(footer?.querySelector('.toowee-setup-actions'));}
 function GameResultsScreen(root){if(!root)return;mark(root,'tw-game-results');if(!root.hasAttribute('aria-label')){root.setAttribute('aria-label','Wyniki gry');root.dataset.gameResultsLabel='true';}const heading=root.querySelector('h2,h3,h4');mark(heading,'tw-game-results-title');const kind=root.closest('[data-game-ui-kind]')?.dataset.gameUiKind;if(kind&&heading&&!heading.querySelector('img')){const icon=window.TooweeGameCards?.createIcon(kind);if(icon)heading.prepend(icon);}for(const actions of root.querySelectorAll('.actions,.controls,.magic-report-tabs'))GameControls(actions);}
 function GameWaitingRoom(root,o={}){GameLayout(root,{kind:o.kind,role:o.host?'host':'player',phase:o.active?'playing':'waiting',header:root.querySelector('.tw-online-header'),body:root.querySelector('.tw-online-body'),footer:root.querySelector('.tw-online-footer')});GameFeedback(root.querySelector('.tw-online-feedback'));}
 function openPage(root){
  if(root.open)return;
  root.dataset.gamePage='';
  root.dataset.dialogLayout='viewport';
  document.body.append(root);
  if(root.show)root.show();
  else root.setAttribute('open','');
  const heading=root.querySelector('h1,h2,h3');
  if(heading)heading.tabIndex=-1;
  (heading||root.querySelector('button,input'))?.focus({preventScroll:true});
 }
 document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.defaultPrevented)return;
  const open=[...document.querySelectorAll('dialog[open]')].at(-1);
  if(!open?.matches('[data-game-page]'))return;
  event.preventDefault();
  if(open.dispatchEvent(new Event('cancel',{cancelable:true})))open.close();
 });
 window.TooWeeGameUI=Object.freeze({GameLayout,GameHeader,GameControls,GameExit,GameFeedback,GameSetupLayout,GameWaitingRoom,GameResultsScreen,openPage});
 // Standalone pages do not load the main portal's activity-focus controller.
 function standalone(){const main=document.querySelector('body[data-magic-player] main');if(main){GameLayout(main,{kind:'dice',phase:'setup',role:'player',viewport:true,header:main.querySelector('h1'),feedback:document.getElementById('notice')});const controls=main.querySelector('h1 .tw-game-controls');if(controls){const exit=document.createElement('button');exit.type='button';exit.textContent='Wyjdź';exit.onclick=()=>window.location.assign('./');controls.append(GameExit(exit));}}}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',standalone,{once:true});else standalone();
})();