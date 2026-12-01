-- Run complete script once. Bounded catalogue API, server audit and shared limits.
-- No orders, usage rights, invoices, original files or catalogue IDs are changed.
begin;
-- Retire both the public bulk wrapper and its original private implementation.
revoke all on function public.catalogue_public_rows() from public,anon,authenticated,service_role;
create or replace function public.catalogue_public_rows() returns jsonb language plpgsql security definer set search_path='' as $$
begin raise exception 'CATALOGUE_BULK_DISABLED';end;
$$;
revoke all on function private.catalogue_public_rows() from public,anon,authenticated,service_role;
create or replace function private.catalogue_public_rows() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin raise exception 'CATALOGUE_BULK_DISABLED';end;
$$;
create table private.catalogue_access_log(
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 action text not null check(action in ('search','detail','history','preview','download','quote')),
 image_id uuid,created_at timestamptz not null default now()
);
create index catalogue_log_retention on private.catalogue_access_log(created_at);
create index catalogue_log_user on private.catalogue_access_log(user_id,created_at desc);
create table private.catalogue_rate_windows(
 key text not null,window_start timestamptz not null,window_seconds integer not null,
 count integer not null,primary key(key,window_start,window_seconds)
);
create table private.catalogue_access_limits(action text primary key,per_minute integer not null,per_hour integer not null,ip_per_minute integer not null);
insert into private.catalogue_access_limits values('search',20,240,200),('detail',30,180,300),('history',60,600,600),('preview',120,1200,1200),('download',10,120,100),('quote',60,600,600);
alter table private.catalogue_access_log enable row level security;
alter table private.catalogue_rate_windows enable row level security;
alter table private.catalogue_access_limits enable row level security;
revoke all on private.catalogue_access_log,private.catalogue_rate_windows,private.catalogue_access_limits from public,anon,authenticated;
create function private.catalogue_gate(p_user uuid,p_action text,p_image uuid default null,p_ip text default null) returns boolean language plpgsql security definer set search_path='' as $$
declare l private.catalogue_access_limits%rowtype;v_count integer;v_min timestamptz:=date_trunc('minute',now());v_hour timestamptz:=date_trunc('hour',now());v_allowed boolean:=true;
begin
 perform 1 from public.profiles p join auth.users u on u.id=p.id where p.id=p_user and p.status='approved' and p.company_id is not null and u.email_confirmed_at is not null for share of p;
 if not found then raise exception 'APPROVAL_REQUIRED';end if;
 select * into l from private.catalogue_access_limits where action=p_action;
 if not found then raise exception 'CATALOGUE_INVALID';end if;
 insert into private.catalogue_rate_windows values('u:'||p_user||':'||p_action,v_min,60,1) on conflict(key,window_start,window_seconds) do update set count=catalogue_rate_windows.count+1 returning count into v_count;
 if v_count>l.per_minute then v_allowed:=false;end if;
 insert into private.catalogue_rate_windows values('u:'||p_user||':'||p_action,v_hour,3600,1) on conflict(key,window_start,window_seconds) do update set count=catalogue_rate_windows.count+1 returning count into v_count;
 if v_count>l.per_hour then v_allowed:=false;end if;
 if p_ip is not null then
  if p_ip !~ '^[a-f0-9]{64}$' then raise exception 'CATALOGUE_INVALID';end if;
  insert into private.catalogue_rate_windows values('i:'||p_ip||':'||p_action,v_min,60,1) on conflict(key,window_start,window_seconds) do update set count=catalogue_rate_windows.count+1 returning count into v_count;
  if v_count>l.ip_per_minute then v_allowed:=false;end if;
 end if;
 -- A denied request returns normally: rolling back would discard its limit counters.
 if v_allowed then insert into private.catalogue_access_log(user_id,action,image_id) values(p_user,p_action,p_image);end if;
 return v_allowed;
end;
$$;
revoke all on function private.catalogue_gate(uuid,text,uuid,text) from public,anon,authenticated;
create function private.catalogue_short_name(v text) returns text language sql immutable set search_path='' as $$
 select case when length(trim(v))=0 then '' when position(' ' in trim(v))=0 then left(trim(v),1)||'.' else split_part(trim(v),' ',1)||' '||left((regexp_split_to_array(trim(v),'\s+'))[array_length(regexp_split_to_array(trim(v),'\s+'),1)],1)||'.' end;
$$;
revoke all on function private.catalogue_short_name(text) from public,anon,authenticated;
create function public.server_catalogue_access(p_user_id uuid,p_action text,p_data jsonb default '{}',p_ip_hash text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare e private.catalogue_entries%rowtype;v_batch uuid;v_rows jsonb;v_courts jsonb;v_total integer;v_page integer:=coalesce((p_data->>'page')::integer,1);v_id uuid;v_admin boolean;v_q text:=lower(coalesce(p_data->>'q',''));v_sort text:=coalesce(p_data->>'sort','new');
begin
 if p_action not in ('search','detail','history','preview','download','quote') then raise exception 'CATALOGUE_INVALID';end if;
 if p_data ? 'id' then v_id:=(p_data->>'id')::uuid;end if;
 if not private.catalogue_gate(p_user_id,p_action,v_id,p_ip_hash) then return jsonb_build_object('limited',true,'retry_after',60);end if;
 if p_action in ('preview','download','quote') then return jsonb_build_object('allowed',true);end if;
 select active_batch into v_batch from private.catalogue_settings where singleton;
 if p_action='search' then
  if v_page not between 1 and 10000 or v_sort not in ('new','old','title') or length(v_q)>200 then raise exception 'CATALOGUE_INVALID';end if;
  with matches as (
   select q.* from private.catalogue_entries q where q.batch_id=v_batch and q.publish_requested and q.preview_status='ready'
   and (v_q='' or strpos(lower(coalesce(q.metadata->>'title','')||' '||coalesce(q.metadata->>'caseName','')||' '||coalesce(q.metadata->>'court','')||' '||coalesce(q.metadata->'suspects','[]')::text||' '||coalesce(q.metadata->'lawyers','[]')::text||' '||coalesce(q.metadata->'keywords','[]')::text||' '||coalesce(q.metadata->>'crimeDescription','')||' '||coalesce(q.metadata->>'crimePlace','')||' '||coalesce(q.metadata->>'crimeType','')),v_q)>0)
   and (coalesce(p_data->>'court','')='' or q.metadata->>'court'=p_data->>'court')
   and (coalesce(p_data->>'suspect','')='' or strpos(lower(coalesce(q.metadata->'suspects','[]')::text),lower(p_data->>'suspect'))>0)
   and (coalesce(p_data->>'lawyer','')='' or strpos(lower(coalesce(q.metadata->'lawyers','[]')::text),lower(p_data->>'lawyer'))>0)
   and (coalesce(p_data->>'caseName','')='' or strpos(lower(coalesce(q.metadata->>'caseName','')),lower(p_data->>'caseName'))>0)
   and (coalesce(p_data->>'from','')='' or q.metadata->>'date'>=p_data->>'from')
   and (coalesce(p_data->>'to','')='' or q.metadata->>'date'<=p_data->>'to')
  ), paged as (
   select * from matches order by case when v_sort='title' then metadata->>'title' end asc,case when v_sort='old' then metadata->>'date' end asc,case when v_sort='new' then metadata->>'date' end desc,id limit 24 offset (v_page-1)*24
  ) select (select count(*) from matches),coalesce(jsonb_agg(jsonb_build_object('id',id,'title','Rechtbanktekening','date',metadata->>'date','court',metadata->>'court','suspect',coalesce((select string_agg(private.catalogue_short_name(value),' | ') from jsonb_array_elements_text(metadata->'suspects')),''),'caseName','','lawyer','','preview','/api/catalogue/previews/'||id||'?v='||preview_fingerprint,'isSample',false)),'[]') into v_total,v_rows from paged;
  select coalesce(jsonb_agg(court order by court),'[]') into v_courts from (select distinct metadata->>'court' court from private.catalogue_entries where batch_id=v_batch and publish_requested and preview_status='ready' and coalesce(metadata->>'court','')<>'') courts;
  return jsonb_build_object('drawings',v_rows,'total',v_total,'page',v_page,'has_more',v_page*24<v_total,'courts',v_courts,'active',v_batch is not null);
 end if;
 if v_id is null then raise exception 'CATALOGUE_INVALID';end if;
 if p_action='history' then
  select exists(select 1 from private.onedrive_admins where user_id=p_user_id) into v_admin;
  if not v_admin and not exists(select 1 from public.order_items i join public.profiles p on p.company_id=i.company_id and p.id=p_user_id where i.drawing_id=v_id) then raise exception 'DOWNLOAD_RIGHT_REQUIRED';end if;
 end if;
 select * into e from private.catalogue_entries where batch_id=v_batch and id=v_id and publish_requested and preview_status='ready';
 if e.id is null then return null;end if;
 v_rows:=jsonb_build_object('id',e.id,'key',e.image_key,'title',e.metadata->>'title','date',e.metadata->>'date','court',e.metadata->>'court','caseName',e.metadata->>'caseName','suspect',coalesce((select string_agg(value,' | ') from jsonb_array_elements_text(e.metadata->'suspects')),''),'lawyer',coalesce((select string_agg(value,' | ') from jsonb_array_elements_text(e.metadata->'lawyers')),''),'preview','/api/catalogue/previews/'||e.id||'?v='||e.preview_fingerprint,'isSample',false,'downloadAllowed',e.download_allowed,'detailsLoaded',true);
 if p_action='detail' then v_rows:=v_rows||jsonb_build_object('keywords',e.metadata->'keywords','crimeDate',e.metadata->>'crimeDate','crimePlace',e.metadata->>'crimePlace','crimeType',e.metadata->>'crimeType','crimeDescription',e.metadata->>'crimeDescription');end if;
 return v_rows;
end;
$$;
revoke all on function public.server_catalogue_access(uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.server_catalogue_access(uuid,text,jsonb,text) to service_role;
-- Direct authenticated pricing RPC also gets its own per-account guard.
alter function public.catalogue_order_quote(uuid,uuid) rename to catalogue_order_quote_unlimited;
alter function public.catalogue_order_quote_unlimited(uuid,uuid) set schema private;
revoke all on function private.catalogue_order_quote_unlimited(uuid,uuid) from public,anon,authenticated,service_role;
create function public.catalogue_order_quote(p_image_id uuid,p_purpose_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not private.catalogue_gate(auth.uid(),'quote',p_image_id,null) then raise exception 'CATALOGUE_RATE_LIMIT';end if;
 return private.catalogue_order_quote_unlimited(p_image_id,p_purpose_id);
end;
$$;
revoke all on function public.catalogue_order_quote(uuid,uuid) from public,anon;
grant execute on function public.catalogue_order_quote(uuid,uuid) to authenticated;
create function public.catalogue_security_maintenance() returns jsonb language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 delete from private.catalogue_access_log where created_at<now()-interval '90 days';get diagnostics n=row_count;
 delete from private.catalogue_rate_windows where window_start<now()-interval '2 hours';
 return jsonb_build_object('removed',n);
end;
$$;
revoke all on function public.catalogue_security_maintenance() from public,anon,authenticated;
grant execute on function public.catalogue_security_maintenance() to service_role;
create function public.admin_catalogue_access_log(p_actor uuid,p_page integer default 1) returns jsonb language plpgsql security definer set search_path='' as $$
declare rows jsonb;n bigint;
begin
 if not exists(select 1 from private.onedrive_admins a join public.profiles p on p.id=a.user_id join auth.users u on u.id=p.id where p.id=p_actor and p.status='approved' and u.email_confirmed_at is not null) then raise exception 'ADMIN_REQUIRED';end if;
 if p_page not between 1 and 10000 then raise exception 'CATALOGUE_INVALID';end if;
 select count(*) into n from private.catalogue_access_log where created_at>=now()-interval '90 days';
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id desc),'[]') into rows from (select l.id,l.created_at,l.action,l.image_id,l.user_id,p.full_name from private.catalogue_access_log l left join public.profiles p on p.id=l.user_id where l.created_at>=now()-interval '90 days' order by l.id desc limit 40 offset (p_page-1)*40) q;
 return jsonb_build_object('events',rows,'page',p_page,'has_more',p_page*40<n);
end;
$$;
revoke all on function public.admin_catalogue_access_log(uuid,integer) from public,anon,authenticated;
grant execute on function public.admin_catalogue_access_log(uuid,integer) to service_role;
commit;
