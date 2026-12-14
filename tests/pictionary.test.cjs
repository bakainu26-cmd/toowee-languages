const {PGlite}=require('@electric-sql/pglite');
const {JSDOM}=require('jsdom');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=name=>fs.readFileSync(require('node:path').join(__dirname,'..',name),'utf8');

async function online(){
  const db=new PGlite();
  try{
    const host='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create table public.toowee_accounts(id uuid primary key, role text);
      insert into public.toowee_accounts values ('${host}','teacher');`);
    await db.exec(read('pictionary-setup.sql'));
    let code;
    async function act(user,action,data={}){
      await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',user==='host'?host:'']);
      const {rows}=await db.query('select public.toowee_pictionary($1,$2::jsonb) as state',[action,JSON.stringify({code,token:user.repeat(64),...data})]);
      return rows[0].state;
    }
    ({code}=await act('host','create',{words:['kot','pies','kwiat'],rounds:1,seconds:60}));
    const a=(await act('a','join',{name:'Ania'})).me;
    const b=(await act('b','join',{name:'Bartek'})).me;
    const start=await act('host','start');
    assert.equal(start.drawer,a);
    assert.deepEqual(start.choices,[]);
    const choices=(await act('a','read')).choices;
    assert.equal(choices.length,3);
    await assert.rejects(act('b','choose',{turn:1,choice:0}),/rysujący/);
    await act('a','choose',{turn:1,choice:0});
    assert.equal((await act('b','read')).answer,null);
    await act('a','stroke',{turn:1,stroke:{color:'#302541',width:5,points:[[0.1,0.2],[0.2,0.3]]}});
    assert.equal((await act('b','read')).strokes.length,1);
    assert.equal((await act('b','guess',{turn:1,text:'błędna odpowiedź'})).messages.length,1);
    const result=await act('b','guess',{turn:1,text:choices[0].toUpperCase()});
    assert.equal(result.phase,'result');
    assert.equal(result.players[1].points,1);
    await act('host','next');
    await act('b','choose',{turn:2,choice:0});
    await db.query("update toowee_pictionary_private.rooms set deadline=now()-interval '1 second' where code=$1",[code]);
    await assert.rejects(act('a','guess',{turn:2,text:'kot'}),/skończyła/);
    await act('b','award',{turn:2,player:a});
    await assert.rejects(act('b','award',{turn:2,player:a}),/skończyła/);
    const finished=await act('host','next');
    assert.equal(finished.phase,'finished');
    assert.deepEqual(finished.players.map(player=>player.points),[1,1]);
    assert(finished.players.every(player=>!('token' in player)));
  }finally{await db.close();}
}
async function classroom(){
  const {window:w}=new JSDOM('<main></main>',{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true});
  try{
    const d=w.document;
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
    w.HTMLCanvasElement.prototype.getContext=()=>null;
    w.eval(read('pictionary.js'));
    w.TooWeePictionary.configure(d.querySelector('main'),{lang:'English',words:['cat','dog','flower','book'].map(word=>({word}))});
    const form=d.querySelector('.pictionary-setup');
    form.querySelector('textarea').value='Ania\nBartek';
    const picker=form.querySelector('details');
    picker.open=true;
    picker.ontoggle();
    const excluded=picker.querySelector('input[type=checkbox]:last-child');
    excluded.checked=false;excluded.onchange();
    const submit=element=>element.dispatchEvent(new w.Event('submit',{cancelable:true}));
    submit(form);
    const dialog=d.querySelector('dialog');
    const click=label=>[...dialog.querySelectorAll('button')].find(button=>button.textContent===label).click();
    assert.match(dialog.textContent,/Przekaż urządzenie: Ania/);
    click('Mam urządzenie · pokaż słowa');
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(dialog.querySelectorAll('.pictionary-choices button').length,3);
    assert(![...dialog.querySelectorAll('.pictionary-choices button')].some(button=>button.textContent==='cat'));
    dialog.querySelector('.pictionary-choices button').click();
    await Promise.resolve();
    await Promise.resolve();
    assert(dialog.querySelector('canvas'));
    assert(!dialog.querySelector('.pictionary-guess, .pictionary-messages'));
    assert.equal(dialog.querySelectorAll('.pictionary-palette button').length,14);
    assert.equal(dialog.dataset.dialogLayout,'viewport');
    const now=w.Date.now();
    w.Date.now=()=>now+61000;
    await new Promise(resolve=>w.setTimeout(resolve,500));
    assert.equal(dialog.querySelector('.pictionary-timer').textContent,'0 s');
    assert.equal(dialog.querySelector('.pictionary-next').textContent,'Dalej bez punktu');
    dialog.querySelector('.pictionary-award select').value='1';
    submit(dialog.querySelector('.pictionary-award'));
    await Promise.resolve();
    await Promise.resolve();
    assert.match(dialog.querySelector('.pictionary-scores').textContent,/Bartek.*1/);
    click('Następna runda');
    assert.match(dialog.textContent,/Przekaż urządzenie: Bartek/);
  }finally{w.close();}
}
(async()=>{await online();await classroom();console.log('PASS Pictionary online and classroom rounds');})().catch(error=>{console.error(error);process.exitCode=1;});
