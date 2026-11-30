const {PGlite}=require('@electric-sql/pglite'),{JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict'),{randomUUID}=require('crypto');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
(async()=>{const dom=new JSDOM('<form></form>',{url:'https://test.example',runScripts:'outside-only'}),w=dom.window;w.eval(read('cat-avatars.js'));const picker=w.TooWeeCatAvatars.picker(w.document.querySelector('form'));assert.equal(picker.value,1);const buttons=w.document.querySelectorAll('button');assert.equal(buttons.length,6);buttons[4].click();assert.equal(picker.value,5);assert.equal(w.document.querySelectorAll('[aria-pressed=true]').length,1);assert.equal(w.TooWeeCatAvatars.icon('https://bad').dataset.cat,'1');
const db=new PGlite();await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
await db.exec(read('vocabulary_setup.sql'));await db.exec(read('spaced_repetition_setup.sql'));await db.exec(read('accounts_setup.sql'));await db.exec(read('multiplayer_setup.sql'));await db.exec(read('sophie-cat-avatars.sql'));await db.exec(read('sophie-cat-avatars.sql'));
const host=randomUUID();await db.query('insert into auth.users values($1,$2)',[host,{role:'teacher'}]);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[host]);await db.query("select toowee_portal('load','{}')");const ids=[];for(let i=0;i<4;i++){const id=randomUUID();ids.push(id);await db.query("insert into vocabulary_words(id,owner_id,lang,word,translation) values($1,$2,'English',$3,$4)",[id,host,'word'+i,'answer'+i]);}
const rpc=async(a,p)=>(await db.query('select toowee_sophie($1,$2) as v',[a,p])).rows[0].v;
const room=await rpc('create',{request_id:randomUUID(),lang:'English',ids,seconds:30,count:4,direction:'to_pl',play_mode:'free',end_mode:'words'});
await db.query("select set_config('request.jwt.claim.sub','',false)");const token='a'.repeat(64);
let result=await rpc('join',{code:room.code,nickname:'Ala',guest_token:token,avatar:5});assert.equal(result.ranking[0].avatar,5);
result=await rpc('load',{code:room.code,guest_token:token});assert.equal(result.ranking[0].avatar,5);
await assert.rejects(()=>rpc('join',{code:room.code,nickname:'Ala',guest_token:token,avatar:99}),/kotka/);
result=await rpc('join',{code:room.code,nickname:'Legacy',guest_token:'b'.repeat(64)});assert.equal(result.ranking.find(p=>p.name==='Legacy').avatar,1);
await assert.rejects(()=>rpc('load',{code:room.code,guest_token:'c'.repeat(64)}),/dołącz/);
await assert.rejects(()=>db.query('update sophie_participants set avatar=7'),/check/);
await db.close();console.log('PASS cat picker, shared stored avatars, reload, legacy default, validation, room access and migration rerun');})();
