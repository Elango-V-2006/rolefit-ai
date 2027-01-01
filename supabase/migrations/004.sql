-- Allow retries after storage deletion without publishing broken download links.
alter table public.resumes add column deleting boolean not null default false;
create index if not exists calls_by_time on public.ai_calls(created_at);
create index if not exists audit_by_time on public.admin_audit_logs(created_at);
create or replace function public.metrics(enabled boolean default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from auth.users where id=auth.uid() and raw_app_meta_data->>'role'='admin') then raise exception 'Forbidden'; end if;
 if enabled is not null then update public.platform_settings set ai_enabled=enabled; end if;
 insert into public.admin_audit_logs(event) values(coalesce('AI enabled '||enabled::text,'View metrics'));
 return jsonb_build_object('Users',(select count(*) from auth.users),
 'Active this week',(select count(*) from auth.users where last_sign_in_at>now()-interval '7 days'),
 'Analyses',(select count(*) from public.resume_analyses),
 'Applications',(select count(*) from public.job_applications),
 'AI enabled',(select ai_enabled from public.platform_settings),
 'AI requests',(select count(*) from public.ai_calls),
 'Errors',(select count(*) from public.user_activity where event='Error'));
end$$;

create function public.admin_window(since_date date, until_date date) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
begin
 if not exists(select from auth.users where id=auth.uid() and raw_app_meta_data->>'role'='admin') then raise exception 'Forbidden'; end if;
 if until_date<since_date or until_date-since_date>365 then raise exception 'Invalid dates'; end if;
 return jsonb_build_object(
 'Registrations',(select count(*) from auth.users where created_at>=since_date and created_at<until_date+1),
 'Analyses in range',(select count(*) from public.resume_analyses where created_at>=since_date and created_at<until_date+1),
 'Applications in range',(select count(*) from public.job_applications where created_at>=since_date and created_at<until_date+1),
 'Requests in range',(select count(*) from public.ai_calls where created_at>=since_date and created_at<until_date+1),
 'AI users in range',(select count(distinct user_id) from public.ai_calls where created_at>=since_date and created_at<until_date+1),
 'Reported errors',(select count(*) from public.user_activity where event='Error' and created_at>=since_date and created_at<until_date+1),
 'daily',(select coalesce(jsonb_agg(t),'[]') from (select created_at::date as day,count(*) as requests from public.ai_calls where created_at>=since_date and created_at<until_date+1 group by 1 order by 1 desc)t));
end$$;
revoke all on function public.admin_window(date,date) from public,anon;
grant execute on function public.admin_window(date,date) to authenticated;
