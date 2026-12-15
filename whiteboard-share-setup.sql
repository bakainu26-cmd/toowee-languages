create schema if not exists toowee_board_sharing;
revoke all on schema toowee_board_sharing from public, anon, authenticated;

create table if not exists toowee_board_sharing.invites (
  board_id uuid primary key references public.toowee_boards(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  student_id uuid references auth.users(id) on delete cascade
);
alter table toowee_board_sharing.invites enable row level security;
alter table toowee_board_sharing.invites add column if not exists guest_key uuid;

-- Each link has one recipient, either an existing account or the browser
-- that first opens the link as a guest.
create or replace function public.toowee_board_share(action text, payload jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  caller uuid := auth.uid();
  target_id uuid := (payload->>'id')::uuid;
  token_id uuid := (payload->>'token')::uuid;
  browser_key uuid := (payload->>'guest_key')::uuid;
  board public.toowee_boards%rowtype;
  invite toowee_board_sharing.invites%rowtype;
begin
  if caller is null and (
    action not in ('join','load','save') or browser_key is null
    or not exists(select 1 from toowee_board_sharing.invites i where i.board_id=target_id and i.token=token_id)
  ) then raise exception 'Brak dostępu do tablicy.'; end if;
  select * into board from public.toowee_boards b where b.id=target_id for update;
  if not found then raise exception 'Brak dostępu do tablicy.'; end if;

  if action='invite' then
    if caller is null or board.owner_id<>caller or not exists (
      select 1 from public.toowee_accounts where id=caller and role in ('teacher','admin')
    ) then raise exception 'Możesz udostępnić tylko własną tablicę.'; end if;
    insert into toowee_board_sharing.invites(board_id) values(target_id)
    on conflict (board_id) do nothing;
    select * into invite from toowee_board_sharing.invites i where i.board_id=target_id;
    return jsonb_build_object('token',invite.token);
  end if;

  select * into invite from toowee_board_sharing.invites i
    where i.board_id=target_id and i.token=token_id for update;
  if not found then raise exception 'Brak dostępu do tablicy.'; end if;
  if browser_key is null and caller<>board.owner_id and (
    invite.guest_key is not null or (invite.student_id is not null and invite.student_id<>caller)
    or exists (
      select 1 from public.toowee_student_profiles p where p.id=board.profile_id
        and (p.blocked or (p.student_id is not null and p.student_id not in (caller,board.owner_id)))
    )
    or exists (
      select 1 from public.toowee_board_hidden h where h.board_id=target_id and h.user_id=caller
    )
  ) then raise exception 'Brak dostępu do tablicy.'; end if;

  if browser_key is not null then
    if invite.student_id is not null
      or (invite.guest_key is not null and invite.guest_key<>browser_key)
      or exists(select 1 from public.toowee_student_profiles p where p.id=board.profile_id and p.blocked)
    then raise exception 'Brak dostępu do tablicy.'; end if;
    if action='join' and invite.guest_key is null then
      update toowee_board_sharing.invites set guest_key=browser_key where board_id=target_id;
    elsif invite.guest_key is distinct from browser_key then
      raise exception 'Najpierw otwórz link udostępniony przez nauczyciela.';
    end if;
  elsif action='join' then
    if caller<>board.owner_id and invite.student_id is null then
      update toowee_board_sharing.invites set student_id=caller where board_id=target_id;
    end if;
  elsif invite.student_id is distinct from caller and board.owner_id<>caller then
    raise exception 'Najpierw otwórz link udostępniony przez nauczyciela.';
  end if;

  if action='save' then
    if board.revision is distinct from (payload->>'revision')::int then
      raise exception 'Tablica zmieniła się na drugim urządzeniu. Odśwież widok przed zapisem.';
    end if;
    if jsonb_typeof(payload->'slides') is distinct from 'array'
       or jsonb_array_length(payload->'slides') not between 1 and 200
       or length((payload->'slides')::text)>25000000 then
      raise exception 'Tablica może mieć 1–200 slajdów i maksymalnie 25 MB.';
    end if;
    update public.toowee_boards set slides=payload->'slides',revision=revision+1,updated_at=now()
    where id=target_id returning * into board;
  elsif action not in ('load','join') then
    raise exception 'Nieznana operacja.';
  end if;
  return to_jsonb(board);
end;
$$;
revoke all on function public.toowee_board_share(text,jsonb) from public, anon;
grant execute on function public.toowee_board_share(text,jsonb) to anon, authenticated;

create or replace function public.toowee_board_realtime_access(room_topic text)
returns boolean language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  target_id uuid;
  caller uuid := auth.uid();
begin
  if caller is null or room_topic is null or room_topic !~ '^toowee-board:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  then return false; end if;
  target_id:=substring(room_topic from 14)::uuid;
  return exists(
    select 1 from public.toowee_boards b
    left join public.toowee_student_profiles p on p.id=b.profile_id
    left join toowee_board_sharing.invites i on i.board_id=b.id
    where b.id=target_id and (
      b.owner_id=caller or (
        not exists(select 1 from public.toowee_board_hidden h where h.board_id=b.id and h.user_id=caller)
        and (
          (p.student_id=caller and not p.blocked)
          or (i.student_id=caller and not coalesce(p.blocked,false)
              and (p.student_id is null or p.student_id in (caller,b.owner_id)))
        )
      )
    )
  );
end;
$$;
revoke all on function public.toowee_board_realtime_access(text) from public, anon;
grant execute on function public.toowee_board_realtime_access(text) to authenticated;
