-- DUARE নিরাপত্তা যাচাই: শুধু পড়ে, কিছু বদলায় না। ফলাফল CSV করে পাঠান।
select 'function' as kind, p.proname as name,
       concat('definer=', p.prosecdef,
              ' anon=', has_function_privilege('anon', p.oid, 'execute'),
              ' authenticated=', has_function_privilege('authenticated', p.oid, 'execute')) as access,
       p.prosrc as detail
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
union all
select 'table', c.relname,
       concat('rls=', c.relrowsecurity,
              ' anon_write=', has_table_privilege('anon', c.oid, 'insert,update,delete')),
       null
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','v','m','p')
union all
select 'bucket', id, concat('public=', public), null from storage.buckets
order by 1, 2;
