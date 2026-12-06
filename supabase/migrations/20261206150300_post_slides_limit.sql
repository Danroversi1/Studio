-- STUDIO — posts can hold up to 16 slides (news carousels add context slides and up to four
-- characters; the code caps them at 14). Applied live 2026-12-06 (recorded version may differ).
begin;
alter table public.character_posts drop constraint if exists character_posts_slides_check;
alter table public.character_posts add constraint character_posts_slides_check check (jsonb_typeof(slides) = 'array' and jsonb_array_length(slides) between 1 and 16);
create or replace function public.post_edit(p_project uuid, p_post uuid, p_slides jsonb, p_checks jsonb, p_version integer)
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; p public.character_posts;
begin
  v_uid := public.studio_require(p_project, 3, 'develop a character');
  select * into p from public.character_posts where id = p_post and project_id = p_project for update;
  if p.id is null then raise exception 'Post not found.' using errcode = 'PT404'; end if;
  if p.version <> p_version then raise exception 'Someone changed this post. Reload to see the latest.' using errcode = 'PT409'; end if;
  if jsonb_typeof(p_slides) <> 'array' or jsonb_array_length(p_slides) not between 1 and 16 then raise exception 'Bad slides.' using errcode = '22023'; end if;
  update public.character_posts set slides = p_slides, checks = coalesce(p_checks, '[]'::jsonb), version = version + 1,
         status = case when status = 'approved' then 'draft' else status end, updated_at = now()
   where id = p_post;
  return p.version + 1;
end $$;
commit;
