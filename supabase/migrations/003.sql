update storage.buckets set allowed_mime_types=array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain'] where id='resumes' and not public;
create policy resume_name_guard on storage.objects as restrictive for insert to authenticated with check(bucket_id <> 'resumes' or name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.](pdf|docx|txt)$');
create table public.ai_restrictions(user_id uuid primary key references auth.users(id) on delete cascade,created_at timestamptz default now());
alter table public.ai_restrictions enable row level security;
revoke all on public.ai_restrictions from anon,authenticated;
create function public.manage_ai(subject uuid,paused boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from auth.users where id=auth.uid() and raw_app_meta_data->>'role'='admin') or subject=auth.uid() then raise exception 'Forbidden';end if;
 if paused then insert into public.ai_restrictions(user_id) values(subject) on conflict do nothing;
 else delete from public.ai_restrictions where user_id=subject;end if;
 insert into public.admin_audit_logs(event,payload) values(case when paused then 'Pause user AI' else 'Resume user AI' end,jsonb_build_object('subject',subject));
end$$;
create function public.admin_summary() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from auth.users where id=auth.uid() and raw_app_meta_data->>'role'='admin') then raise exception 'Forbidden';end if;
 return jsonb_build_object('accounts',(select coalesce(jsonb_agg(t),'[]') from (select u.id,u.last_sign_in_at,r.user_id is not null as paused from auth.users u left join public.ai_restrictions r on u.id=r.user_id where u.id<>auth.uid() order by u.created_at desc limit 100)t),
 'audit',(select jsonb_agg(t) from (select event,user_id,created_at,payload from public.admin_audit_logs order by created_at desc limit 50)t),
 'Requests today',(select count(*) from public.ai_calls where created_at>=current_date));
end$$;
revoke execute on function public.manage_ai(uuid,boolean),public.admin_summary() from public,anon;
grant execute on function public.manage_ai(uuid,boolean),public.admin_summary() to authenticated;
create or replace function public.reserve_call() returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or exists(select from public.ai_restrictions where user_id=auth.uid()) or not (select ai_enabled from public.platform_settings) then return false;end if;
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
 if (select count(*) from public.ai_calls where user_id=auth.uid() and created_at>now()-interval '1 day')>=30 or (select count(*) from public.ai_calls where user_id=auth.uid() and created_at>now()-interval '1 minute')>=5 then return false;end if;
 insert into public.ai_calls(user_id) values(auth.uid());return true;
end$$;
