-- Representante Legal: privilegios administrativos de la empresa,
-- sin privilegios de Super Admin ni acceso de control de plataforma.

create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select case
      when lower(btrim(rol)) in ('administrativo', 'contador') then false
      when lower(btrim(rol)) = 'representante legal' then true
      else lower(rol) like '%admin%'
        or lower(rol) like '%gerencia%'
        or lower(rol) like '%super%'
    end
    from public.perfiles_usuario
    where id = auth.uid()
  ), false);
$$;

create or replace function public.rol_personal_no_privilegiado(p_rol text)
returns boolean
language sql
immutable
as $$
  select lower(btrim(coalesce(p_rol, ''))) <> 'representante legal'
    and lower(btrim(coalesce(p_rol, ''))) not like '%admin%'
    and lower(btrim(coalesce(p_rol, ''))) not like '%gerencia%'
    and lower(btrim(coalesce(p_rol, ''))) not like '%super%';
$$;

create or replace function public.categoria_rol()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when lower(btrim(rol)) = 'administrativo' then 'administrativo'
    when lower(btrim(rol)) = 'contador' then 'contador'
    when lower(btrim(rol)) = 'representante legal' then 'admin'
    when lower(rol) like '%admin%' or lower(rol) like '%gerencia%' or lower(rol) like '%super%' then 'admin'
    when lower(rol) like '%jefe%' then 'jefe'
    when lower(rol) like '%producci%' or lower(rol) like '%taller%' or lower(rol) like '%vidriero%' then 'produccion'
    when lower(rol) like '%instalador%' then 'instalador'
    when lower(rol) like '%bodega%' or lower(rol) like '%almac%' then 'bodega'
    else 'otro'
  end
  from public.perfiles_usuario
  where id = auth.uid();
$$;

notify pgrst, 'reload schema';
