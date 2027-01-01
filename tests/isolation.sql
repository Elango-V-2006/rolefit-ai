begin;
select set_config('test.owner',gen_random_uuid()::text,true),set_config('test.other',gen_random_uuid()::text,true);
insert into auth.users(id) values(current_setting('test.owner')::uuid),(current_setting('test.other')::uuid);
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.owner'),true);
insert into public.resumes(title) values('Isolation test');
insert into public.job_applications(title,company,status) values('Test','Example','Applied');
do $$begin
if (select count(*) from public.resumes)<>1 then raise exception 'write failed';end if;
for i in 1..5 loop if not public.reserve_call() then raise exception 'quota early';end if;end loop;
if public.reserve_call() then raise exception 'quota failure';end if;
end$$;
select set_config('request.jwt.claim.sub',current_setting('test.other'),true);
do $$begin
if exists(select from public.resumes) or exists(select from public.job_applications) then raise exception 'data visible';end if;
begin perform public.metrics();raise exception 'admin allowed';exception when others then if sqlerrm<>'Forbidden' then raise;end if;end;
end$$;
select 'isolation and quota assertions passed' as verified;
rollback;
