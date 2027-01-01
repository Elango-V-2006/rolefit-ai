create function public.touch_row() returns trigger language plpgsql set search_path='' as $$begin new.updated_at=now(); return new;end$$;
create table public.profiles (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 display_name text, unique(id,user_id), unique(user_id));
 create index on public.profiles(user_id,created_at desc);
 create trigger touch before update on public.profiles for each row execute function public.touch_row();
 alter table public.profiles enable row level security;
 revoke all on public.profiles from anon,authenticated;
grant select,insert,update,delete on public.profiles to authenticated;
 create policy owner on public.profiles to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.resumes (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 title text, body text, object_path text, unique(id,user_id));
 create index on public.resumes(user_id,created_at desc);
 create trigger touch before update on public.resumes for each row execute function public.touch_row();
 alter table public.resumes enable row level security;
 revoke all on public.resumes from anon,authenticated;
grant select,insert,update,delete on public.resumes to authenticated;
 create policy owner on public.resumes to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.resume_sections (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 resumes_id uuid not null, foreign key (resumes_id,user_id) references public.resumes(id,user_id) on delete cascade, heading text, body text, position int, unique(id,user_id));
 create index on public.resume_sections(user_id,created_at desc);
 create trigger touch before update on public.resume_sections for each row execute function public.touch_row();
 alter table public.resume_sections enable row level security;
 revoke all on public.resume_sections from anon,authenticated;
create index on public.resume_sections(resumes_id,user_id);
grant select,insert,update,delete on public.resume_sections to authenticated;
 create policy owner on public.resume_sections to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.resume_analyses (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 resumes_id uuid not null, foreign key (resumes_id,user_id) references public.resumes(id,user_id) on delete cascade, score smallint check(score between 0 and 100), unique(id,user_id));
 create index on public.resume_analyses(user_id,created_at desc);
 create trigger touch before update on public.resume_analyses for each row execute function public.touch_row();
 alter table public.resume_analyses enable row level security;
 revoke all on public.resume_analyses from anon,authenticated;
create index on public.resume_analyses(resumes_id,user_id);
grant select,insert,update,delete on public.resume_analyses to authenticated;
 create policy owner on public.resume_analyses to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.job_descriptions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 company text, title text, body text, unique(id,user_id));
 create index on public.job_descriptions(user_id,created_at desc);
 create trigger touch before update on public.job_descriptions for each row execute function public.touch_row();
 alter table public.job_descriptions enable row level security;
 revoke all on public.job_descriptions from anon,authenticated;
grant select,insert,update,delete on public.job_descriptions to authenticated;
 create policy owner on public.job_descriptions to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.job_match_results (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 resume_analyses_id uuid not null, foreign key (resume_analyses_id,user_id) references public.resume_analyses(id,user_id) on delete cascade, job_descriptions_id uuid not null, foreign key (job_descriptions_id,user_id) references public.job_descriptions(id,user_id) on delete cascade, score smallint check(score between 0 and 100), unique(id,user_id));
 create index on public.job_match_results(user_id,created_at desc);
 create trigger touch before update on public.job_match_results for each row execute function public.touch_row();
 alter table public.job_match_results enable row level security;
 revoke all on public.job_match_results from anon,authenticated;
create index on public.job_match_results(resume_analyses_id,user_id);
create index on public.job_match_results(job_descriptions_id,user_id);
grant select,insert,update,delete on public.job_match_results to authenticated;
 create policy owner on public.job_match_results to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.extracted_skills (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 resume_analyses_id uuid not null, foreign key (resume_analyses_id,user_id) references public.resume_analyses(id,user_id) on delete cascade, skill text, evidence text, unique(id,user_id));
 create index on public.extracted_skills(user_id,created_at desc);
 create trigger touch before update on public.extracted_skills for each row execute function public.touch_row();
 alter table public.extracted_skills enable row level security;
 revoke all on public.extracted_skills from anon,authenticated;
create index on public.extracted_skills(resume_analyses_id,user_id);
grant select,insert,update,delete on public.extracted_skills to authenticated;
 create policy owner on public.extracted_skills to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.skill_gaps (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 job_match_results_id uuid not null, foreign key (job_match_results_id,user_id) references public.job_match_results(id,user_id) on delete cascade, skill text, unique(id,user_id));
 create index on public.skill_gaps(user_id,created_at desc);
 create trigger touch before update on public.skill_gaps for each row execute function public.touch_row();
 alter table public.skill_gaps enable row level security;
 revoke all on public.skill_gaps from anon,authenticated;
create index on public.skill_gaps(job_match_results_id,user_id);
grant select,insert,update,delete on public.skill_gaps to authenticated;
 create policy owner on public.skill_gaps to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.improvement_suggestions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 resumes_id uuid not null, foreign key (resumes_id,user_id) references public.resumes(id,user_id) on delete cascade, original text, replacement text, unique(id,user_id));
 create index on public.improvement_suggestions(user_id,created_at desc);
 create trigger touch before update on public.improvement_suggestions for each row execute function public.touch_row();
 alter table public.improvement_suggestions enable row level security;
 revoke all on public.improvement_suggestions from anon,authenticated;
create index on public.improvement_suggestions(resumes_id,user_id);
grant select,insert,update,delete on public.improvement_suggestions to authenticated;
 create policy owner on public.improvement_suggestions to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.interview_questions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 resumes_id uuid not null, foreign key (resumes_id,user_id) references public.resumes(id,user_id) on delete cascade, question text, unique(id,user_id));
 create index on public.interview_questions(user_id,created_at desc);
 create trigger touch before update on public.interview_questions for each row execute function public.touch_row();
 alter table public.interview_questions enable row level security;
 revoke all on public.interview_questions from anon,authenticated;
create index on public.interview_questions(resumes_id,user_id);
grant select,insert,update,delete on public.interview_questions to authenticated;
 create policy owner on public.interview_questions to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.interview_sessions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 resumes_id uuid not null, foreign key (resumes_id,user_id) references public.resumes(id,user_id) on delete cascade, started_at timestamptz default now(), unique(id,user_id));
 create index on public.interview_sessions(user_id,created_at desc);
 create trigger touch before update on public.interview_sessions for each row execute function public.touch_row();
 alter table public.interview_sessions enable row level security;
 revoke all on public.interview_sessions from anon,authenticated;
create index on public.interview_sessions(resumes_id,user_id);
grant select,insert,update,delete on public.interview_sessions to authenticated;
 create policy owner on public.interview_sessions to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.interview_answers (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 interview_sessions_id uuid not null, foreign key (interview_sessions_id,user_id) references public.interview_sessions(id,user_id) on delete cascade, interview_questions_id uuid not null, foreign key (interview_questions_id,user_id) references public.interview_questions(id,user_id) on delete cascade, answer text, unique(id,user_id));
 create index on public.interview_answers(user_id,created_at desc);
 create trigger touch before update on public.interview_answers for each row execute function public.touch_row();
 alter table public.interview_answers enable row level security;
 revoke all on public.interview_answers from anon,authenticated;
create index on public.interview_answers(interview_sessions_id,user_id);
create index on public.interview_answers(interview_questions_id,user_id);
grant select,insert,update,delete on public.interview_answers to authenticated;
 create policy owner on public.interview_answers to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.resume_versions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 resumes_id uuid not null, foreign key (resumes_id,user_id) references public.resumes(id,user_id) on delete cascade, title text, unique(id,user_id));
 create index on public.resume_versions(user_id,created_at desc);
 create trigger touch before update on public.resume_versions for each row execute function public.touch_row();
 alter table public.resume_versions enable row level security;
 revoke all on public.resume_versions from anon,authenticated;
create index on public.resume_versions(resumes_id,user_id);
grant select,insert,update,delete on public.resume_versions to authenticated;
 create policy owner on public.resume_versions to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.job_applications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 company text not null, title text not null, status text check(status in ('Interested','Applied','Assessment','Interview scheduled','Interview completed','Offer received','Rejected')), applied date, interview timestamptz, notes text, description text, unique(id,user_id));
 create index on public.job_applications(user_id,created_at desc);
 create trigger touch before update on public.job_applications for each row execute function public.touch_row();
 alter table public.job_applications enable row level security;
 revoke all on public.job_applications from anon,authenticated;
grant select,insert,update,delete on public.job_applications to authenticated;
 create policy owner on public.job_applications to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.career_conversations (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 title text, unique(id,user_id));
 create index on public.career_conversations(user_id,created_at desc);
 create trigger touch before update on public.career_conversations for each row execute function public.touch_row();
 alter table public.career_conversations enable row level security;
 revoke all on public.career_conversations from anon,authenticated;
grant select,insert,update,delete on public.career_conversations to authenticated;
 create policy owner on public.career_conversations to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.career_messages (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 career_conversations_id uuid not null, foreign key (career_conversations_id,user_id) references public.career_conversations(id,user_id) on delete cascade, body text, unique(id,user_id));
 create index on public.career_messages(user_id,created_at desc);
 create trigger touch before update on public.career_messages for each row execute function public.touch_row();
 alter table public.career_messages enable row level security;
 revoke all on public.career_messages from anon,authenticated;
create index on public.career_messages(career_conversations_id,user_id);
grant select,insert,update,delete on public.career_messages to authenticated;
 create policy owner on public.career_messages to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.user_activity (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 event text, unique(id,user_id));
 create index on public.user_activity(user_id,created_at desc);
 create trigger touch before update on public.user_activity for each row execute function public.touch_row();
 alter table public.user_activity enable row level security;
 revoke all on public.user_activity from anon,authenticated;
grant select,insert,update,delete on public.user_activity to authenticated;
 create policy owner on public.user_activity to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.notifications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 body text, seen boolean default false, unique(id,user_id));
 create index on public.notifications(user_id,created_at desc);
 create trigger touch before update on public.notifications for each row execute function public.touch_row();
 alter table public.notifications enable row level security;
 revoke all on public.notifications from anon,authenticated;
grant select,insert,update,delete on public.notifications to authenticated;
 create policy owner on public.notifications to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create table public.admin_audit_logs (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), payload jsonb not null default '{}',
 event text, unique(id,user_id));
 create index on public.admin_audit_logs(user_id,created_at desc);
 create trigger touch before update on public.admin_audit_logs for each row execute function public.touch_row();
 alter table public.admin_audit_logs enable row level security;
 revoke all on public.admin_audit_logs from anon,authenticated;
create table public.platform_settings(id boolean primary key check(id), ai_enabled boolean not null default true);
insert into public.platform_settings values(true,true);
alter table public.platform_settings enable row level security;
grant select on public.platform_settings to authenticated;
create policy readable on public.platform_settings for select to authenticated using(true);
create function public.metrics(enabled boolean default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin' then raise exception 'Forbidden'; end if;
 if enabled is not null then update public.platform_settings set ai_enabled=enabled; end if;
 insert into public.admin_audit_logs(event) values(coalesce('AI enabled '||enabled::text,'View metrics'));
 return jsonb_build_object('Users',(select count(*) from auth.users),'Active this week',(select count(*) from auth.users where last_sign_in_at>now()-interval '7 days'),'Analyses',(select count(*) from public.resume_analyses),'Applications',(select count(*) from public.job_applications),'AI enabled',(select ai_enabled from public.platform_settings),'AI requests',(select count(*) from public.user_activity where event='AI'),'Errors',(select count(*) from public.user_activity where event='Error'));
end$$;
create function public.remove_account() returns void language sql security definer set search_path='' as $$delete from auth.users where id=auth.uid()$$;
revoke execute on function public.remove_account(),public.metrics(boolean) from public,anon;
grant execute on function public.remove_account(),public.metrics(boolean) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit) values('resumes','resumes',false,4194304);
create policy private_docs on storage.objects to authenticated using(bucket_id='resumes' and (storage.foldername(name))[1]=auth.uid()::text) with check(bucket_id='resumes' and (storage.foldername(name))[1]=auth.uid()::text and lower(storage.extension(name)) in ('pdf','docx','txt'));
