-- Rol Administrativo y registros de personal con importes manuales.

create or replace function public.es_administrativo()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select activo and lower(btrim(rol)) = 'administrativo'
    from public.perfiles_usuario
    where id = auth.uid()
  ), false);
$$;

create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select case
      when lower(btrim(rol)) = 'administrativo' then false
      else lower(rol) like '%admin%'
        or lower(rol) like '%gerencia%'
        or lower(rol) like '%super%'
    end
    from public.perfiles_usuario
    where id = auth.uid()
  ), false);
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

create or replace function public.listar_empleados_administracion()
returns table (
  usuario_id uuid,
  nombre_completo text,
  salario numeric,
  talla_camisa text,
  talla_pantalon text,
  talla_calzado text,
  activo boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (public.es_admin() or public.es_administrativo()) then
    raise exception 'No tienes permiso para consultar la información administrativa del personal.';
  end if;

  return query
    select p.id, p.nombre_completo, p.salario, p.talla_camisa, p.talla_pantalon,
           p.talla_calzado, p.activo
    from public.perfiles_usuario p
    order by p.nombre_completo;
end
$$;

revoke all on function public.listar_empleados_administracion() from public, anon;
grant execute on function public.listar_empleados_administracion() to authenticated;

create table if not exists public.registros_nomina (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfiles_usuario(id) on delete restrict,
  periodo_inicio date not null,
  periodo_fin date not null,
  salario_base numeric(14, 2) not null default 0 check (salario_base >= 0),
  horas_extra numeric(10, 2) not null default 0 check (horas_extra >= 0),
  valor_horas_extra numeric(14, 2) not null default 0 check (valor_horas_extra >= 0),
  descuento_salud numeric(14, 2) not null default 0 check (descuento_salud >= 0),
  descuento_pension numeric(14, 2) not null default 0 check (descuento_pension >= 0),
  otros_descuentos numeric(14, 2) not null default 0 check (otros_descuentos >= 0),
  valor_pagado numeric(14, 2) not null default 0 check (valor_pagado >= 0),
  fecha_pago date,
  observaciones text,
  registrado_por uuid references auth.users(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now(),
  constraint registros_nomina_periodo_valido check (periodo_fin >= periodo_inicio),
  constraint registros_nomina_periodo_unico unique (usuario_id, periodo_inicio, periodo_fin)
);

create index if not exists registros_nomina_periodo_idx
  on public.registros_nomina (periodo_inicio desc, periodo_fin desc);

create table if not exists public.incapacidades_personal (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfiles_usuario(id) on delete restrict,
  fecha_inicio date not null,
  fecha_fin date not null,
  tipo text not null,
  estado text not null default 'Reportada'
    check (estado in ('Reportada', 'En revisión', 'Aprobada', 'Rechazada')),
  observaciones text,
  registrado_por uuid references auth.users(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now(),
  constraint incapacidades_periodo_valido check (fecha_fin >= fecha_inicio)
);

create index if not exists incapacidades_personal_usuario_fecha_idx
  on public.incapacidades_personal (usuario_id, fecha_inicio desc);

create table if not exists public.dotaciones_personal (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfiles_usuario(id) on delete restrict,
  elemento text not null check (length(btrim(elemento)) > 0),
  talla text,
  cantidad integer not null default 1 check (cantidad > 0),
  fecha_entrega date not null,
  observaciones text,
  registrado_por uuid references auth.users(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now()
);

create index if not exists dotaciones_personal_usuario_fecha_idx
  on public.dotaciones_personal (usuario_id, fecha_entrega desc);

do $$
declare
  tabla text;
begin
  foreach tabla in array array['registros_nomina', 'incapacidades_personal', 'dotaciones_personal']
  loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('revoke all on public.%I from anon', tabla);
    execute format('grant select, insert, update, delete on public.%I to authenticated', tabla);

    execute format('drop policy if exists %I on public.%I', tabla || '_select', tabla);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.es_admin() or public.es_administrativo())',
      tabla || '_select',
      tabla
    );
    execute format('drop policy if exists %I on public.%I', tabla || '_insert', tabla);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.es_admin() or public.es_administrativo())',
      tabla || '_insert',
      tabla
    );
    execute format('drop policy if exists %I on public.%I', tabla || '_update', tabla);
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.es_admin() or public.es_administrativo()) with check (public.es_admin() or public.es_administrativo())',
      tabla || '_update',
      tabla
    );
    execute format('drop policy if exists %I on public.%I', tabla || '_delete', tabla);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.es_admin() or public.es_administrativo())',
      tabla || '_delete',
      tabla
    );
  end loop;
end
$$;

notify pgrst, 'reload schema';
