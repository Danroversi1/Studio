-- Append one episode to the exact script the editor previewed. The existing
-- screenplay and revision RPCs still enforce permissions and author the audit log.
begin;
create or replace function public.screenplay_append_episode(
  p_project uuid, p_episode text, p_expected_parent uuid, p_expected_base uuid, p_change_summary text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  script_id uuid; previous_id uuid; previous_body text; saved_id uuid; episode_no text;
  marker constant text := '^[[:blank:]]*#+[[:blank:]]*episode[[:blank:]]+([0-9]+)\M';
begin
  script_id := public.open_screenplay(p_project);
  select id, content->>'body' into previous_id, previous_body
    from public.versions where entity_id = script_id order by version_number desc limit 1;
  if previous_id is distinct from p_expected_parent then
    raise exception 'The script changed. Review the latest revision and paste again.' using errcode = 'PT409';
  end if;

  episode_no := ltrim((regexp_match(p_episode,
    '^#[[:blank:]]+episode[[:blank:]]+([0-9]{1,3})[[:blank:]]+[—–-][[:blank:]]+[^[:space:]]', 'i'))[1], '0');
  if coalesce(episode_no, '') = '' or
     (select count(*) from regexp_matches(p_episode, marker, 'gin')) <> 1 then
    raise exception 'Paste one numbered Fountain episode.' using errcode = '22023';
  end if;
  if exists (select 1 from regexp_matches(previous_body, marker, 'gin') as h(parts)
             where ltrim(parts[1], '0') = episode_no) then
    raise exception 'That episode number is already in the script.' using errcode = 'PT409';
  end if;

  saved_id := public.create_revision(script_id, jsonb_build_object('body',
    case when coalesce(previous_body, '') = '' then p_episode else previous_body || E'\n\n' || p_episode end),
    p_change_summary, previous_id, p_expected_base, '{}', 'submitted');

  -- create_revision now holds the same entity lock as ordinary saves and approvals.
  -- A writer may have won between our first read and that lock. Check again in a
  -- fresh statement and roll back this revision and its audit entry on conflict.
  if (select id from public.versions where entity_id = script_id and id <> saved_id
      order by version_number desc limit 1) is distinct from p_expected_parent
     or (select current_version_id from public.entities where id = script_id) is distinct from p_expected_base then
    raise exception 'The script changed. Review the latest revision and paste again.' using errcode = 'PT409';
  end if;
  return saved_id;
end $$;
revoke all on function public.screenplay_append_episode(uuid, text, uuid, uuid, text) from public, anon;
grant execute on function public.screenplay_append_episode(uuid, text, uuid, uuid, text) to authenticated;
commit;
