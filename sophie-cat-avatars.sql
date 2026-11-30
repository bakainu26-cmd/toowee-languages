-- Additive, room-scoped avatar IDs only. No new public table access.
alter table public.sophie_participants add column if not exists avatar smallint not null default 1 check(avatar between 1 and 6);
do $patch$
declare src text;old text;replacement text;
begin
 src:=pg_get_functiondef('public.toowee_sophie(text,jsonb)'::regprocedure);
 if position('Wybierz kotka od 1 do 6.' in src)>0 then return;end if;
 old:=' if p_action=''join'' and not host then';
 replacement:=old||E'\n  if p_data ? ''avatar'' and coalesce(p_data->>''avatar'','''') !~ ''^[1-6]$'' then raise exception ''Wybierz kotka od 1 do 6.'';end if;';
 if position(old in src)=0 then raise exception 'Missing Sophie join anchor';end if;
 src:=replace(src,old,replacement);
 old:='insert into public.sophie_participants(room_id,account_id,guest_hash,nickname) values(room.id,who,secret_hash,nick)';
 replacement:='insert into public.sophie_participants(room_id,account_id,guest_hash,nickname,avatar) values(room.id,who,secret_hash,nick,coalesce((p_data->>''avatar'')::smallint,1))';
 if position(old in src)=0 then raise exception 'Missing participant insert';end if;
 src:=replace(src,old,replacement);
 old:=' if not host and not member then raise exception';
 replacement:=E' if p_action=''join'' and member and room.status=''lobby'' and p_data ? ''avatar'' then update public.sophie_participants set avatar=(p_data->>''avatar'')::smallint where room_id=room.id and player_id=pid;end if;\n'||old;
 if position(old in src)=0 then raise exception 'Missing membership anchor';end if;
 src:=replace(src,old,replacement);
 old:='''name'',nickname,''score'',score';
 if position(old in src)=0 then raise exception 'Missing ranking anchor';end if;
 src:=replace(src,old,'''name'',nickname,''avatar'',avatar,''score'',score');
 old:='select p.player_id,p.public_id,p.nickname,p.joined_at,public.sophie_game_score';
 if position(old in src)=0 then raise exception 'Missing ranking projection';end if;
 src:=replace(src,old,'select p.player_id,p.public_id,p.nickname,p.avatar,p.joined_at,public.sophie_game_score');
 execute src;
end $patch$;
