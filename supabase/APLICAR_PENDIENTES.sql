-- ============================================================================
-- YiKev Stratos ERP — Migraciones pendientes
-- ============================================================================
-- Ejecuta este archivo COMPLETO en el SQL Editor del proyecto
-- lctgnurjflnzvlwgdtmi. Es idempotente: puedes correrlo varias veces.
--
-- Ya verifiqué que 006 y 007 están aplicadas. Falta:
--   1) 008: tabla de retales de producción (las columnas de fórmula ya están).
--   2) 015: foto de perfil y bucket de Storage.
--   3) 017: tipo de entrega de la orden.
-- ============================================================================
-- ----------------------------------------------------------------------------
-- 3) Retales disponibles en producción
--    Cada fila puede representar varios retales iguales con `cantidad`.
--    El motor de despiece los consume antes de pedir barras nuevas.
-- ----------------------------------------------------------------------------
create table if not exists public.retales_produccion (
  id uuid primary key default gen_random_uuid(),
  codigo text,
  material_id uuid references public.inventario_materiales (id) on delete set null,
  material_nombre text not null,
  color text not null default 'Sin definir',
  largo_cm numeric not null default 0 check (largo_cm >= 0),
  ancho_cm numeric not null default 0 check (ancho_cm >= 0),
  cantidad integer not null default 1 check (cantidad > 0),
  ubicacion text,
  disponible boolean not null default true,
  notas text,
  creado_por uuid references public.perfiles_usuario (id) on delete set null,
  creado_por_nombre text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists retales_produccion_material_idx
  on public.retales_produccion (material_nombre, color, disponible);
create index if not exists retales_produccion_disponible_idx
  on public.retales_produccion (disponible, largo_cm desc);

alter table public.retales_produccion enable row level security;
revoke all on public.retales_produccion from anon;
grant select, insert, update, delete on public.retales_produccion to authenticated;

drop policy if exists "retales_produccion_select" on public.retales_produccion;
create policy "retales_produccion_select" on public.retales_produccion
  for select to authenticated
  using (
    public.es_admin() or public.es_jefe() or public.es_taller() or public.es_bodega()
  );

drop policy if exists "retales_produccion_write" on public.retales_produccion;
create policy "retales_produccion_write" on public.retales_produccion
  for all to authenticated
  using (
    public.es_admin() or public.es_jefe() or public.es_taller() or public.es_bodega()
  )
  with check (
    public.es_admin() or public.es_jefe() or public.es_taller() or public.es_bodega()
  );

-- Fotos de perfil con carga y eliminación limitadas al usuario propietario.
-- Ejecutar después de la migración 001.

do $$
begin
  if to_regclass('public.perfiles_usuario') is null then
    raise exception 'Falta la migración 001: no existe public.perfiles_usuario.';
  end if;
end
$$;

alter table public.perfiles_usuario
  add column if not exists foto_perfil text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'fotos-perfil',
  'fotos-perfil',
  true,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "fotos_perfil_insert_propias" on storage.objects;
create policy "fotos_perfil_insert_propias"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'fotos-perfil'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "fotos_perfil_delete_propias" on storage.objects;
create policy "fotos_perfil_delete_propias"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'fotos-perfil'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

notify pgrst, 'reload schema';

-- Define si una orden terminada se instala el taller o se entrega directamente al cliente.

alter table public.ordenes_trabajo
  add column if not exists tipo_entrega text;

alter table public.ordenes_trabajo
  drop constraint if exists ordenes_trabajo_tipo_entrega_check;

alter table public.ordenes_trabajo
  add constraint ordenes_trabajo_tipo_entrega_check
  check (tipo_entrega is null or tipo_entrega in ('instalacion', 'entrega_cliente'));

notify pgrst, 'reload schema';

notify pgrst, 'reload schema';
