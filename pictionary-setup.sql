create schema if not exists toowee_pictionary_private;
revoke all on schema toowee_pictionary_private from public, anon, authenticated;

create table if not exists toowee_pictionary_private.rooms (
 code text primary key,
 host uuid not null,
 expires_at timestamptz not null default (now() + interval '6 hours'),
 words jsonb not null,
 players jsonb not null default '[]',
 phase text not null default 'lobby',
 turn integer not null default 0,
 rounds integer not null,
 seconds integer not null,
 choices jsonb not null default '[]',
 answer text,
 deadline timestamptz,
 strokes jsonb not null default '[]',
 messages jsonb not null default '[]'
);
alter table toowee_pictionary_private.rooms enable row level security;
alter table toowee_pictionary_private.rooms add column if not exists used_words text[] not null default '{}';

-- Guest identities are secret, per-room capabilities. Public snapshots never include them.
create or replace function public.toowee_pictionary(action text, payload jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
 r toowee_pictionary_private.rooms;
 who uuid:=auth.uid();
 guest text:=payload->>'token';
 room_code text:=upper(payload->>'code');
 actor text; drawer text; winner text; entry jsonb; name text; guess text;
 is_host boolean; player_count integer; idx integer; turn_number integer; total_turns integer;
begin
 if action='create' then
  if not exists(select 1 from public.toowee_accounts where id=who and role in ('teacher','admin')) then raise exception 'Tylko nauczyciel może tworzyć pokoje.'; end if;
  if jsonb_typeof(payload->'words') is distinct from 'array' or jsonb_array_length(payload->'words') not between 3 and 500
     or exists(select 1 from jsonb_array_elements(payload->'words') w where jsonb_typeof(w)<>'string' or char_length(trim(w#>>'{}')) not between 1 and 160)
     or (select count(distinct lower(trim(w))) from jsonb_array_elements_text(payload->'words') w)<3
     or coalesce((payload->>'rounds')::integer,0) not between 1 and 5
     or coalesce((payload->>'seconds')::integer,0) not between 15 and 180 then
   raise exception 'Sprawdź pulę haseł, czas i liczbę kolejek.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text,12941));
  delete from toowee_pictionary_private.rooms where host=who and expires_at<=now();
  if (select count(*) from toowee_pictionary_private.rooms where host=who and phase<>'finished')>=10 then
   raise exception 'Zakończ wcześniejsze pokoje, aby otworzyć następny.';
  end if;
  loop
   room_code:='P'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
   insert into toowee_pictionary_private.rooms(code,host,words,rounds,seconds)
   values(room_code,who,payload->'words',(payload->>'rounds')::integer,(payload->>'seconds')::integer)
   on conflict do nothing returning * into r;
   exit when found;
  end loop;
 else
  if action='read' then
   select * into r from toowee_pictionary_private.rooms where code=room_code and expires_at>now();
  else
   select * into r from toowee_pictionary_private.rooms where code=room_code and expires_at>now() for update;
  end if;
  if not found then raise exception 'Nie znaleziono pokoju Pictionary.'; end if;
 end if;
 is_host:=coalesce(r.host=who,false);
 if who is not null then
  select p->>'id' into actor from jsonb_array_elements(r.players) p where p->>'account'=who::text limit 1;
 elsif guest ~ '^[0-9a-f]{64}$' then
  select p->>'id' into actor from jsonb_array_elements(r.players) p where p->>'token'=guest limit 1;
 end if;
 if action='join' and actor is null then
  name:=trim(payload->>'name');
  if who is null and not coalesce(guest ~ '^[0-9a-f]{64}$',false) then raise exception 'Nieprawidłowa sesja gracza.'; end if;
  if r.phase<>'lobby' then raise exception 'Gra już się rozpoczęła.'; end if;
  if coalesce(length(name),0) not between 1 and 32 then raise exception 'Podaj pseudonim (1–32 znaków).'; end if;
  if jsonb_array_length(r.players)>=24 then raise exception 'Pokój jest pełny.'; end if;
  if exists(select 1 from jsonb_array_elements(r.players) p where lower(p->>'name')=lower(name)) then raise exception 'Ten pseudonim jest już zajęty.'; end if;
  actor:=gen_random_uuid()::text;
  r.players:=r.players||jsonb_build_array(jsonb_build_object('id',actor,'name',name,'points',0,'account',who,'token',case when who is null then guest end));
 elsif not is_host and actor is null then
  raise exception 'Najpierw dołącz do pokoju.';
 end if;
 player_count:=jsonb_array_length(r.players);
 total_turns:=least(player_count*r.rounds,jsonb_array_length(r.words));
 if player_count>0 then drawer:=r.players->(greatest(0,r.turn-1)%player_count)->>'id'; end if;
 if action in ('start','next','skip','finish') and not is_host and actor is distinct from drawer then
  raise exception 'Ta akcja jest dostępna tylko dla prowadzącego lub rysującego.';
 end if;
 if action='finish' then
  if not is_host then raise exception 'Tylko prowadzący może zakończyć grę.'; end if;
  r.phase:='finished'; r.answer:=null; r.deadline:=null;
 elsif action in ('start','next','skip','refresh') then
  if action='start' and (not is_host or r.phase<>'lobby' or player_count<2) then raise exception 'Do gry potrzeba co najmniej dwóch uczestników.'; end if;
  if action='next' and not (r.phase='result' or (r.phase='draw' and r.deadline<=clock_timestamp())) then raise exception 'Runda jeszcze trwa.'; end if;
  if action='skip' and r.phase not in ('choose','draw') then raise exception 'Nie ma rundy do pominięcia.'; end if;
  if action='refresh' and (actor is null or actor is distinct from drawer or r.phase<>'choose'
    or coalesce((payload->>'turn')::integer,-1)<>r.turn) then
   raise exception 'Hasła może odświeżyć tylko osoba rysująca w tej rundzie.';
  end if;
  if action='refresh' and not exists(
   select 1 from jsonb_array_elements_text(r.words) as word(value)
   where not (lower(trim(value))=any(r.used_words))
     and not exists(select 1 from jsonb_array_elements_text(r.choices) current_word where lower(current_word)=lower(trim(word.value)))
  ) then raise exception 'Brak innych dostępnych haseł.';end if;
  if action='skip' then
   r.phase:='result';r.deadline:=null;
  elsif action<>'refresh' and r.turn>=total_turns then
   r.phase:='finished';r.deadline:=null;r.answer:=null;
  else
   if r.answer is not null and not (lower(trim(r.answer))=any(r.used_words)) then
    r.used_words:=array_append(r.used_words,lower(trim(r.answer)));
   end if;
   select coalesce(jsonb_agg(w order by shown,draw_order),'[]') into r.choices from (
    select w, r.choices ? w as shown, random() as draw_order
    from (select distinct on (lower(trim(word))) trim(word) as w from jsonb_array_elements_text(r.words) word order by lower(trim(word))) unique_words
    where not (lower(w)=any(r.used_words))
    order by shown,draw_order limit 3
   ) picked;
   if jsonb_array_length(r.choices)=0 then
    r.phase:='finished';r.deadline:=null;r.answer:=null;
   elsif action<>'refresh' then
    r.turn:=r.turn+1;
    r.phase:='choose';r.answer:=null;r.deadline:=null;r.strokes:='[]';r.messages:='[]';
   end if;
  end if;
 elsif action in ('choose','stroke','clear','guess','award') then
  turn_number:=coalesce((payload->>'turn')::integer,-1);
  if turn_number<>r.turn then raise exception 'Ta runda już się skończyła.'; end if;
  if action='choose' then
   idx:=coalesce((payload->>'choice')::integer,-1);
   if actor is null or actor is distinct from drawer or r.phase<>'choose' then raise exception 'Hasło wybiera rysujący.'; end if;
   if idx<0 or idx>=jsonb_array_length(r.choices) then raise exception 'Wybierz jedno z dostępnych słów.'; end if;
   r.answer:=r.choices->>idx;
   r.used_words:=array_append(r.used_words,lower(trim(r.answer)));
   r.phase:='draw';r.deadline:=clock_timestamp()+make_interval(secs=>r.seconds);
  else
   if r.phase<>'draw' or (action<>'award' and r.deadline<=clock_timestamp()) then raise exception 'Ta runda już się skończyła.'; end if;
   if action in ('stroke','clear','award') and (actor is null or actor is distinct from drawer) then raise exception 'Ta akcja należy do rysującego.'; end if;
   if action='clear' then r.strokes:='[]';
   elsif action='stroke' then
    entry:=payload->'stroke';
    if jsonb_typeof(entry) is distinct from 'object' or length(entry::text)>3500
       or (entry ? 'erase' and jsonb_typeof(entry->'erase') is distinct from 'boolean')
       or coalesce(entry->>'color','') !~ '^#[0-9a-fA-F]{6}$' or coalesce((entry->>'width')::integer,0) not between 1 and 24
       or jsonb_typeof(entry->'points') is distinct from 'array' or jsonb_array_length(entry->'points') not between 1 and 80
       or exists(select 1 from jsonb_array_elements(entry->'points') p
                 where jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p)<>2
                 or jsonb_typeof(p->0) is distinct from 'number' or jsonb_typeof(p->1) is distinct from 'number'
                 or (p->>0)::numeric not between 0 and 1 or (p->>1)::numeric not between 0 and 1) then
     raise exception 'Nieprawidłowy ruch pisaka.';
    end if;
    if jsonb_array_length(r.strokes)<500 then r.strokes:=r.strokes||jsonb_build_array(entry);end if;
   elsif action='guess' then
    if actor is null or actor=drawer then raise exception 'Odpowiedzi wpisują zgadujący.'; end if;
    guess:=trim(payload->>'text');
    if coalesce(length(guess),0) not between 1 and 160 then raise exception 'Wpisz odpowiedź (do 160 znaków).'; end if;
    if lower(regexp_replace(guess,'\s+',' ','g'))=lower(regexp_replace(r.answer,'\s+',' ','g')) then
     winner:=actor;
    else
     if jsonb_array_length(r.messages)>=150 then r.messages:=r.messages-0;end if;
     select p->>'name' into name from jsonb_array_elements(r.players) p where p->>'id'=actor;
     r.messages:=r.messages||jsonb_build_array(jsonb_build_object('name',name,'text',guess));
    end if;
   else
    winner:=payload->>'player';
    if winner is null or winner=drawer or not exists(select 1 from jsonb_array_elements(r.players) p where p->>'id'=winner) then raise exception 'Wybierz zgadującego gracza.'; end if;
   end if;
   if winner is not null then
    select jsonb_agg(case when p->>'id'=winner then p||jsonb_build_object('points',(p->>'points')::integer+1) else p end order by ordinal)
      into r.players from jsonb_array_elements(r.players) with ordinality as elem(p,ordinal);
    select p->>'name' into name from jsonb_array_elements(r.players) p where p->>'id'=winner;
    r.messages:=r.messages||jsonb_build_array(jsonb_build_object('name',name,'text','Zdobywa punkt!'));
    r.phase:='result';r.deadline:=null;
   end if;
  end if;
 elsif action not in ('read','create','join') then
  raise exception 'Nieznana akcja Pictionary.';
 end if;
 if action not in ('read','create') then
  update toowee_pictionary_private.rooms set players=r.players,phase=r.phase,turn=r.turn,choices=r.choices,
    answer=r.answer,deadline=r.deadline,strokes=r.strokes,messages=r.messages,used_words=r.used_words where code=r.code;
 end if;
 if player_count>0 then drawer:=r.players->(greatest(0,r.turn-1)%player_count)->>'id'; end if;
 return jsonb_build_object('code',r.code,'host',is_host,'me',actor,'drawer',drawer,'phase',r.phase,
  'turn',r.turn,'total',total_turns,'seconds',r.seconds,'deadline',r.deadline,
  'players',(select coalesce(jsonb_agg(p-'token'-'account' order by ordinal),'[]') from jsonb_array_elements(r.players) with ordinality as elem(p,ordinal)),
  'choices',case when actor=drawer and r.phase='choose' then r.choices else '[]'::jsonb end,
  'answer',case when r.phase='result' or (r.phase='draw' and (actor=drawer or r.deadline<=clock_timestamp())) then r.answer end,
  'messages',r.messages,'strokes',r.strokes);
end;
$$;
revoke all on function public.toowee_pictionary(text,jsonb) from public;
grant execute on function public.toowee_pictionary(text,jsonb) to anon, authenticated;
