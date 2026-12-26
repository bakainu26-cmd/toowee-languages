'use strict';
(() => {
  const node = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  const button = (text, click) => {
    const control = node('button', text);
    control.type = 'button';
    control.onclick = click;
    return control;
  };
  const field = (parent, label, control) => {
    const wrapper = node('label', label);
    wrapper.append(control);
    parent.append(wrapper);
    return control;
  };
  const normalize = word => word.trim().replace(/\s+/g, ' ').toLowerCase();
  const instructions = 'Rysujący wybiera jedno z trzech haseł. Pozostali wpisują odpowiedzi na czacie lub zgadują na głos. Pierwsza poprawna odpowiedź daje punkt i kończy rundę.';
  const colors = ['#151515','#ffffff','#808080','#8b572a','#de252d','#ff861c','#ffcf29','#23a253','#43c4dc','#3074db','#242b71','#884bb7','#e978a5','#e9c9a9'];
  const dialog = node('dialog', undefined, 'pictionary-dialog');
  dialog.setAttribute('aria-label', 'Pictionary');
  document.body.append(dialog);
  let account, state, classroom, interval, session = 0, readPending = false, busy = false, status, timer, canvas, pen, pendingStroke, queue = [], sceneKey = '';
  let strokeRequest;
  let ink = colors[0], erasing = false, thickness = 5, paintFrame = 0;
  const open = () => { if (!dialog.open){if(window.TooWeeGameUI?.openPage)window.TooWeeGameUI.openPage(dialog);else dialog.showModal();} };
  function reset() {
    session++;
    clearInterval(interval);
    cancelAnimationFrame(paintFrame);
    paintFrame = 0;
    state = classroom = canvas = pen = pendingStroke = null;
    queue = [];
    readPending = busy = false;
    strokeRequest = null;
    sceneKey = '';
    dialog.replaceChildren();
    dialog.classList.remove('tw-online','pictionary-play','pictionary-join-screen','tw-game-join');
    delete dialog._lobby;
    delete dialog.dataset.dialogLayout;
    delete dialog.dataset.dismissible;
    dialog.removeAttribute('style');
  }
  dialog.addEventListener('close', () => { if (!dialog.open) reset(); });
  window.addEventListener('toowee-account', event => {
    if (dialog.open) dialog.close();
    reset();
    account = event.detail;
    const code = new URLSearchParams(location.search).get('pictionary');
    if (/^P[0-9A-F]{8}$/i.test(code || '')) joinScreen(code.toUpperCase());
  });
  const secondsLeft = () => state?.deadline ? Math.max(0, Math.ceil((Date.parse(state.deadline)-Date.now())/1000)) : 0;
  const drawer = () => state.players.find(player=>player.id===state.drawer);
  function guestToken(code) {
    const key = 'toowee-pictionary:' + code;
    let previous;
    try { previous = localStorage.getItem(key); } catch {}
    if (/^[a-f0-9]{64}$/.test(previous || '')) return previous;
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const value = Array.from(bytes, n=>n.toString(16).padStart(2,'0')).join('');
    try { localStorage.setItem(key,value); } catch {}
    return value;
  }
  const tokens = new Map();
  async function rpc(action, payload) {
    if (!account?.client) throw Error('Połączenie z TooWee jest jeszcze wczytywane.');
    if (payload.code && !account.userId) {
      if (!tokens.has(payload.code)) tokens.set(payload.code,guestToken(payload.code));
      payload = {...payload,token:tokens.get(payload.code)};
    }
    const result = await account.client.rpc('toowee_pictionary',{action,payload});
    if (result.error) {
      if (result.error.code==='PGRST202') throw Error('Pokój online wymaga jednorazowej konfiguracji bazy.');
      throw Error(result.error.message);
    }
    return result.data;
  }
  const onlineWordLimit=500;
  function sample(words, limit=3) {
    const pool = [...words];
    for (let index=pool.length-1;index>0;index--) {
      const pick = Math.floor(Math.random()*(index+1));
      [pool[pick],pool[index]]=[pool[index],pool[pick]];
    }
    return pool.slice(0,limit);
  }
  function startClassroom(words, names, rounds, seconds) {
    reset();
    classroom = {words, used:new Set()};
    const players=names.map((name,index)=>({id:String(index),name,points:0}));
    state={players,seconds,total:Math.min(names.length*rounds,words.length),turn:0,host:true};
    nextClassroom();
    watch();
    open();
  }
  function classroomChoices(words, used, previous){
    const available=words.filter(word=>!used.has(word));
    const fresh=sample(available.filter(word=>!previous.includes(word)));
    return fresh.concat(sample(available.filter(word=>previous.includes(word)),3-fresh.length));
  }
  function nextClassroom() {
    if (state.turn===state.total) { state.phase='finished';state.deadline=null;return; }
    state.turn++;
    Object.assign(state,{phase:'handoff',drawer:state.players[(state.turn-1)%state.players.length].id,
      answer:null, choices:classroomChoices(classroom.words,classroom.used,state.choices||[]),strokes:[],messages:[],deadline:null});
  }
  function awardClassroom(id) {
    const player=state.players.find(item=>item.id===id && item.id!==state.drawer);
    if (!player) return;
    player.points++;
    state.messages.push({name:player.name,text:'Zdobywa punkt!'});
    state.phase='result';
    state.deadline=null;
  }
  function applyLocal(action, payload) {
    switch(action) {
      case 'ready': state.phase='choose';break;
      case 'refresh': {
        if(state.phase!=='choose')break;
        const previous=state.choices;
        const next=classroomChoices(classroom.words,classroom.used,previous);
        if(next.every(word=>previous.includes(word)))throw Error('Brak innych dostępnych haseł.');
        state.choices=next;break;
      }
      case 'choose': {
        const word=state.choices[payload.choice];
        if(state.phase!=='choose'||!word||classroom.used.has(word))break;
        classroom.used.add(word);
        state.answer=word;state.phase='draw';state.deadline=new Date(Date.now()+state.seconds*1000).toISOString();break;
      }
      case 'stroke': if(secondsLeft())state.strokes.push(payload.stroke);break;
      case 'clear': state.strokes=[];break;
      case 'award': if(state.phase==='draw')awardClassroom(payload.player);break;
      case 'skip': state.phase='result';state.deadline=null;break;
      case 'next': nextClassroom();break;
      case 'finish': state.phase='finished';state.deadline=null;break;
    }
  }
  function acceptState(next) {
    if (state && (state.turn!==next.turn || state.phase!==next.phase)) {
      pen=null;pendingStroke=null;queue=[];
    }
    state=next;
    render();
  }
  async function act(action, payload={}) {
    if (classroom) {applyLocal(action,payload);render();return;}
    const version=session;
    const next=await rpc(action,{...payload,code:state.code,turn:state.turn});
    if(version===session)acceptState(next);
  }
  async function controls(action,payload={}) {
    if(busy)return;
    const version=session;
    busy=true;
    try{await act(action,payload);}catch(error){if(version===session&&status)status.textContent=error.message;throw error;}
    finally{if(version===session)busy=false;}
  }
  async function afterStroke(action,payload) {
    const version=session, turn=state?.turn, phase=state?.phase;
    if (strokeRequest) await strokeRequest;
    if (version===session&&turn===state?.turn&&phase===state?.phase) await controls(action,payload);
  }
  function move(action,payload) {void afterStroke(action,payload).catch(()=>{});}
  async function poll() {
    updateTimer();
    if(!state||classroom||busy||readPending||state.phase==='finished')return;
    if(queue.length){
      const stroke=queue.shift();
      pendingStroke=stroke;
      const request=controls('stroke',{stroke}).catch(()=>{});
      strokeRequest=request;
      await request;
      if(strokeRequest===request)strokeRequest=null;
      if(pendingStroke===stroke){pendingStroke=null;paint();}
      return;
    }
    const version=session, before=state;
    readPending=true;
    try {
      const next=await rpc('read',{code:state.code});
      if(version===session&&!busy&&before===state)acceptState(next);
    } catch(error){if(version===session&&status)status.textContent=error.message;}
    finally{if(version===session)readPending=false;}
  }
  function watch() {clearInterval(interval);interval=setInterval(()=>void poll(),450);render();}
  async function leave() {
    if (state?.host&&!classroom&&state.phase!=='finished'){
      try{await afterStroke('finish');}catch{return;}
    }
    dialog.close();
  }
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(!busy)void leave();});
  function joinScreen(code) {
    reset();
    dialog.classList.add('tw-game-join','pictionary-join-screen');
    dialog.dataset.dialogLayout='viewport';
    dialog.dataset.dismissible='false';
    const form=node('form',undefined,'pictionary-join');
    const input=field(form,'Pseudonim',node('input'));input.required=true;input.maxLength=32;input.autocomplete='nickname';
    const submit=node('button','Dołącz');submit.type='submit';
    status=node('p');status.setAttribute('role','status');
    form.append(submit,status);
    form.onsubmit=async event=>{
      event.preventDefault();submit.disabled=true;
      try{await join(code,input.value);}catch(error){status.textContent=error.message;submit.disabled=false;}
    };
    const heading=node('div',undefined,'pictionary-join-heading');
    const title=node('h2','Pictionary');
    const close=button('×',()=>dialog.close());
    close.setAttribute('aria-label','Zamknij okno');
    heading.append(title,close);
    dialog.append(heading,node('p','Pokój '+code),form);
    open();
  }
  async function join(code,name) {
    const version=session;
    const next=await rpc('join',{code,name});
    if (version!==session) return;
    reset();state=next;watch();open();
  }
  function updateTimer() {
    if(!timer||!state)return;
    if(state.phase!=='draw'){timer.textContent=state.phase==='choose'||state.phase==='handoff'?state.seconds+' s':'—';return;}
    const left=secondsLeft();
    timer.textContent=left ? left+' s' : '0 s';
    const answer=dialog.querySelector('.pictionary-timeout-answer');
    if(answer)answer.textContent=!left?'Czas minął'+(state.answer?' · Hasło: '+state.answer:''):'';
    dialog.querySelector('.pictionary-next')?.toggleAttribute('hidden',left>0);
    const next=dialog.querySelector('.pictionary-next');
    if(next)next.textContent='Dalej bez punktu';
    dialog.querySelector('.pictionary-tools')?.querySelectorAll('button,input').forEach(control=>{control.disabled=left===0;});
    dialog.querySelector('.pictionary-guess')?.toggleAttribute('hidden',left===0);
    if(!left && canvas)canvas.dataset.writable='false';
  }
  function paint() {
    if(!canvas||!state)return;
    if(paintFrame)return;
    paintFrame=requestAnimationFrame(()=>{
      paintFrame=0;
      if(!canvas||!state)return;
      const ctx=canvas.getContext('2d');
      if(!ctx)return;
      const {width,height}=canvas;
      ctx.clearRect(0,0,width,height);
      for(const stroke of [...state.strokes,...(pendingStroke?[pendingStroke]:[]),...queue,...(pen?[pen]:[])]){
        const [first,...rest]=stroke.points;
        ctx.globalCompositeOperation=stroke.erase?'destination-out':'source-over';
        ctx.strokeStyle=stroke.color;ctx.fillStyle=stroke.color;ctx.lineWidth=stroke.width;
        ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
        if(rest.length){
          ctx.moveTo(first[0]*width,first[1]*height);
          for(const [x,y] of rest)ctx.lineTo(x*width,y*height);
          ctx.stroke();
        }else{
          ctx.arc(first[0]*width,first[1]*height,stroke.width/2,0,Math.PI*2);ctx.fill();
        }
      }
      ctx.globalCompositeOperation='source-over';
    });
  }
  function flushPen(continueStroke=false) {
    if(!pen)return;
    const stroke=pen;
    const last=stroke.points.at(-1);
    pen=continueStroke?{...stroke,points:[last]}:null;
    if(classroom){state.strokes.push(stroke);}
    else if(queue.length<30){queue.push(stroke);void poll();}
    paint();
  }
  function board(parent, isArtist, canDraw) {
    const toolbar=node('div',undefined,'pictionary-tools');
    const palette=node('div',undefined,'pictionary-palette');palette.setAttribute('role','group');palette.setAttribute('aria-label','Kolor pisaka');
    const names=['Czarny','Biały','Szary','Brązowy','Czerwony','Pomarańczowy','Żółty','Zielony','Turkusowy','Niebieski','Granatowy','Fioletowy','Różowy','Beżowy'];
    const eraser=button('',()=>{erasing=!erasing;updateTools();});
    eraser.className='pictionary-eraser';
    eraser.setAttribute('aria-label','Gumka');
    eraser.title='Gumka';
    function updateTools(){
      eraser.setAttribute('aria-pressed',String(erasing));
      for(const [index,swatch] of [...palette.children].entries()){
        swatch.setAttribute('aria-pressed',String(!erasing&&ink===colors[index]));
      }
    }
    for(const [index,color] of colors.entries()){
      const swatch=button('',()=>{ink=color;erasing=false;updateTools();});
      swatch.style.backgroundColor=color;swatch.setAttribute('aria-label',names[index]);swatch.setAttribute('aria-pressed',String(ink===color));palette.append(swatch);
    }
    const marker=node('span',undefined,'pictionary-marker-icon');
    marker.setAttribute('aria-hidden','true');
    toolbar.append(marker,palette,eraser);updateTools();
    const width=node('input');width.type='range';width.min=1;width.max=24;width.value=thickness;width.oninput=()=>{thickness=Number(width.value);};
    field(toolbar,'Grubość',width);
    toolbar.append(button('Wyczyść tablicę',()=>{if(secondsLeft()){queue=[];pen=null;move('clear');}}));
    if(isArtist){toolbar.inert=!canDraw;parent.append(toolbar);}
    canvas=node('canvas');canvas.width=960;canvas.height=600;canvas.setAttribute('aria-label','Tablica do rysowania');canvas.dataset.writable=String(canDraw&&secondsLeft()>0);
    const point=event=>{
      const bounds=canvas.getBoundingClientRect();
      return [Math.max(0,Math.min(1,(event.clientX-bounds.left)/bounds.width)),Math.max(0,Math.min(1,(event.clientY-bounds.top)/bounds.height))].map(n=>Math.round(n*10000)/10000);
    };
    if(canDraw) {
      let pointer;
      canvas.onpointerdown=event=>{
        if(pointer!==undefined||event.button!==0||!secondsLeft())return;
        pointer=event.pointerId;
        canvas.setPointerCapture(pointer);
        pen={color:ink,erase:erasing,width:erasing?Math.max(14,thickness):thickness,points:[point(event)]};
        paint();
      };
      canvas.onpointermove=event=>{
        if(!pen||event.pointerId!==pointer||!secondsLeft())return;
        pen.points.push(point(event));
        if(pen.points.length>=12)flushPen(true);
        paint();
      };
      canvas.onpointerup=canvas.onpointercancel=event=>{
        if(event.pointerId!==pointer)return;
        pointer=undefined;
        if(secondsLeft())flushPen();
        else {pen=null;paint();}
      };
    }
    parent.append(canvas);paint();
  }
  function playersSelect(parent, label) {
    const select=field(parent,label,node('select'));
    select.required=true;
    select.add(new Option('Wybierz ucznia',''));
    for(const player of state.players.filter(p=>p.id!==state.drawer))select.add(new Option(player.name,player.id));
    return select;
  }
  function refreshChat(){
    const log=dialog.querySelector('.pictionary-messages'),scores=dialog.querySelector('.pictionary-scores');
    if(log){
      const signature=JSON.stringify(state.messages);
      if(log.dataset.signature!==signature){
        log.dataset.signature=signature;
        log.replaceChildren(...state.messages.map(message=>node('li',message.name+': '+message.text)));
        log.scrollTop=log.scrollHeight;
      }
    }
    if(scores){
      const signature=JSON.stringify(state.players);
      if(scores.dataset.signature!==signature){
        scores.dataset.signature=signature;
        scores.replaceChildren(...[...state.players].sort((a,b)=>b.points-a.points).map(player=>{
          const row=node('li');
          row.append(node('span',player.name),node('strong',String(player.points)));
          return row;
        }));
      }
    }
  }
  function render() {
    if(state.phase==='lobby'){
      dialog.classList.remove('pictionary-play');
      const link=new URL(location.pathname,location.origin);link.searchParams.set('pictionary',state.code);
      window.TooWeeOnlineLobby.render(dialog,{kind:'pictionary',title:'Pictionary',code:state.code,link:link.href,
        players:state.players,me:state.me,host:state.host,mode:'Rysowanie na zmianę · '+state.seconds+' s na rundę',
        instructions,disabled:state.players.length<2,close:leave,start:state.host?()=>controls('start'):undefined});
      return;
    }
    const nextKey=[state.phase,state.turn,state.me,Boolean(classroom),state.phase==='choose'?JSON.stringify(state.choices):''].join(':');
    if(sceneKey===nextKey){refreshChat();updateTimer();paint();return;}
    sceneKey=nextKey;canvas=null;
    dialog.classList.remove('tw-online');
    dialog.classList.add('pictionary-play');
    dialog.dataset.dialogLayout='viewport';
    dialog.dataset.dismissible='false';
    dialog.removeAttribute('style');
    dialog.replaceChildren();
    const header=node('header',undefined,'pictionary-header');
    const actions=node('div',undefined,'pictionary-header-actions');
    const help=node('p',classroom?'Rysujący wybiera jedno z trzech haseł. Pozostali zgadują na głos. Rysujący przyznaje punkt za poprawną odpowiedź.':instructions,'pictionary-help');help.hidden=true;
    timer=node('strong');timer.className='pictionary-timer';
    const exit=button('×',()=>void leave());
    window.TooWeeGameUI?.GameExit(exit);
    actions.append(button('Jak grać?',()=>{help.hidden=!help.hidden;}),exit);
    const brand=node('div',undefined,'pictionary-brand');
    const icon=node('img');icon.src='assets/game-icons/pictionary.webp';icon.alt='';
    brand.append(icon,node('h2','Pictionary'));
    const round=node('div',undefined,'pictionary-round');
    round.append(node('span','Runda '+state.turn+' / '+state.total),timer);
    header.append(brand,round,actions);
    status=node('p',undefined,'pictionary-status');status.setAttribute('role','status');
    const layout=node('div',undefined,'pictionary-layout'),main=node('div',undefined,'pictionary-board'),side=node('aside',undefined,'pictionary-sidebar');
    layout.append(main,side);dialog.append(header,help,layout,status);
    const canDraw=Boolean(classroom)||Boolean(state.me&&state.me===state.drawer);
    const canAdvance=state.host||canDraw;
    const stage=node('div',undefined,'pictionary-stage');
    main.append(stage);
    const phase=state.phase;
    stage.classList.toggle('pictionary-centered',!['draw','result'].includes(phase));
    if(phase==='handoff'){
      stage.append(node('h3','Przekaż urządzenie: '+drawer().name),node('p','Po przekazaniu urządzenia rysujący może odsłonić swoje trzy hasła.'),button('Mam urządzenie · pokaż słowa',()=>move('ready')));
    }else if(phase==='choose'){
      stage.append(node('h3',canDraw?'Wybierz hasło do narysowania':drawer().name+' wybiera hasło'));
      if(canDraw){
        const choices=node('div',undefined,'pictionary-choices');
        state.choices.forEach((word,choice)=>{
          const card=button('',()=>move('choose',{choice}));
          const length=[...word].reduce((count,character)=>count+(/[\u3000-\u9fff]/u.test(character)?1:0.65),0);
          card.style.setProperty('--word-length',Math.max(1,length));
          card.append(node('span',word));
          choices.append(card);
        });
        stage.append(choices,button('Losuj inne hasła',()=>move('refresh')));
      }
    }else if(phase==='finished'){
      stage.append(node('h3','Koniec gry'));
    }else{
      stage.append(node('h3',phase==='result'?'Hasło: '+(state.answer||'runda pominięta'):'Rysuje '+drawer().name));
      stage.append(node('p',undefined,'pictionary-timeout-answer'));
      if(canDraw&&!classroom)stage.append(node('p',phase==='draw'?'Twoje hasło: '+state.answer:'','pictionary-secret'));
      board(stage,canDraw,canDraw&&phase==='draw');
    }
    const footer=node('div',undefined,'pictionary-board-actions');
    if(canAdvance&&['draw','result'].includes(phase)){
      const next=button('Następna runda',()=>move('next'));next.className='pictionary-next';footer.append(next);
    }
    if(canAdvance&&['choose','draw'].includes(phase))footer.append(button('Pomiń rundę',()=>move('skip')));
    main.append(footer);
    side.append(node('h3','Punkty'),node('ol',undefined,'pictionary-scores'));
    if(['choose','draw'].includes(phase)&&canDraw){
      const oral=node('form',undefined,'pictionary-award');const select=playersSelect(oral,'Kto odgadł na głos?');
      const award=node('button','Przyznaj punkt');
      select.disabled=award.disabled=phase!=='draw';
      oral.append(award);
      oral.onsubmit=event=>{event.preventDefault();if(phase==='draw'&&select.value)move('award',{player:select.value});};
      side.append(oral);
    }
    if(!classroom&&['draw','result'].includes(state.phase)){
      side.append(node('h3','Czat'));
      const log=node('ul',undefined,'pictionary-messages');log.setAttribute('aria-live','polite');side.append(log);
      if(state.phase==='draw'&&state.me&&state.me!==state.drawer){
        const form=node('form',undefined,'pictionary-guess');
        const guess=field(form,'Twoja odpowiedź',node('input'));guess.required=true;guess.maxLength=160;guess.autocomplete='off';
        form.append(node('button','Wyślij'));
        form.onsubmit=async event=>{
          event.preventDefault();
          if(!secondsLeft()||!guess.value.trim())return;
          try{await afterStroke('guess',{text:guess.value.trim()});guess.value='';}catch{}
        };
        side.append(form);
      }
    }
    refreshChat();updateTimer();
  }
  function configure(host,context) {
    let ctx=context;
    const form=node('form',undefined,'pictionary-setup');
    const lang=field(form,'Język',node('select'));
    for(const [value,label] of [['Japanese','Japoński'],['English','Angielski'],['Spanish','Hiszpański']])lang.add(new Option(label,value));
    lang.value=ctx.lang;
    const scope=field(form,'Lista słówek',node('select'));
    const mode=context.deliveryMode==='online'?'online':'classroom';
    const rounds=field(form,'Kolejki rysowania na osobę',node('input'));
    rounds.type='number';rounds.min=1;rounds.max=5;rounds.value=1;rounds.required=true;
    const duration=field(form,'Sekundy na rundę',node('input'));
    duration.type='number';duration.min=15;duration.max=180;duration.value=60;duration.required=true;
    const names=mode==='classroom'?node('div'):null;
    if(names){
      const roster=node('div');
      roster.dataset.playerRoster='';
      const count=field(roster,'Liczba graczy / drużyn',node('input'));
      count.type='number';count.min=2;count.max=24;count.value=2;count.required=true;
      roster.append(names);form.append(roster);
      window.mountGamePlayerNames(count,names,{maxLength:32});
    }
    const wordsEditor=node('details',undefined,'pictionary-word-picker');
    const choices=node('div',undefined,'pictionary-word-options'),filter=node('input');filter.type='search';filter.placeholder='Szukaj słówka';filter.setAttribute('aria-label','Szukaj słówka do gry');
    const wordHeading=node('summary','Wybierz konkretne słowa');
    wordsEditor.append(wordHeading,filter,choices);
    const footerNotice=node('p');footerNotice.setAttribute('role','status');
    const submit=node('button',mode==='online'?'Utwórz pokój':'Rozpocznij grę');submit.type='submit';
    form.append(wordsEditor,submit,footerNotice);host.append(form);
    let excluded=new Set(), priorScope='', revision=0;
    const fixed=Boolean(ctx.source_locked||ctx.list_id||ctx.exerciseSet||ctx.exercise_set_id);
    const scoped=()=>{
      const value=scope.value;
      let ids=window.tooweeScopeSetIds?.(value,ctx)||null;
      if(value.startsWith('set:'))ids=new Set([value.slice(4)]);
      if(value.startsWith('folder:'))ids=new Set((ctx.sets||[]).filter(s=>s.folder_id===value.slice(7)).map(s=>s.id));
      const distinct=new Set();
      return ctx.words.filter(w=>{
        const word=String(w.word||'').trim(),key=normalize(word);
        if(!key||word.length>160||(w.lang&&w.lang!==lang.value)||(ids&&!ids.has(w.folder_id))||distinct.has(key))return false;
        distinct.add(key);return true;
      });
    };
    function updateSelectionCount(count,total){
      wordHeading.textContent='Wybierz konkretne słowa · '+count+' / '+total;
      submit.disabled=count<3;
      footerNotice.textContent=count<3?'Wybierz co najmniej 3 różne słowa.'
        :mode==='online'&&count>onlineWordLimit?'Do pokoju wylosujemy '+onlineWordLimit+' słów z wybranego zakresu.':'';
    }
    function update() {
      if(scope.value!==priorScope){excluded.clear();priorScope=scope.value;}
      const pool=scoped(), count=pool.filter(w=>!excluded.has(normalize(w.word))).length;
      updateSelectionCount(count,pool.length);
      if(!wordsEditor.open)return;
      choices.replaceChildren();
      const query=normalize(filter.value);
      const visible=pool.filter(w=>!query||normalize(w.word+' '+(w.translation||'')).includes(query));
      choices.append(button('Zaznacz wyniki',()=>{for(const w of visible)excluded.delete(normalize(w.word));update();}),
        button('Odznacz wyniki',()=>{for(const w of visible)excluded.add(normalize(w.word));update();}));
      for(const w of visible){
        const key=normalize(w.word),box=node('input');box.type='checkbox';box.checked=!excluded.has(key);
        const label=field(choices,w.word+(w.translation?' · '+w.translation:''),box).parentElement;
        box.onchange=()=>{
          if(box.checked)excluded.delete(key);else excluded.add(key);
          const selected=pool.length-excluded.size;
          updateSelectionCount(selected,pool.length);
        };
        label.classList.add('pictionary-word-option');
      }
    }
    function ranges() {
      scope.replaceChildren(new Option(fixed?(ctx.source_name||ctx.name||'Wybrany zestaw'):'Wszystkie słówka','all'));
      for(const f of ctx.folders||[])if(!f.lang||f.lang===lang.value)scope.add(new Option('Folder: '+f.name,'folder:'+f.id));
      for(const s of ctx.sets||[])if(!s.lang||s.lang===lang.value)scope.add(new Option('Lista: '+s.name,'set:'+s.id));
      excluded.clear();update();
    }
    async function changeLanguage(){
      const ticket=++revision;
      submit.disabled=true;
      const next=await(ctx.profile_id?window.getStudentGameMaterials(ctx.profile_id,lang.value):window.getTeacherGameMaterials(lang.value));
      if(ticket!==revision||!form.isConnected)return;
      ctx={...ctx,...next};ranges();
    }
    lang.onchange=()=>void changeLanguage().catch(error=>footerNotice.textContent=error.message);
    scope.addEventListener('change',update);filter.oninput=update;wordsEditor.ontoggle=update;
    if(fixed){lang.disabled=true;scope.disabled=true;}
    ranges();
    const mounted=window.mountTooWeeGameForm?.({host,form,kind:'pictionary',title:'Pictionary',context:ctx,language:lang,scope,submit,
      getWords:scoped,getContext:()=>ctx,sourceFields:[lang.parentElement,scope.parentElement],onLanguage:changeLanguage});
    if(mounted){
      mounted.root.querySelector('.toowee-materials')?.append(wordsEditor);
      mounted.root.querySelector('.toowee-setup-footer')?.append(footerNotice);
      const settings=mounted.root.querySelector('.toowee-advanced');
      if(settings)settings.open=true;
    }
    form.onsubmit=async event=>{
      event.preventDefault();
      const words=scoped().filter(w=>!excluded.has(normalize(w.word))).map(w=>w.word.trim());
      if(words.length<3||submit.disabled)return;
      const entries=names?[...names.querySelectorAll('input')].map(input=>input.value.trim()):[];
      const named=entries.filter(Boolean);
      if(names&&(entries.length<2||entries.length>24||new Set(named.map(normalize)).size!==named.length||named.some(n=>n.length>32))){
        footerNotice.textContent='Wybierz od 2 do 24 graczy. Wpisane nazwy muszą się różnić i mieć do 32 znaków.';return;
      }
      const players=entries.map((name,index)=>name||'Gracz '+(index+1));
      if(mode==='classroom'){startClassroom(words,players,Number(rounds.value),Number(duration.value));return;}
      submit.disabled=true;
      const version=session;
      try{
        const roomWords=words.length>onlineWordLimit?sample(words,onlineWordLimit):words;
        const next=await rpc('create',{words:roomWords,rounds:Number(rounds.value),seconds:Number(duration.value)});
        if(version!==session||!form.isConnected)return;
        reset();state=next;watch();open();
      }catch(error){footerNotice.textContent=error.message;}
      finally{submit.disabled=false;}
    };
  }
  window.TooWeePictionary={configure,join};
})();
