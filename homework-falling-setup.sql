alter table public.toowee_homework drop constraint toowee_homework_kind_check;
alter table public.toowee_homework add constraint toowee_homework_kind_check
  check (kind in ('quiz','write','saper','dice','match','memory','falling'));

do $migration$
declare
  source text := pg_get_functiondef('public.toowee_homework_rpc(text,jsonb)'::regprocedure);
  patch text[];
begin
  foreach patch slice 1 in array array[
    array[$old$not in('quiz','write','saper','dice','match','memory')$old$, $new$not in('quiz','write','saper','dice','match','memory','falling')$new$],
    array[$old$  if p_data->>'kind'='quiz' then$old$, $new$  if p_data->>'kind'='falling' and (p_data->>'goal'='game' or (p_data->>'goal'='questions' and amount>jsonb_array_length(words))) then
   raise exception 'Sprawdź warunek ukończenia i liczbę wybranych słówek.';
  end if;
  if p_data->>'kind' in('quiz','falling') then$new$],
    array[$old$    if jsonb_array_length(options)=0 then raise exception 'Quiz$old$, $new$    if p_data->>'kind'='falling' then
     select coalesce(jsonb_agg(label),'[]') into options from (
      select label from (
       select value as label from jsonb_array_elements_text(options)
       union select c->>'answer' from jsonb_array_elements(words)c
      ) labels where btrim(label)<>'' and not public.toowee_answer_equal(label,item->>'answer')
      order by random() limit 2
     ) choices;
    end if;
    if jsonb_array_length(options)=0 then raise exception 'Quiz$new$],
    array[$old$   if h.kind='quiz' then
    n:=$old$, $new$   if h.kind='falling' and p_data->>'timeout'='true' then
    answer_text:='Brak odpowiedzi';
   elsif h.kind in('quiz','falling') then
    n:=$new$],
    array[$old$   passed:=public.toowee_answer_equal(answer_text,q->>'answer');
   if not passed and h.kind='write'$old$, $new$   passed:=not (h.kind='falling' and coalesce(p_data->>'timeout','')='true') and public.toowee_answer_equal(answer_text,q->>'answer');
   if not passed and h.kind='write'$new$],
    array[$old$ if h.kind='quiz' and jsonb_array_length(a.options)=0$old$, $new$ if h.kind in('quiz','falling') and jsonb_array_length(a.options)=0$new$],
    array[$old$case when h.kind='saper' then 'write' else h.kind end$old$, $new$case when h.kind='saper' then 'write' when h.kind='falling' then 'quiz' else h.kind end$new$]
  ] loop
    if (length(source)-length(replace(source, patch[1], ''))) <> length(patch[1]) then
      raise exception 'Unexpected homework RPC definition; migration stopped.';
    end if;
    source := replace(source, patch[1], patch[2]);
  end loop;
  execute source;
end $migration$;
