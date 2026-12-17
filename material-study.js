'use strict';
(()=>{
 let session=0,keyHandler=null,expanded=false;
 const dialog=document.createElement('dialog');dialog.id='materialStudyDialog';dialog.className='material-study';dialog.setAttribute('aria-labelledby','materialStudyTitle');document.body.append(dialog);
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const button=(text,fn,cls)=>{const b=node('button',text,cls);b.type='button';b.onclick=fn;return b;};
 function studyOptions(namespace,items,keyFor){
  const key='toowee-study-options:'+JSON.stringify([window.tooweeAccount?.userId||'guest',namespace]);
  let saved;
  try{saved=JSON.parse(localStorage.getItem(key));}catch{}
  const hard=new Set(Array.isArray(saved?.hard)?saved.hard:[]);
  let images=saved?.images===true,onlyHard=false;
  const isHard=item=>hard.has(keyFor(item));
  const persist=()=>{try{localStorage.setItem(key,JSON.stringify({hard:[...hard],images}));}catch{}};
  return {
   items:()=>onlyHard?items.filter(isHard):items,
   controls(onFilter,onImages){
    const row=node('div',undefined,'tw-study-options');
    const tabs=node('div',undefined,'tw-study-filter');
    const all=button('Wszystkie',()=>select(false));
    const difficult=button('',()=>select(true));
    function select(value){if(value===onlyHard)return;onlyHard=value;onFilter();}
    all.setAttribute('aria-pressed',String(!onlyHard));
    difficult.setAttribute('aria-pressed',String(onlyHard));
    row.updateCount=()=>{difficult.textContent='Tylko trudne ('+items.filter(isHard).length+')';};
    row.updateCount();
    tabs.append(all,difficult);
    const toggle=button('',()=>{images=!images;persist();sync();});
    function sync(){
     toggle.setAttribute('aria-checked',String(images));
     onImages(images);
    }
    toggle.className='tw-study-image-switch';
    toggle.setAttribute('role','switch');
    toggle.append(node('span','Obrazek'),node('span',undefined,'tw-study-switch-track'));
    sync();
    row.append(tabs,toggle);
    return row;
   },
   star(item,onChange){
    const star=button('',()=>{
     const id=keyFor(item);
     if(hard.has(id))hard.delete(id);else hard.add(id);
     persist();
     sync();
     onChange(onlyHard&&!isHard(item));
    },'tw-study-star');
    function sync(){
     star.textContent=isHard(item)?'★':'☆';
     star.setAttribute('aria-label','Trudne słowo');
     star.setAttribute('aria-pressed',String(isHard(item)));
    }
    sync();
    return star;
   }
  };
 }
 window.TooWeeStudyOptions=studyOptions;
 window.showTooWeeWriteResult=(form,input,feedback,correct,solution,advance)=>{
  const result=correct?'correct':'incorrect';
  form.dataset.writeResult=result;
  feedback.classList.add('tw-write-feedback');
  feedback.dataset.writeResult=result;
  feedback.id='twWriteFeedback';
  feedback.textContent=correct?'✓ Dobrze!':'✕ Poprawna odpowiedź: '+solution;
  input.setAttribute('aria-describedby',feedback.id);
  if(!correct)input.setAttribute('aria-invalid','true');
  window.setTimeout(()=>{
   if(form.isConnected&&form.closest('dialog')?.open)advance();
  },correct?1000:3000);
 };
 const close=()=>{session++;keyHandler=null;expanded=false;dialog.classList.remove('is-fullscreen');if(document.fullscreenElement===dialog)document.exitFullscreen?.().catch(()=>{});dialog.close?.();dialog.removeAttribute('open');dialog.replaceChildren();};
 const normalize=s=>String(s||'').normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g,' ');
 const shuffle=items=>{const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
 window.openMaterialStudy=async(kind,id,loadContext)=>{
  const token=++session;keyHandler=null;dialog.replaceChildren(node('p','Wczytuję słówka…'),button('×',close,'material-study-close'));window.TooWeeGameUI.openPage(dialog);
  try{
   const context=await (loadContext?loadContext():window.getMaterialStudyContext(kind,id));if(token!==session)return;
   const allWords=context.words.filter(w=>w.word?.trim()&&w.translation?.trim());
   const options=studyOptions('vocabulary',allWords,w=>JSON.stringify([w.id||w.word,w.id?'':w.translation,context.lang]));
   let index=0,mode='Fiszki',reverse=false,imagePlacement='target';
   const code={Japanese:'JP',English:'EN',Spanish:'ES'}[context.lang]||'JP';
   const foreign=w=>w.word+(w.reading?' · '+w.reading:'');
   const prompt=w=>reverse?w.translation:foreign(w),answer=w=>reverse?foreign(w):w.translation;
   function render(){
    keyHandler=null;const write=mode==='Wpisz słowo';
    const words=write?options.items():allWords;if(!write)delete dialog.dataset.studyImages;index=Math.min(index,Math.max(0,words.length-1));const title=node('h2','Ucz się · '+context.name);title.id='materialStudyTitle';const header=node('header',undefined,'material-study-header'),tools=node('div',undefined,'material-study-tools');const exit=button('×',close,'material-study-close');exit.setAttribute('aria-label','Zamknij naukę');const full=button(expanded?'⤢ Zmniejsz':'⤢ Pełny ekran',async()=>{expanded=!expanded;dialog.classList.toggle('is-fullscreen',expanded);if(expanded){try{await dialog.requestFullscreen?.();}catch{}}else if(document.fullscreenElement===dialog)await document.exitFullscreen?.();full.textContent=expanded?'⤢ Zmniejsz':'⤢ Pełny ekran';full.setAttribute('aria-pressed',String(expanded));});full.setAttribute('aria-pressed',String(expanded));tools.append(full,exit);header.append(title,tools);dialog.replaceChildren(header);
    const bar=node('div',undefined,'material-study-bar'),modes=node('div',undefined,'material-study-modes');for(const name of ['Fiszki','Wpisz słowo','Quiz']){const b=button(name,()=>{if(mode===name)return;index=Math.max(0,(name==='Wpisz słowo'?options.items():allWords).indexOf(words[index]));mode=name;render();});b.setAttribute('aria-pressed',String(mode===name));modes.append(b);}const direction=node('select');direction.setAttribute('aria-label','Kierunek nauki');const target=({Polish:'PL',English:'EN',Japanese:'JP',Spanish:'ES'})[window.TooWeeTools?.wordTarget(words[index]||{})||'Polish'];direction.add(new Option(code+' → '+target,'forward'));direction.add(new Option(target+' → '+code,'reverse'));direction.value=reverse?'reverse':'forward';direction.onchange=()=>{reverse=direction.value==='reverse';render();};bar.append(modes,direction);
    if(!write){const imageSide=node('select');imageSide.id='materialImageSide';imageSide.setAttribute('aria-label','Obraz w nauce');for(const [v,label]of [['target','Obraz przy słowie'],['translation','Obraz przy tłumaczeniu'],['none','Bez obrazu']])imageSide.add(new Option(label,v));imageSide.value=imagePlacement;imageSide.onchange=()=>{imagePlacement=imageSide.value;render();};bar.append(imageSide);}
    dialog.append(bar);
    const filters=write?options.controls(()=>{index=0;render();},on=>{dialog.dataset.studyImages=String(on);}):null;
    if(filters)dialog.append(filters);
    if(!words.length){dialog.append(node('p',allWords.length?'Nie masz tu jeszcze oznaczonych trudnych słów.':'Brak słówek do nauki.'));return;}
    const word=words[index],area=node('section',undefined,'material-study-exercise'),count=node('p',(index+1)+' / '+words.length,'material-study-count'),feedback=node('p','', 'material-study-feedback');feedback.setAttribute('role','status');const card=mode==='Fiszki'?button(prompt(word),()=>flip(),'material-study-card'):node('div',prompt(word),'material-study-card');if(write){
    const stack=node('div',undefined,'tw-study-stack'),meta=node('div',undefined,'tw-study-card-meta');
    const progress=node('progress');progress.max=words.length;progress.value=index+1;progress.setAttribute('aria-label','Postęp');
    meta.append(node('strong',mode),progress,count,options.star(word,removed=>{if(removed)render();else filters.updateCount();}));
    stack.append(meta,card);
    area.append(stack);window.TooWeeTools?.renderImage?.(card,word,{column:false});}
    else{area.append(count,card);window.TooWeeTools?.renderForSide?.(card,word,reverse?'translation':'target','material');}const response=node('div',undefined,'material-study-response');let flipped=false,checked=false,input,choices;
    function flip(){flipped=!flipped;card.textContent=flipped?answer(word):prompt(word);window.TooWeeTools?.renderForSide?.(card,word,(flipped!==reverse)?'translation':'target','material');card.setAttribute('aria-label',(flipped?'Odpowiedź: ':'Słowo: ')+card.textContent);}
    if(mode==='Fiszki')response.append(node('p','Spacja / Enter / ↑ / ↓ — odwróć fiszkę','material-study-hint'));
    if(mode==='Wpisz słowo'){const form=node('form',undefined,'material-study-write'),label=node('label','Wpisz słowo');input=node('input');input.autocomplete='off';input.required=true;input.setAttribute('aria-label','Wpisz słowo');input.placeholder='Twoja odpowiedź…';label.append(input);const submit=node('button','Sprawdź');submit.type='submit';form.append(label,submit);form.onsubmit=e=>{e.preventDefault();if(checked){move(1);return;}const accepted=reverse?[word.word,word.reading]:[word.translation];const correct=accepted.filter(Boolean).map(normalize).includes(normalize(input.value));checked=true;window.showTooWeeWriteResult(form,input,feedback,correct,answer(word),()=>move(1));input.readOnly=true;submit.textContent='Następne →';input.focus();};response.append(form);}
    if(mode==='Quiz'){const unique=[...new Map(allWords.map(w=>[normalize(reverse?w.word:w.translation),w])).values()];choices=node('div',undefined,'material-study-answers');if(unique.length<2){response.append(node('p','Quiz wymaga co najmniej dwóch różnych tłumaczeń. Wybierz fiszki lub wpisywanie słowa.'));}else{const options=shuffle([word,...shuffle(unique.filter(w=>normalize(reverse?w.word:w.translation)!==normalize(reverse?word.word:word.translation))).slice(0,3)]);for(let i=0;i<4;i++){const option=options[i],b=button('',()=>{if(checked||!option)return;checked=true;const correct=normalize(reverse?option.word:option.translation)===normalize(reverse?word.word:word.translation);feedback.textContent=correct?'Dobrze!':'Poprawna odpowiedź: '+answer(word);feedback.dataset.result=correct?'correct':'incorrect';window.TooWeeTools?.renderForSide?.(feedback,word,reverse?'target':'translation','material');for(const child of choices.children){child.disabled=true;if(child.dataset.correct==='true')child.dataset.result='correct';}if(!correct)b.dataset.result='incorrect';});b.append(node('span','ABCD'[i],'material-study-letter'),node('span',option?answer(option):'—'));b.dataset.correct=String(!!option&&normalize(reverse?option.word:option.translation)===normalize(reverse?word.word:word.translation));b.disabled=!option;choices.append(b);}response.append(choices);}}
    function move(delta){index=(index+words.length+delta)%words.length;render();}
    area.append(response,feedback);const navigation=node('footer',undefined,'material-study-navigation');navigation.append(button('← Poprzednie',()=>move(-1)),node('small',mode==='Quiz'?'A–D / 1–4 — odpowiedź · ← → — zmiana słowa':'← → — zmiana słowa'),button('Następne →',()=>move(1)));dialog.append(area,navigation);
    input?.focus();
    keyHandler=e=>{if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;const editing=/INPUT|TEXTAREA|SELECT/.test(e.target.tagName);if(editing)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?-1:1);}else if(mode==='Fiszki'&&[' ','Enter','ArrowUp','ArrowDown'].includes(e.key)){if(e.target.closest?.('button')&&e.target!==card&&['Enter',' '].includes(e.key))return;e.preventDefault();flip();}else if(mode==='Quiz'&&/^[a-d1-4]$/i.test(e.key)){e.preventDefault();const n=/[1-4]/.test(e.key)?Number(e.key)-1:e.key.toLowerCase().charCodeAt(0)-97;choices?.children[n]?.click();}};
   }render();
  }catch(e){if(token===session)dialog.replaceChildren(node('p','Nie udało się wczytać słówek: '+e.message),button('×',close,'material-study-close'));}
 };
 dialog.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.repeat&&!e.isComposing){e.preventDefault();return;}keyHandler?.(e);});dialog.addEventListener('cancel',e=>{e.preventDefault();close();});window.addEventListener('toowee-account',close);
})();
