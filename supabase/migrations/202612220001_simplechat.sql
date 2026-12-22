create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
 display_name text not null check (char_length(display_name) between 1 and 32),
 avatar_url text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.channels (
 id uuid primary key default gen_random_uuid(),
 type text not null check (type in ('group','dm')),
 name text not null default '',
 created_by uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 check ((type='group' and char_length(name) between 1 and 80) or (type='dm' and name=''))
);
create table if not exists public.channel_members (
 channel_id uuid not null references public.channels(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null default 'member' check (role in ('owner','mod','member')),
 joined_at timestamptz not null default now(),
 primary key(channel_id,user_id)
);
create table if not exists public.messages (
 id uuid primary key default gen_random_uuid(),
 channel_id uuid not null references public.channels(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 body text not null check (char_length(body) between 1 and 4000),
 created_at timestamptz not null default now(),
 updated_at timestamptz
);
create table if not exists private.user_auth_lookup (
 user_id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique,
 email text not null
);
revoke all on private.user_auth_lookup from public, anon, authenticated;
grant select, insert, update, delete on public.profiles, public.channels, public.channel_members, public.messages to authenticated;
revoke all on public.profiles, public.channels, public.channel_members, public.messages from anon;
alter table public.profiles enable row level security;
alter table public.channels enable row level security;
alter table public.channel_members enable row level security;
alter table public.messages enable row level security;

create or replace function private.make_username(p_email text) returns text language plpgsql security definer set search_path='' as $$
declare base text; candidate text; n integer:=1;
begin
 base:=lower(regexp_replace(split_part(coalesce(p_email,'student'), '@', 1), '[^a-z0-9_]', '', 'g'));
 if length(base)<3 then base:=rpad(base,3,'0'); end if;
 base:=left(base,20); candidate:=base;
 while exists(select 1 from public.profiles p where p.username=candidate) loop
   n:=n+1; candidate:=left(base, greatest(1,20-length(n::text)-1))||'_'||n::text;
 end loop;
 return candidate;
end $$;

create or replace function private.sync_auth_user() returns trigger language plpgsql security definer set search_path='' as $$
declare uname text; dname text; ava text;
begin
 if tg_op='INSERT' then
   uname:=private.make_username(new.email);
   dname:=left(coalesce(nullif(new.raw_user_meta_data->>'display_name',''),nullif(new.raw_user_meta_data->>'full_name',''),nullif(split_part(new.email,'@',1),''),'Student'),32);
   ava:=new.raw_user_meta_data->>'avatar_url';
   insert into public.profiles(id,username,display_name,avatar_url) values(new.id,uname,dname,ava) on conflict(id) do nothing;
   insert into private.user_auth_lookup(user_id,username,email) values(new.id,uname,new.email) on conflict(user_id) do update set email=excluded.email;
 else
   update private.user_auth_lookup set email=new.email where user_id=new.id;
 end if;
 return new;
end $$;
drop trigger if exists simplechat_auth_user_sync on auth.users;
create trigger simplechat_auth_user_sync after insert or update of email on auth.users for each row execute function private.sync_auth_user();

create or replace function private.sync_profile_username() returns trigger language plpgsql security definer set search_path='' as $$
begin update private.user_auth_lookup set username=new.username where user_id=new.id; return new; end $$;
drop trigger if exists simplechat_profile_username_sync on public.profiles;
create trigger simplechat_profile_username_sync after update of username on public.profiles for each row when (old.username is distinct from new.username) execute function private.sync_profile_username();

create or replace function public.is_channel_member(p_channel uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.channel_members cm where cm.channel_id=p_channel and cm.user_id=(select auth.uid())) $$;
create or replace function public.is_profile_visible(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$ select p_user=(select auth.uid()) or exists(select 1 from public.channel_members a join public.channel_members b using(channel_id) where a.user_id=(select auth.uid()) and b.user_id=p_user) $$;

create policy profiles_select on public.profiles for select to authenticated using (true);
create policy profiles_insert on public.profiles for insert to authenticated with check (id=(select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()));
create policy channels_select on public.channels for select to authenticated using (public.is_channel_member(id));
create policy channels_insert on public.channels for insert to authenticated with check (created_by=(select auth.uid()));
create policy members_select on public.channel_members for select to authenticated using (public.is_channel_member(channel_id));
create policy members_insert on public.channel_members for insert to authenticated with check (user_id=(select auth.uid()) or exists(select 1 from public.channels c where c.id=channel_id and c.created_by=(select auth.uid())));
create policy messages_select on public.messages for select to authenticated using (public.is_channel_member(channel_id));
create policy messages_insert on public.messages for insert to authenticated with check (user_id=(select auth.uid()) and public.is_channel_member(channel_id));
create policy messages_update on public.messages for update to authenticated using (user_id=(select auth.uid()) and public.is_channel_member(channel_id)) with check (user_id=(select auth.uid()) and public.is_channel_member(channel_id));
create policy messages_delete on public.messages for delete to authenticated using (user_id=(select auth.uid()) and public.is_channel_member(channel_id));

create or replace function public.create_channel(p_type text,p_name text,p_member_ids uuid[]) returns uuid language plpgsql security definer set search_path='' as $$
declare cid uuid; ids uuid[]; member_count integer;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_type not in ('group','dm') then raise exception 'Invalid channel type'; end if;
 select array_agg(distinct x order by x) into ids from unnest(coalesce(p_member_ids,'{}'::uuid[])||array[auth.uid()]) x;
 member_count:=coalesce(array_length(ids,1),0);
 if p_type='dm' then
   if member_count<>2 then raise exception 'A DM must have exactly two members'; end if;
   select c.id into cid from public.channels c where c.type='dm' and (select array_agg(cm.user_id order by cm.user_id) from public.channel_members cm where cm.channel_id=c.id)=ids limit 1;
   if cid is not null then return cid; end if;
 else
   if member_count<1 or char_length(trim(p_name)) not between 1 and 80 then raise exception 'Invalid group'; end if;
 end if;
 insert into public.channels(type,name,created_by) values(p_type,case when p_type='dm' then '' else trim(p_name) end,auth.uid()) returning id into cid;
 insert into public.channel_members(channel_id,user_id,role) select cid,u,case when u=auth.uid() then 'owner' else 'member' end from unnest(ids) u;
 return cid;
end $$;
revoke all on function public.create_channel(text,text,uuid[]) from public,anon;
grant execute on function public.create_channel(text,text,uuid[]) to authenticated;
create or replace function public.lookup_auth_email(p_username text) returns text language sql security definer set search_path='' as $$ select email from private.user_auth_lookup where username=lower(p_username) limit 1 $$;
revoke all on function public.lookup_auth_email(text) from public,anon,authenticated;
grant execute on function public.lookup_auth_email(text) to service_role;
grant execute on function public.is_channel_member(uuid), public.is_profile_visible(uuid) to authenticated;

-- Trigger functions and the private schema are inaccessible to browser roles.
revoke all on function private.make_username(text), private.sync_auth_user(), private.sync_profile_username() from public, anon, authenticated;
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.channel_members;

