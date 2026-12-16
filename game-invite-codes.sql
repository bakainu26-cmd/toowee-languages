begin;
create schema if not exists toowee_game_invites;
revoke all on schema toowee_game_invites from public, anon, authenticated;

create table if not exists toowee_game_invites.codes (
  pin integer primary key check (pin between 100000 and 999999),
  kind text not null,
  room_code text not null,
  unique (kind, room_code)
);
alter table toowee_game_invites.codes enable row level security;

create or replace function toowee_game_invites.active_owner(p_kind text, p_room text)
returns uuid language sql stable set search_path = '' as $$
  select case p_kind
    when 'sophie' then (select host_id from public.sophie_rooms where code=p_room and status<>'finished' and expires_at>now())
    when 'collections' then (select host_id from public.toowee_collection_rooms where code=p_room and status<>'finished')
    when 'dice' then (select host_id from public.toowee_dice_sessions where code=p_room and status='playing' and expires_at>now())
    when 'pictionary' then (select host from toowee_pictionary_private.rooms where code=p_room and phase<>'finished' and expires_at>now())
    when 'homework' then (select owner_id from public.toowee_homework where code=p_room and not disabled and (deadline is null or deadline>now()))
  end
$$;

create or replace function public.toowee_game_invite_create(p_kind text, p_room text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  assigned integer;
begin
  if auth.uid() is null or auth.uid() is distinct from toowee_game_invites.active_owner(p_kind, p_room) then
    raise exception 'Ten pokój jest niedostępny.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_kind || ':' || p_room, 0));
  select pin into assigned from toowee_game_invites.codes where kind=p_kind and room_code=p_room;
  if assigned is not null then return assigned::text; end if;
  for attempt in 1..32 loop
    insert into toowee_game_invites.codes(pin, kind, room_code)
    values (100000 + floor(random()*900000)::integer, p_kind, p_room)
    on conflict do nothing returning pin into assigned;
    if assigned is not null then return assigned::text; end if;
  end loop;
  raise exception 'Nie udało się przydzielić kodu gry.';
end
$$;

create or replace function public.toowee_game_invite_resolve(p_pin text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('kind',kind,'code',room_code)
  from toowee_game_invites.codes
  where pin = case when p_pin ~ '^[0-9]{6}$' then p_pin::integer end
    and toowee_game_invites.active_owner(kind,room_code) is not null
$$;

revoke all on function public.toowee_game_invite_create(text,text) from public, anon, authenticated;
revoke all on function public.toowee_game_invite_resolve(text) from public, anon, authenticated;
grant execute on function public.toowee_game_invite_create(text,text) to authenticated;
grant execute on function public.toowee_game_invite_resolve(text) to anon, authenticated;
commit;
