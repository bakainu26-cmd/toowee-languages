-- Homework is independent of live rooms. Existing materials are read, never rewritten.
begin;
create table if not exists public.toowee_homework(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 code text not null unique default replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''),
 title text not null check(length(title) between 1 and 200), kind text not null check(kind in('quiz','write','saper','dice','match','memory')),
 lang text not null check(lang in('English','Japanese','Spanish')), target_lang text not null default 'Polish',
 questions jsonb not null, source_kind text not null check(source_kind in('vocabulary','exercise')),
 goal text not null check(goal in('game','time','questions','correct')), goal_value integer not null check(goal_value between 1 and 3600),
 deadline timestamptz, disabled boolean not null default false, created_at timestamptz not null default now()
);
create index if not exists toowee_homework_owner on public.toowee_homework(owner_id,created_at desc);
create table if not exists public.toowee_homework_attempts(
 id uuid primary key default gen_random_uuid(), homework_id uuid not null references public.toowee_homework(id) on delete cascade,
 user_id uuid references auth.users(id) on delete cascade, guest_hash text, nickname text not null check(length(nickname) between 1 and 50),
 started_at timestamptz not null default now(), updated_at timestamptz not null default now(), finished_at timestamptz,
 position integer not null default 0, correct integer not null default 0, active_seconds integer not null default 0,
 pulse_at timestamptz not null default now(), options jsonb not null default '[]', sequence integer[] not null,
 review_folder uuid references public.vocabulary_folders(id) on delete set null,
 check(user_id is not null or guest_hash is not null)
);
create index if not exists toowee_homework_attempt_task on public.toowee_homework_attempts(homework_id,started_at desc);
create index if not exists toowee_homework_attempt_user on public.toowee_homework_attempts(user_id,started_at desc);
create table if not exists public.toowee_homework_answers(
 attempt_id uuid not null references public.toowee_homework_attempts(id) on delete cascade, sequence integer not null,
 question_index integer not null, response text not null, correct boolean not null, answered_at timestamptz not null default now(),
 primary key(attempt_id,sequence)
);
alter table public.toowee_homework enable row level security;
alter table public.toowee_homework add column if not exists history_hidden boolean not null default false;
alter table public.toowee_homework_attempts enable row level security;
alter table public.toowee_homework_answers enable row level security;
revoke all on public.toowee_homework,public.toowee_homework_attempts,public.toowee_homework_answers from public,anon,authenticated;

alter table public.toowee_homework drop constraint if exists toowee_homework_kind_check;
alter table public.toowee_homework add constraint toowee_homework_kind_check check(kind in('quiz','write','saper','dice','match','memory'));
alter table public.toowee_homework add column if not exists saper_tiles integer not null default 20;
alter table public.toowee_homework add column if not exists saper_bombs integer not null default 5;
alter table public.toowee_homework_attempts add column if not exists saper_bomb_tiles integer[] not null default '{}';
alter table public.toowee_homework_attempts add column if not exists saper_student_tiles integer[] not null default '{}';
alter table public.toowee_homework_attempts add column if not exists saper_computer_tiles integer[] not null default '{}';

alter table public.toowee_homework add column if not exists dice_size integer not null default 4;
alter table public.toowee_homework add column if not exists dice_quota integer not null default 1;
alter table public.toowee_homework_attempts add column if not exists dice_stats jsonb not null default '{}';
alter table public.toowee_homework_attempts add column if not exists dice_revision integer not null default 0;

create or replace function public.toowee_homework_rpc(p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $hw$
declare
 who uuid:=auth.uid(); h public.toowee_homework%rowtype; a public.toowee_homework_attempts%rowtype;
 sid uuid; source_ids uuid[]; words jsonb; q jsonb; item jsonb; options jsonb; answer_text text; guest text; hash text; nick text;
 idx integer; n integer; board_count integer; bomb_count integer; selected_tile integer; computer_tile integer; amount integer; passed boolean; teacher boolean; own boolean; t timestamptz:=clock_timestamp();
 dice_size integer; dice_quota integer; stats jsonb; rev integer; turns integer; answer_count integer; ord bigint; old_turns integer;
 match_board integer[]; match_left integer; match_right integer; match_total integer;
 report jsonb; failures jsonb; fid uuid; recipient uuid; page_no integer:=greatest(0,least(10000,coalesce((p_data->>'page')::integer,0)));
begin
 teacher:=who is not null and exists(select 1 from public.toowee_accounts where id=who and role in('teacher','admin'));
 if p_action='create' then
  if not teacher then raise exception 'Tylko nauczyciel zadaje pracę domową.';end if;
  select * into h from public.toowee_homework where id=(p_data->>'id')::uuid;
  if found then if h.owner_id<>who then raise exception 'Brak dostępu.';end if;return jsonb_build_object('id',h.id,'code',h.code);end if;
  if (select count(*) from public.toowee_homework where owner_id=who and created_at>t-interval '1 day')>=100 then raise exception 'Osiągnięto dzienny limit 100 prac domowych.';end if;
  if coalesce(p_data->>'kind','') not in('quiz','write','saper','dice','match','memory') then raise exception 'Wybierz grę obsługującą Homework.';end if;
  if coalesce(p_data->>'lang','') not in('English','Japanese','Spanish') then raise exception 'Wybierz język.';end if;
  if length(btrim(coalesce(p_data->>'title',''))) not between 1 and 200 then raise exception 'Wpisz tytuł (do 200 znaków).';end if;
  if coalesce(p_data->>'goal','') not in('game','time','questions','correct') then raise exception 'Wybierz warunek ukończenia.';end if;
  amount:=(p_data->>'goal_value')::integer;
  if amount is null or amount not between 1 and 3600 or (p_data->>'goal'<>'time' and amount>1000) then raise exception 'Nieprawidłowy cel pracy domowej.';end if;
  if nullif(p_data->>'deadline','')::timestamptz<=t then raise exception 'Termin musi być w przyszłości.';end if;
  if nullif(p_data->>'exercise_set_id','') is not null or jsonb_typeof(p_data->'exercise_set_ids')='array' then
   if jsonb_typeof(p_data->'exercise_set_ids')='array' then select array_agg(distinct value::uuid) into source_ids from jsonb_array_elements_text(p_data->'exercise_set_ids');else source_ids:=array[(p_data->>'exercise_set_id')::uuid];end if;
   if coalesce(cardinality(source_ids),0) not between 1 and 100 then raise exception 'Wybierz od 1 do 100 zestawów.';end if;
   if (select count(*) from public.toowee_exercise_sets where id=any(source_ids) and owner_id=who and lang=p_data->>'lang' and not format_review)<>cardinality(source_ids) then raise exception 'Wybierz własne sprawdzone zestawy w jednym języku.';end if;
   if (select count(distinct coalesce(target_lang,'Polish')) from public.toowee_exercise_sets where id=any(source_ids))>1 then raise exception 'Zestawy muszą mieć ten sam język odpowiedzi.';end if;
   select jsonb_agg(jsonb_build_object('id',c->>'id','prompt',c->>'prompt','answer',c->>'answer','wrong',coalesce(c->'wrong','[]'),'word',c->>'prompt','translation',c->>'answer','reading',coalesce(c->>'reading','')) order by array_position(source_ids,s.id),ordinality) into words from public.toowee_exercise_sets s cross join lateral jsonb_array_elements(s.cards) with ordinality as cards(c,ordinality) where s.id=any(source_ids);
  else
   if jsonb_typeof(p_data->'word_ids') is distinct from 'array' or jsonb_array_length(p_data->'word_ids')>1000 then raise exception 'Wybierz od 1 do 1000 słówek.';end if;
   if coalesce(p_data->>'direction','toPolish') not in('toPolish','toTarget') then raise exception 'Nieprawidłowy kierunek.';end if;
   select jsonb_agg(jsonb_build_object('id',w.id,'word',w.word,'translation',w.translation,'reading',w.reading,'wrong','[]'::jsonb,
    'prompt',case when p_data->>'direction'='toTarget' then w.translation else w.word||case when w.reading<>'' then ' ('||w.reading||')' else '' end end,
    'answer',case when p_data->>'direction'='toTarget' then w.word else w.translation end)) into words
   from public.vocabulary_words w where w.owner_id=who and w.lang=p_data->>'lang' and w.id in(select value::uuid from jsonb_array_elements_text(p_data->'word_ids'));
  end if;
  if words is null or jsonb_array_length(words)=0 then raise exception 'Brak pytań w wybranym zakresie.';end if;
  if jsonb_array_length(words)>1000 then raise exception 'Jedna praca domowa może zawierać do 1000 pytań.';end if;
  if exists(select 1 from jsonb_array_elements(words)c where btrim(coalesce(c->>'answer',''))='' or btrim(coalesce(c->>'prompt',''))='') then raise exception 'Homework wymaga zapisanej poprawnej odpowiedzi do każdego pytania.';end if;
  if p_data->>'kind'='quiz' then
   report:='[]';
   for item in select value from jsonb_array_elements(words) loop
    options:=item->'wrong';
    if jsonb_array_length(options)=0 then select coalesce(jsonb_agg(to_jsonb(label)),'[]') into options from(select distinct c->>'answer' label from jsonb_array_elements(words)c where c->>'answer'<>item->>'answer' order by label limit 3)x;end if;
    if jsonb_array_length(options)=0 then raise exception 'Quiz wymaga co najmniej dwóch różnych odpowiedzi.';end if;
    report:=report||jsonb_build_array(item||jsonb_build_object('wrong',options));
   end loop;
   words:=report;
  end if;
  if p_data->>'kind'='saper' then
   board_count:=(p_data->>'saper_tiles')::integer; bomb_count:=(p_data->>'saper_bombs')::integer;
   if board_count is null or board_count not between 5 and 100 or bomb_count is null or bomb_count not between 1 and board_count or p_data->>'goal'<>'game' then raise exception 'Wybierz 5–100 pól i od 1 bomby do liczby pól.';end if;
   amount:=(board_count+1)/2;
  elsif p_data->>'kind'='dice' then
   dice_size:=(p_data->>'dice_size')::integer; dice_quota:=(p_data->>'dice_quota')::integer;
   if dice_size is null or dice_size not in(3,4,5) or dice_quota is null or dice_quota not between 1 and 10 or p_data->>'goal'<>'game' then raise exception 'Wybierz planszę 3×3, 4×4 lub 5×5 i 1–10 poprawnych odpowiedzi.';end if;
   if (select count(distinct c->>'answer') from jsonb_array_elements(words)c)<2 then raise exception 'Magic Dice wymaga co najmniej dwóch różnych odpowiedzi.';end if;
   amount:=dice_size*dice_size;
  elsif p_data->>'kind' in('match','memory') then
   if p_data->>'goal' not in('questions','time') then raise exception 'Wybierz liczbę słówek albo limit czasu.';end if;
   if p_data->>'goal'='questions' and amount>jsonb_array_length(words) then raise exception 'Liczba słówek przekracza wybrany zakres.';end if;
  elsif p_data->>'goal'='game' then amount:=jsonb_array_length(words);end if;
  insert into public.toowee_homework(id,owner_id,title,kind,lang,target_lang,questions,source_kind,goal,goal_value,deadline,saper_tiles,saper_bombs,dice_size,dice_quota)
   values((p_data->>'id')::uuid,who,btrim(p_data->>'title'),p_data->>'kind',p_data->>'lang',left(coalesce(p_data->>'target_lang','Polish'),30),words,
   case when source_ids is null then 'vocabulary' else 'exercise' end,p_data->>'goal',amount,nullif(p_data->>'deadline','')::timestamptz,coalesce(board_count,20),coalesce(bomb_count,5),coalesce(dice_size,4),coalesce(dice_quota,1)) returning * into h;
  return jsonb_build_object('id',h.id,'code',h.code);
 end if;
 if p_action='list' then
  if not teacher then raise exception 'Wybierz konto nauczyciela.';end if;
  return jsonb_build_object('tasks',(select coalesce(jsonb_agg(x),'[]') from(select task.id,task.code,task.title,task.kind,task.lang,task.goal,task.goal_value,task.deadline,task.disabled,task.created_at,
   (select count(*) from public.toowee_homework_attempts attempt where attempt.homework_id=task.id) attempts,
   (select count(*) from public.toowee_homework_attempts attempt where attempt.homework_id=task.id and finished_at is not null) completed
   from public.toowee_homework task where owner_id=who and not task.history_hidden order by created_at desc limit 50 offset page_no*50)x));
 end if;
 if p_action='mine' then
  if who is null then raise exception 'Zaloguj się, aby zobaczyć swoją historię.';end if;
  return jsonb_build_object('attempts',(select coalesce(jsonb_agg(x),'[]') from(select attempt.id,attempt.homework_id,task.title,task.code,task.kind,task.goal,task.goal_value,task.deadline,attempt.nickname,attempt.position,attempt.correct,attempt.active_seconds,attempt.finished_at,attempt.started_at,attempt.review_folder from public.toowee_homework_attempts attempt join public.toowee_homework task on task.id=attempt.homework_id where attempt.user_id=who order by attempt.started_at desc limit 100 offset page_no*100)x));
 end if;
 if p_action in('report','review_list','claim') then
  select * into a from public.toowee_homework_attempts where id=(p_data->>'attempt_id')::uuid for update;
  if not found then raise exception 'Nie znaleziono podejścia.';end if;
  select * into h from public.toowee_homework where id=a.homework_id;
 else
  select * into h from public.toowee_homework where code=p_data->>'code';
 end if;
 if h.id is null then raise exception 'Nie znaleziono pracy domowej.';end if;
 if p_action in('disable','attempts','hide_history') then
  if who is null or h.owner_id<>who then raise exception 'Brak dostępu.';end if;
  if p_action='disable' then update public.toowee_homework set disabled=true where id=h.id;return '{}'::jsonb;end if;
  if p_action='hide_history' then update public.toowee_homework set history_hidden=true where id=h.id;return '{}'::jsonb;end if;
  return jsonb_build_object('title',h.title,'source_kind',h.source_kind,'attempts',(select coalesce(jsonb_agg(x),'[]') from(select id,nickname,user_id,position,correct,active_seconds,finished_at,started_at,review_folder from public.toowee_homework_attempts where homework_id=h.id order by started_at desc limit 100 offset page_no*100)x));
 end if;
 if p_action='info' then return jsonb_build_object('title',h.title,'kind',h.kind,'lang',h.lang,'goal',h.goal,'goal_value',h.goal_value,'deadline',h.deadline,'expired',h.disabled or coalesce(h.deadline<=t,false),'count',jsonb_array_length(h.questions));end if;
 guest:=p_data->>'guest_token';
 if guest ~ '^[0-9a-f]{64}$' then hash:=encode(sha256(convert_to(guest,'UTF8')),'hex');end if;
 if p_action='claim' then
  if who is null or a.user_id is not null and a.user_id<>who or a.guest_hash is distinct from hash or hash is null then raise exception 'Brak dostępu do podejścia gościa.';end if;
  update public.toowee_homework_attempts set user_id=who where id=a.id;
  return '{}'::jsonb;
 end if;
 if p_action in('report','review_list') then
  own:=who is not null and a.user_id=who or a.user_id is null and hash is not null and a.guest_hash=hash;
  if not coalesce(own,false) and (who is null or h.owner_id<>who) then raise exception 'Brak dostępu do wyników.';end if;
  select coalesce(jsonb_agg(jsonb_build_object('prompt',h.questions->r.question_index->>'prompt','answer',h.questions->r.question_index->>'answer','response',r.response,'correct',r.correct,'sequence',r.sequence,'answered_at',r.answered_at) order by r.sequence),'[]') into report from public.toowee_homework_answers r where r.attempt_id=a.id;
  select coalesce(jsonb_agg(x.q),'[]') into failures from(select distinct h.questions->r.question_index q from public.toowee_homework_answers r where r.attempt_id=a.id and not r.correct)x;
  if p_action='report' then return jsonb_build_object('title',h.title,'nickname',a.nickname,'kind',h.kind,'source_kind',h.source_kind,'position',a.position,'correct',a.correct,'active_seconds',a.active_seconds,'finished_at',a.finished_at,'answers',report,'difficult',failures,'review_folder',a.review_folder,'dice_stats',case when h.kind='dice' then a.dice_stats end,'student_bombs',cardinality(array(select unnest(a.saper_student_tiles) intersect select unnest(a.saper_bomb_tiles))),'computer_bombs',cardinality(array(select unnest(a.saper_computer_tiles) intersect select unnest(a.saper_bomb_tiles))));end if;
  if who is null then raise exception 'Zaloguj się, aby zapisać listę trudnych słówek.';end if;
  if h.source_kind<>'vocabulary' then raise exception 'To zestaw zadań — trudne pytania są w podsumowaniu.';end if;
  if jsonb_array_length(failures)=0 then raise exception 'Brak błędnych odpowiedzi w tym podejściu.';end if;
  if a.review_folder is not null and exists(select 1 from public.vocabulary_folders where id=a.review_folder and owner_id=coalesce(a.user_id,h.owner_id)) then return jsonb_build_object('folder_id',a.review_folder,'on_student_account',a.user_id is not null);end if;
  recipient:=coalesce(a.user_id,h.owner_id);
  insert into public.vocabulary_folders(owner_id,name,lang) values(recipient,left('Homework: '||h.title||' — trudne słówka',200),h.lang) returning id into fid;
  insert into public.toowee_language_pairs(set_id,owner_id,source_lang,target_lang) values(fid,recipient,h.lang,h.target_lang);
  for item in select value from jsonb_array_elements(failures) loop
   insert into public.vocabulary_words(owner_id,folder_id,lang,word,reading,translation)
    values(recipient,fid,h.lang,item->>'word',coalesce(item->>'reading',''),item->>'translation');
  end loop;
  update public.toowee_homework_attempts set review_folder=fid where id=a.id;
  return jsonb_build_object('folder_id',fid,'on_student_account',a.user_id is not null);
 end if;
 if h.disabled or h.deadline<=t then raise exception 'Link do tej pracy domowej wygasł.';end if;
 if p_action='start' then
  nick:=btrim(coalesce(p_data->>'nickname',''));
  if length(nick) not between 1 and 50 then raise exception 'Wpisz imię (do 50 znaków).';end if;
  if who is null and hash is null then raise exception 'Brak sesji gościa.';end if;
  if (select count(*) from public.toowee_homework_attempts where homework_id=h.id and started_at>t-interval '1 hour' and (user_id=who or user_id is null and guest_hash=hash))>=50 then raise exception 'Za dużo nowych podejść. Wróć do rozpoczętego zadania.';end if;
  select * into a from public.toowee_homework_attempts where homework_id=h.id and finished_at is null and (user_id=who or user_id is null and guest_hash=hash) order by started_at desc limit 1 for update;
  if not found then
   insert into public.toowee_homework_attempts(homework_id,user_id,guest_hash,nickname,sequence,saper_bomb_tiles)
    values(h.id,who,hash,nick,array(select i from generate_series(0,jsonb_array_length(h.questions)-1)i order by random()),case when h.kind='saper' then array(select i from generate_series(0,h.saper_tiles-1)i order by random() limit h.saper_bombs) else '{}'::integer[] end) returning * into a;
  end if;
 else
  select * into a from public.toowee_homework_attempts where id=(p_data->>'attempt_id')::uuid and homework_id=h.id for update;
  if not found then raise exception 'Nie znaleziono podejścia.';end if;
  if not coalesce(who is not null and a.user_id=who or a.user_id is null and hash is not null and a.guest_hash=hash,false) then raise exception 'Brak dostępu do podejścia.';end if;
 end if;
 if h.kind in('match','memory') then
  if p_action not in('start','state','pulse','answer') then raise exception 'Nieznana operacja.';end if;
  match_total:=case when h.goal='questions' then h.goal_value else cardinality(a.sequence) end;
  if a.finished_at is null then
   a.active_seconds:=greatest(0,floor(extract(epoch from(t-a.started_at)))::integer);
   if h.goal='time' and a.active_seconds>=h.goal_value then
    a.active_seconds:=h.goal_value;
    a.finished_at:=t;
   end if;
   if a.finished_at is null then
    match_board:=a.sequence[(a.correct/6)*6+1:least((a.correct/6)*6+6,match_total)];
    if p_action='answer' and (p_data->>'position')::integer=a.position then
     match_left:=(p_data->>'left')::integer; match_right:=(p_data->>'right')::integer;
     if match_left is null or match_right is null or not(match_left=any(match_board) and match_right=any(match_board))
       or exists(select 1 from public.toowee_homework_answers x where x.attempt_id=a.id and x.correct and x.question_index in(match_left,match_right))
       then raise exception 'Wybierz dwie dostępne karty.';end if;
     answer_text:=h.questions->match_right->>'answer';
     passed:=case when h.kind='memory' then match_left=match_right and not coalesce((p_data->>'same_side')::boolean,false)
      else answer_text=h.questions->match_left->>'answer' end;
     insert into public.toowee_homework_answers(attempt_id,sequence,question_index,response,correct)
      values(a.id,a.position,match_left,answer_text,passed);
     a.position:=a.position+1;
     if passed then a.correct:=a.correct+1;end if;
     if a.correct>=match_total then a.finished_at:=t;end if;
    end if;
   end if;
   update public.toowee_homework_attempts set position=a.position,correct=a.correct,active_seconds=a.active_seconds,
    finished_at=a.finished_at,updated_at=t where id=a.id;
  end if;
  if a.finished_at is null then
   match_board:=a.sequence[(a.correct/6)*6+1:least((a.correct/6)*6+6,match_total)];
   select coalesce(jsonb_agg(jsonb_build_object('id',cards.idx,'prompt',h.questions->cards.idx->>'prompt',
    'answer',h.questions->cards.idx->>'answer','solved',cards.solved) order by cards.idx),'[]') into options
    from (select x as idx,exists(select 1 from public.toowee_homework_answers y
     where y.attempt_id=a.id and y.correct and y.question_index=x) as solved from unnest(match_board)x) cards
    where h.kind='memory' or not cards.solved;
  end if;
  return jsonb_build_object('id',a.id,'nickname',a.nickname,'title',h.title,'kind',h.kind,'position',a.position,
   'correct',a.correct,'total',match_total,'active_seconds',a.active_seconds,'finished_at',a.finished_at,
   'goal',h.goal,'goal_value',h.goal_value,'cards',coalesce(options,'[]'::jsonb));
 end if;
 if h.kind='dice' then
  if p_action not in('start','state','dice_sync') then raise exception 'Nieznana operacja Magic Dice.';end if;
  if p_action='dice_sync' and a.finished_at is null then
   rev:=(p_data->>'revision')::integer;
   if rev is null or rev<1 then raise exception 'Nieprawidłowa wersja zapisu.';end if;
   if rev>a.dice_revision then
    stats:=p_data->'stats';
    if jsonb_typeof(stats) is distinct from 'object' or octet_length(stats::text)>1000000 or jsonb_typeof(stats->'resume') is distinct from 'object' or jsonb_typeof(stats->'answers') is distinct from 'array' or jsonb_typeof(stats->'resume'->'board') is distinct from 'array' or jsonb_typeof(stats->'resume'->'rules') is distinct from 'array' then raise exception 'Nieprawidłowy zapis Magic Dice.';end if;
    turns:=(stats->>'turns')::integer;old_turns:=coalesce((a.dice_stats->>'turns')::integer,0);answer_count:=jsonb_array_length(stats->'answers');
    if turns is null or turns not between old_turns and h.goal_value or jsonb_array_length(stats->'resume'->'board')<>h.goal_value or jsonb_array_length(stats->'resume'->'rules')<>h.goal_value
     or (stats->'resume'->>'turn')::integer is distinct from turns or (stats->>'totalTurns')::integer is distinct from h.goal_value or (stats->>'finished')::boolean is distinct from (turns=h.goal_value)
     or stats->'resume'->'finished' is distinct from stats->'finished' or stats->'resume'->'answers' is distinct from stats->'answers' or answer_count<a.position then raise exception 'Nieprawidłowy postęp Magic Dice.';end if;
    if exists(select 1 from jsonb_array_elements(stats->'resume'->'board')c where c<>'null'::jsonb and (coalesce(c->>'color','') not in('red','yellow','green','blue','purple') or coalesce(c->>'value','') not in('1','2','3','4','5','6'))) then raise exception 'Nieprawidłowa kostka.';end if;
    for item,ord in select value,ordinality from jsonb_array_elements(stats->'answers') with ordinality where ordinality>a.position loop
     select (ordinality-1)::integer,value into idx,q from jsonb_array_elements(h.questions) with ordinality where value->>'prompt'=item->>'prompt' and value->>'answer'=item->>'solution' limit 1;
     answer_text:=item->>'answer';
     if idx is null or length(coalesce(answer_text,'')) not between 1 and 2000 then raise exception 'Nieprawidłowa odpowiedź Magic Dice.';end if;
     passed:=public.toowee_answer_equal(answer_text,q->>'answer');
     insert into public.toowee_homework_answers(attempt_id,sequence,question_index,response,correct) values(a.id,(ord-1)::integer,idx,answer_text,passed);
     a.correct:=a.correct+case when passed then 1 else 0 end;
    end loop;
    if a.correct<turns*h.dice_quota then raise exception 'Za mało poprawnych odpowiedzi.';end if;
    a.position:=answer_count;
    a.active_seconds:=greatest(a.active_seconds,least(greatest(0,coalesce((stats->>'elapsed')::integer,0)),greatest(0,extract(epoch from(t-a.started_at))::integer)));
    if turns=h.goal_value then a.finished_at:=t;end if;
    a.dice_stats:=stats;a.dice_revision:=rev;
    update public.toowee_homework_attempts set dice_stats=a.dice_stats,dice_revision=a.dice_revision,position=a.position,correct=a.correct,active_seconds=a.active_seconds,finished_at=a.finished_at,updated_at=t where id=a.id;
   end if;
  end if;
  return jsonb_build_object('id',a.id,'nickname',a.nickname,'title',h.title,'kind',h.kind,'position',a.position,'correct',a.correct,'active_seconds',a.active_seconds,'finished_at',a.finished_at,
   'dice',jsonb_build_object('size',h.dice_size,'quota',h.dice_quota,'lang',h.lang,'questions',h.questions,'stats',a.dice_stats,'revision',a.dice_revision));
 end if;
 if p_action not in('start','state','pulse','answer') then raise exception 'Nieznana operacja.';end if;
 if a.finished_at is null then
  if p_action in('pulse','answer') and coalesce((p_data->>'active')::boolean,false) then
   a.active_seconds:=a.active_seconds+greatest(0,least(8,floor(extract(epoch from(t-a.pulse_at)))::integer));
  end if;
  a.pulse_at:=t;
  if p_action='answer' and (p_data->>'position')::integer=a.position then
   idx:=a.sequence[1+(a.position%array_length(a.sequence,1))];q:=h.questions->idx;
   if h.kind='quiz' then
    n:=(p_data->>'choice')::integer;
    if n is null or n<0 or n>=jsonb_array_length(a.options) then raise exception 'Wybierz odpowiedź.';end if;
    answer_text:=a.options->>n;
   else answer_text:=p_data->>'text';end if;
   if length(coalesce(answer_text,'')) not between 1 and 2000 then raise exception 'Wpisz odpowiedź (do 2000 znaków).';end if;
   if h.kind='saper' then
    selected_tile:=(p_data->>'tile')::integer;
    if selected_tile is null or selected_tile not between 0 and h.saper_tiles-1 or selected_tile=any(a.saper_student_tiles||a.saper_computer_tiles) then raise exception 'Wybierz dostępne pole.';end if;
    a.saper_student_tiles:=array_append(a.saper_student_tiles,selected_tile);
    select i into computer_tile from generate_series(0,h.saper_tiles-1)i where not (i=any(a.saper_student_tiles||a.saper_computer_tiles)) order by random() limit 1;
    if computer_tile is not null then a.saper_computer_tiles:=array_append(a.saper_computer_tiles,computer_tile);end if;
   end if;
   passed:=public.toowee_answer_equal(answer_text,q->>'answer');
   if not passed and h.kind='write' and h.source_kind='vocabulary' and q->>'answer'=q->>'translation' then
    passed:=exists(select 1 from regexp_split_to_table(q->>'answer','[,;](?![^()]*[)])') as variant(value)
     where public.toowee_answer_equal(answer_text,variant.value));
   end if;
   insert into public.toowee_homework_answers(attempt_id,sequence,question_index,response,correct) values(a.id,a.position,idx,answer_text,passed);
   a.position:=a.position+1;a.correct:=a.correct+case when passed then 1 else 0 end;a.options:='[]';
  end if;
  if (h.goal in('game','questions') and a.position>=h.goal_value) or (h.goal='correct' and a.correct>=h.goal_value) or (h.goal='time' and a.active_seconds>=h.goal_value) then a.finished_at:=t;end if;
 end if;
 idx:=a.sequence[1+(a.position%array_length(a.sequence,1))];q:=h.questions->idx;
 if h.kind='quiz' and jsonb_array_length(a.options)=0 and a.finished_at is null then
  select jsonb_agg(value order by random()) into a.options from(select to_jsonb(q->>'answer') value union all select value from jsonb_array_elements(q->'wrong'))x;
 end if;
 update public.toowee_homework_attempts set position=a.position,correct=a.correct,active_seconds=a.active_seconds,options=a.options,pulse_at=a.pulse_at,finished_at=a.finished_at,updated_at=t,saper_student_tiles=a.saper_student_tiles,saper_computer_tiles=a.saper_computer_tiles where id=a.id;
 return jsonb_build_object('id',a.id,'nickname',a.nickname,'title',h.title,'position',a.position,'correct',a.correct,'active_seconds',a.active_seconds,'finished_at',a.finished_at,'goal',h.goal,'goal_value',h.goal_value,'deadline',h.deadline,
 'kind',h.kind,'saper',case when h.kind='saper' then jsonb_build_object('count',h.saper_tiles,'student_bombs',cardinality(array(select unnest(a.saper_student_tiles) intersect select unnest(a.saper_bomb_tiles))),'computer_bombs',cardinality(array(select unnest(a.saper_computer_tiles) intersect select unnest(a.saper_bomb_tiles))),'student_tiles',a.saper_student_tiles,'computer_tiles',a.saper_computer_tiles,'revealed_bombs',array(select unnest(a.saper_student_tiles||a.saper_computer_tiles) intersect select unnest(a.saper_bomb_tiles))) end,
 'question',case when a.finished_at is null then jsonb_build_object('prompt',q->>'prompt','format',case when h.kind='saper' then 'write' else h.kind end,'options',a.options) end,
 'feedback',(select jsonb_build_object('correct',r.correct,'response',r.response,'solution',h.questions->r.question_index->>'answer') from public.toowee_homework_answers r where r.attempt_id=a.id order by r.sequence desc limit 1));
end $hw$;
revoke all on function public.toowee_homework_rpc(text,jsonb) from public;
grant execute on function public.toowee_homework_rpc(text,jsonb) to anon,authenticated;
commit;

