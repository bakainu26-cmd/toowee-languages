begin;
create table if not exists public.toowee_student_material_shares (
  profile_id uuid not null references public.toowee_student_profiles(id) on delete cascade,
  set_id uuid references public.vocabulary_folders(id) on delete cascade,
  folder_id uuid references public.toowee_material_folders(id) on delete cascade,
  destination_id uuid references public.toowee_material_folders(id) on delete set null,
  check (num_nonnulls(set_id, folder_id) = 1),
  unique (profile_id,set_id),
  unique (profile_id,folder_id)
);
alter table public.toowee_student_material_shares enable row level security;
revoke all on public.toowee_student_material_shares from public, anon, authenticated;

create or replace function public.toowee_shared_materials(p_action text, p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  who uuid := auth.uid();
  profile uuid := nullif(p_data->>'profile_id','')::uuid;
  source uuid := nullif(p_data->>'id','')::uuid;
  destination uuid := nullif(p_data->>'destination_id','')::uuid;
  kind text := p_data->>'kind';
  language text := p_data->>'lang';
  source_lang text;
  recipient jsonb;
begin
  if who is null then raise exception 'Zaloguj się.'; end if;
  if p_action='share_many' then
    if jsonb_typeof(p_data->'profile_ids') is distinct from 'array' or jsonb_array_length(p_data->'profile_ids') not between 1 and 200 then
      raise exception 'Zaznacz uczniów.';
    end if;
    for recipient in select value from jsonb_array_elements(p_data->'profile_ids') loop
      perform public.toowee_shared_materials('share',(p_data-'profile_ids')||jsonb_build_object('profile_id',recipient));
    end loop;
    return '{"ok":true}';
  end if;
  if p_action in ('share','unshare') then
    if not exists(select 1 from public.toowee_student_profiles p where p.id=profile and p.owner_id=who and not p.blocked) then
      raise exception 'Wybierz aktywny profil ucznia.';
    end if;
    if p_action='unshare' then
      delete from public.toowee_student_material_shares s where s.profile_id=profile and
        ((kind='set' and s.set_id=source) or (kind='folder' and s.folder_id=source));
      return '{"ok":true}';
    end if;
    if kind='set' then
      select v.lang into source_lang from public.vocabulary_folders v where v.id=source and v.owner_id=who;
    elsif kind='folder' then
      select f.lang into source_lang from public.toowee_material_folders f where f.id=source and f.owner_id=who;
    end if;
    if source_lang is null then raise exception 'Wybierz własny materiał.'; end if;
    if destination is not null and (kind<>'set' or not exists(
      select 1 from public.toowee_material_folders f where f.id=destination and f.owner_id=who and f.profile_id=profile and f.lang=source_lang
    )) then raise exception 'Wybierz folder tego ucznia w tym samym języku.'; end if;
    if kind='set' then
      insert into public.toowee_student_material_shares(profile_id,set_id,destination_id)
      values(profile,source,destination) on conflict(profile_id,set_id) do update set destination_id=excluded.destination_id;
    else
      insert into public.toowee_student_material_shares(profile_id,folder_id)
      values(profile,source) on conflict(profile_id,folder_id) do nothing;
    end if;
    update public.toowee_student_profiles p set languages=array_append(p.languages,source_lang)
      where p.id=profile and p.languages is not null and not (source_lang=any(p.languages));
    return '{"ok":true}';
  end if;
  if p_action not in ('profile','student') then raise exception 'Nieznana operacja.'; end if;

  return (
    with recursive shares as (
      select s.*,p.owner_id
      from public.toowee_student_material_shares s join public.toowee_student_profiles p on p.id=s.profile_id
      where not p.blocked and (
        (p_action='profile' and p.id=profile and p.owner_id=who) or
        (p_action='student' and p.student_id=who and p.owner_id<>who and exists(
          select 1 from public.toowee_connections c where c.teacher_id=p.owner_id and c.student_id=who
        ))
      )
    ), tree as (
      select f.id, f.id as root_id, f.owner_id, f.name as root_name, f.lang, array[f.id] as path
      from shares s join public.toowee_material_folders f on f.id=s.folder_id and f.owner_id=s.owner_id
      where language is null or f.lang=language
      union all
      select child.id, t.root_id, t.owner_id, t.root_name, t.lang, t.path||child.id
      from tree t join public.toowee_material_folders child on child.parent_id=t.id and child.owner_id=t.owner_id and child.lang=t.lang
      where not child.id=any(t.path)
    ), links as (
      select s.set_id, s.destination_id as folder_id, s.owner_id, true as direct from shares s where s.set_id is not null
      union all
      select ms.set_id,t.root_id,t.owner_id,false from tree t join public.toowee_material_sets ms on ms.folder_id=t.id
    ), sets as (
      select distinct on (v.id) v.id,v.name,v.lang,v.owner_id,l.folder_id,l.direct
      from links l join public.vocabulary_folders v on v.id=l.set_id and v.owner_id=l.owner_id
      where language is null or v.lang=language
      order by v.id,l.direct desc,l.folder_id
    ), folders as (
      select distinct root_id as id,root_name as name,lang from tree
    ), words as (
      select w.* from public.vocabulary_words w join sets s on s.id=w.folder_id and s.owner_id=w.owner_id
    )
    select jsonb_build_object(
      'sets',coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('shared',true,'words',(select count(*) from words w where w.folder_id=s.id)) order by s.name) from sets s),'[]'::jsonb),
      'folders',coalesce((select jsonb_agg(to_jsonb(f)||'{"shared":true}'::jsonb order by f.name) from folders f),'[]'::jsonb),
      'words',coalesce((select jsonb_agg(to_jsonb(w)||'{"shared":true}'::jsonb order by w.created_at,w.id) from words w),'[]'::jsonb)
    )
  );
end;
$$;
revoke all on function public.toowee_shared_materials(text,jsonb) from public, anon;
grant execute on function public.toowee_shared_materials(text,jsonb) to authenticated;
commit;
