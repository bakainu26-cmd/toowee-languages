const {PGlite}=require('@electric-sql/pglite'),fs=require('fs'),assert=require('node:assert/strict'),{randomUUID}=require('crypto');
(async()=>{const db=new PGlite();await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create table toowee_accounts(id uuid primary key,role text);");const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');await db.exec(read('vocabulary_setup.sql'));await db.exec('alter table vocabulary_folders add column lang text;create table toowee_language_pairs(set_id uuid primary key,owner_id uuid,source_lang text,target_lang text);create table toowee_exercise_sets(id uuid primary key,owner_id uuid,lang text,cards jsonb,format_review boolean default false,target_lang text);');
const helper=read('apply-question-formats-20261119.sql').split('create or replace function public.toowee_answer_equal')[1].split('revoke all')[0];await db.exec('create or replace function public.toowee_answer_equal'+helper);
await db.exec(read('homework-setup.sql'));await db.exec(read('homework-setup.sql'));
const teacher=randomUUID(),other=randomUUID(),student=randomUUID();for(const id of [teacher,other,student]){await db.query('insert into auth.users values($1)',[id]);await db.query('insert into toowee_accounts values($1,$2)',[id,id===student?'student':'teacher']);}const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);const rpc=async(action,data={})=>(await db.query('select toowee_homework_rpc($1,$2) r',[action,data])).rows[0].r;
const ids=[];for(let i=0;i<3;i++){const id=randomUUID();ids.push(id);await db.query("insert into vocabulary_words(id,owner_id,lang,word,translation) values($1,$2,'English',$3,$4)",[id,teacher,'word'+i,'answer'+i]);}
await as(teacher);const base={id:randomUUID(),title:'Homework test',lang:'English',kind:'write',word_ids:ids,goal:'questions',goal_value:2};const h=await rpc('create',base);assert.equal(h.code.length,64);assert.equal((await rpc('create',base)).id,h.id);
await db.query("update vocabulary_words set translation='changed' where id=$1",[ids[0]]);
await as(student);await assert.rejects(()=>rpc('create',{...base,id:randomUUID()}));await as(other);assert.equal((await rpc('list')).tasks.length,0);await assert.rejects(()=>rpc('attempts',{code:h.code}));
await as(null);const guest='a'.repeat(64),data={code:h.code,guest_token:guest,nickname:'Ala'};let a=await rpc('start',data);assert.equal((await rpc('start',data)).id,a.id,'unfinished attempt resumes');assert(!('answer' in a.question));const answerData={...data,attempt_id:a.id,position:0,text:'incorrect'};a=await rpc('answer',answerData);assert.equal(a.position,1);a=await rpc('answer',answerData);assert.equal(a.position,1,'retry cannot double count');
await assert.rejects(()=>rpc('state',{code:h.code,attempt_id:a.id,guest_token:'b'.repeat(64)}));const r=await rpc('report',{attempt_id:a.id,guest_token:guest});assert.equal(r.answers[0].response,'incorrect');assert(r.answers[0].answer.startsWith('answer'),'snapshot preserved');assert.equal(r.difficult.length,1);
a=await rpc('answer',{...data,attempt_id:a.id,position:1,text:'incorrect'});assert(a.finished_at);const again=await rpc('start',data);assert.notEqual(again.id,a.id,'new completed attempt retained');
await as(student);await rpc('claim',{attempt_id:a.id,guest_token:guest});assert.equal((await rpc('mine')).attempts.length,1);await as(other);await assert.rejects(()=>rpc('report',{attempt_id:a.id}));await as(student);const list=await rpc('review_list',{attempt_id:a.id});assert(list.on_student_account);assert.equal((await db.query('select owner_id from vocabulary_folders where id=$1',[list.folder_id])).rows[0].owner_id,student);assert.equal((await rpc('review_list',{attempt_id:a.id})).folder_id,list.folder_id);
await as(teacher);assert.equal((await rpc('attempts',{code:h.code})).attempts.length,2);
const exercises=[randomUUID(),randomUUID()];for(const id of exercises)await db.query('insert into toowee_exercise_sets(id,owner_id,lang,cards) values($1,$2,$3,$4)',[id,teacher,'English',[{id:randomUUID(),prompt:'Question '+id,answer:'Answer '+id,wrong:[]}]]);
const combined=await rpc('create',{...base,id:randomUUID(),word_ids:undefined,exercise_set_ids:exercises,goal:'game'});assert.equal((await rpc('info',{code:combined.code})).count,2);await as(other);await assert.rejects(()=>rpc('create',{...base,id:randomUUID(),exercise_set_ids:exercises}));await as(teacher);

const timed=await rpc('create',{...base,id:randomUUID(),goal:'time',goal_value:60});await as(null);let ta=await rpc('start',{code:timed.code,guest_token:guest,nickname:'A'});await db.query("update toowee_homework_attempts set pulse_at=now()-interval '5 minutes' where id=$1",[ta.id]);ta=await rpc('pulse',{code:timed.code,guest_token:guest,attempt_id:ta.id,active:true});assert.equal(ta.active_seconds,8,'offline time is capped');await db.query('update toowee_homework_attempts set active_seconds=59,pulse_at=now()-interval \'2 seconds\' where id=$1',[ta.id]);ta=await rpc('pulse',{code:timed.code,guest_token:guest,attempt_id:ta.id,active:true});assert(ta.finished_at);
await as(teacher);const correct=await rpc('create',{...base,id:randomUUID(),kind:'quiz',goal:'correct',goal_value:1});await as(null);let ca=await rpc('start',{code:correct.code,guest_token:guest,nickname:'B'});const solution=(await db.query('select h.questions->a.sequence[1]->>\'answer\' answer from toowee_homework h join toowee_homework_attempts a on a.homework_id=h.id where a.id=$1',[ca.id])).rows[0].answer;
ca=await rpc('answer',{code:correct.code,guest_token:guest,attempt_id:ca.id,position:0,choice:ca.question.options.indexOf(solution)});assert(ca.finished_at);assert.equal(ca.correct,1);
await db.query("update toowee_homework set deadline=now()-interval '1 second' where id=$1",[h.id]);await assert.rejects(()=>rpc('state',{code:h.code,guest_token:guest,attempt_id:again.id}),/wygasł/);await assert.rejects(()=>rpc('start',data),/wygasł/);await as(student);assert((await rpc('report',{attempt_id:a.id})).answers.length>0,'own history survives expiry');
await as(teacher);
const sap=await rpc('create',{...base,id:randomUUID(),kind:'saper',goal:'game',goal_value:1,saper_tiles:5,saper_bombs:2});
await assert.rejects(()=>rpc('create',{...base,id:randomUUID(),kind:'saper',goal:'game',goal_value:1,saper_tiles:5,saper_bombs:6}));
await as(null);
const sd={code:sap.code,guest_token:guest,nickname:'Saper test'};
let sa=await rpc('start',sd);
assert.deepEqual(sa.saper.revealed_bombs,[]);
assert.equal(sa.question.format,'write');
for(let i=0;i<3;i++){
 const tile=Array.from({length:5},(_,k)=>k).find(k=>!sa.saper.student_tiles.includes(k)&&!sa.saper.computer_tiles.includes(k));
 const ad={...sd,attempt_id:sa.id,position:i,tile,text:'incorrect'};
 sa=await rpc('answer',ad);
 assert.equal(sa.position,i+1);
 assert.deepEqual((await rpc('answer',ad)).saper,sa.saper);
 if(i<2)assert.deepEqual((await rpc('start',sd)).saper,sa.saper);
}
assert(sa.finished_at);
assert.equal(sa.saper.student_tiles.length,3);
assert.equal(sa.saper.computer_tiles.length,2);
assert.equal(new Set([...sa.saper.student_tiles,...sa.saper.computer_tiles]).size,5);
assert.equal(sa.saper.student_bombs+sa.saper.computer_bombs,2);
const sapReport=await rpc('report',{attempt_id:sa.id,guest_token:guest});
assert.equal(sapReport.student_bombs+sapReport.computer_bombs,2);
await assert.rejects(()=>rpc('report',{attempt_id:sa.id,guest_token:'b'.repeat(64)}));
await db.exec('set role anon');await assert.rejects(()=>db.query('select * from toowee_homework'));await db.exec('reset role');await db.close();console.log('PASS homework snapshots, owner/guest isolation, resume, all attempts, idempotent answer, timer cap, correct goal, expiry and student review lists');})().catch(e=>{console.error(e);process.exit(1)});

