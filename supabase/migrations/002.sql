create table public.ai_calls(id bigint generated always as identity primary key, user_id uuid not null references auth.users on delete cascade, created_at timestamptz default now());
create index on public.ai_calls(user_id,created_at);
alter table public.ai_calls enable row level security;
create function public.reserve_call() returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not (select ai_enabled from public.platform_settings) then return false;end if;
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
 if (select count(*) from public.ai_calls where user_id=auth.uid() and created_at>now()-interval '1 day')>=30 or (select count(*) from public.ai_calls where user_id=auth.uid() and created_at>now()-interval '1 minute')>=5 then return false;end if;
 insert into public.ai_calls(user_id) values(auth.uid());return true;
end$$;
revoke execute on function public.reserve_call() from public,anon;
grant execute on function public.reserve_call() to authenticated;
