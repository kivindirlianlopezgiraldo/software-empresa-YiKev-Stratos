-- Opciones configurables para el tipo de proyecto del formulario público.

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

create table if not exists public.landing_tipos_proyecto (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) > 0),
  activo boolean not null default true,
  orden integer not null default 0,
  creado_en timestamptz not null default now()
);

create unique index if not exists landing_tipos_proyecto_nombre_unico_idx
  on public.landing_tipos_proyecto (lower(btrim(nombre)));

insert into public.landing_tipos_proyecto (nombre, orden)
values
  ('Aluminio arquitectónico', 0),
  ('Vidrio y templados', 1),
  ('PVC y acrílico', 2),
  ('Instalación y mantenimiento', 3),
  ('Otro proyecto', 4)
on conflict do nothing;

alter table public.landing_tipos_proyecto enable row level security;

revoke all on public.landing_tipos_proyecto from anon;
grant select, insert, update, delete on public.landing_tipos_proyecto to authenticated;

drop policy if exists "landing_tipos_proyecto_select" on public.landing_tipos_proyecto;
create policy "landing_tipos_proyecto_select" on public.landing_tipos_proyecto
  for select to authenticated
  using (public.es_super_admin());

drop policy if exists "landing_tipos_proyecto_insert" on public.landing_tipos_proyecto;
create policy "landing_tipos_proyecto_insert" on public.landing_tipos_proyecto
  for insert to authenticated
  with check (public.es_super_admin());

drop policy if exists "landing_tipos_proyecto_update" on public.landing_tipos_proyecto;
create policy "landing_tipos_proyecto_update" on public.landing_tipos_proyecto
  for update to authenticated
  using (public.es_super_admin())
  with check (public.es_super_admin());

drop policy if exists "landing_tipos_proyecto_delete" on public.landing_tipos_proyecto;
create policy "landing_tipos_proyecto_delete" on public.landing_tipos_proyecto
  for delete to authenticated
  using (public.es_super_admin());

create or replace view public.tipos_proyecto_publicos as
select id, nombre, orden
from public.landing_tipos_proyecto
where activo = true
order by orden asc, nombre asc;

revoke all on public.tipos_proyecto_publicos from anon;
grant select on public.tipos_proyecto_publicos to anon, authenticated;

notify pgrst, 'reload schema';
