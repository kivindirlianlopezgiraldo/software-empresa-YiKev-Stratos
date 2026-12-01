-- Reconoce tanto "Super Admin" como "Super Administrador" en políticas de acceso.

create or replace function public.es_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select activo and lower(btrim(rol)) in (
      'super admin',
      'super administrador',
      'super_admin',
      'super_administrador',
      'superadmin',
      'superadministrador'
    )
    from public.perfiles_usuario
    where id = auth.uid()
  ), false);
$$;
