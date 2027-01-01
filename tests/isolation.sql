begin;
select set_config('test.owner',gen_random_uuid()::text,true),set_config('test.other',gen_random_uuid()::text,true);
insert into auth.users(id) values(current_setting('test.owner')::uuid),(current_setting('test.other')::uuid);
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.owner'),true);
insert into public.resumes(title) values('Isolation test');
insert into public.job_applications(title,company,status) values('Test','Example','Applied');
insert into public.career_conversations(id,title) values(current_setting('test.owner')::uuid,'QA');
insert into public.career_messages(career_conversations_id,body) values(current_setting('test.owner')::uuid,'Private');
insert into public.resumes(id,title) values(current_setting('test.owner')::uuid,'Sample');
insert into public.interview_sessions(resumes_id) values(current_setting('test.owner')::uuid);
do $$begin
if (select count(*) from public.resumes)<>2 then raise exception 'write failed';end if;
for i in 1..5 loop if not public.reserve_call() then raise exception 'quota early';end if;end loop;
if public.reserve_call() then raise exception 'quota failure';end if;
end$$;
select set_config('request.jwt.claim.sub',current_setting('test.other'),true);
do $$begin
if exists(select from public.resumes) or exists(select from public.job_applications) or exists(select from public.career_messages) or exists(select from public.interview_sessions) then raise exception 'data visible';end if;
begin perform public.metrics();raise exception 'admin allowed';exception when others then if sqlerrm<>'Forbidden' then raise;end if;end;
end$$;
do $$begin
 begin perform public.admin_summary();raise exception 'admin allowed';exception when others then if sqlerrm<>'Forbidden' then raise;end if;end;
end$$;
reset role;
update auth.users set raw_app_meta_data='{"role":"admin"}' where id=current_setting('test.other')::uuid;
set local role authenticated;
do $$begin
 if public.admin_summary()->'accounts' is null then raise exception 'admin failed';end if;
 perform public.manage_ai(current_setting('test.owner')::uuid,true);
end$$;
reset role;
do $$begin
 if not exists(select from public.admin_audit_logs where user_id=current_setting('test.other')::uuid) then raise exception 'missing audit'; end if;
end$$;
select 'isolation and quota assertions passed' as verified;
rollback;
