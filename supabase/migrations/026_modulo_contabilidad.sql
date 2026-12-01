-- Rol de Contador y base del módulo contable.

create or replace function public.es_contador()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select activo and lower(btrim(rol)) = 'contador'
    from public.perfiles_usuario
    where id = auth.uid()
  ), false);
$$;

revoke all on function public.es_contador() from public, anon;
grant execute on function public.es_contador() to authenticated;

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

create table if not exists public.cuentas_bancarias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) > 0),
  banco text not null check (length(btrim(banco)) > 0),
  tipo_cuenta text not null default 'Ahorros'
    check (tipo_cuenta in ('Ahorros', 'Corriente', 'Efectivo', 'Otra')),
  ultimos_digitos text,
  saldo_inicial numeric(14, 2) not null default 0 check (saldo_inicial >= 0),
  fecha_saldo date not null default current_date,
  activo boolean not null default true,
  registrado_por uuid references auth.users(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now()
);

create table if not exists public.movimientos_financieros (
  id uuid primary key default gen_random_uuid(),
  fecha date not null default current_date,
  tipo text not null check (tipo in ('Ingreso', 'Gasto')),
  categoria text not null check (length(btrim(categoria)) > 0),
  concepto text not null check (length(btrim(concepto)) > 0),
  tercero text,
  numero_documento text,
  medio_pago text not null default 'Otro'
    check (medio_pago in ('Efectivo', 'Transferencia', 'Tarjeta', 'Cheque', 'Otro')),
  monto numeric(14, 2) not null check (monto > 0),
  cuenta_bancaria_id uuid references public.cuentas_bancarias(id) on delete set null,
  observaciones text,
  registrado_por uuid references auth.users(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now()
);

create table if not exists public.cuentas_terceros (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('Por cobrar', 'Por pagar')),
  tercero text not null check (length(btrim(tercero)) > 0),
  numero_documento text not null check (length(btrim(numero_documento)) > 0),
  fecha_emision date not null default current_date,
  fecha_vencimiento date not null,
  monto_total numeric(14, 2) not null check (monto_total > 0),
  monto_pagado numeric(14, 2) not null default 0
    check (monto_pagado >= 0 and monto_pagado <= monto_total),
  observaciones text,
  registrado_por uuid references auth.users(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now()
);

create table if not exists public.movimientos_bancarios (
  id uuid primary key default gen_random_uuid(),
  cuenta_bancaria_id uuid not null references public.cuentas_bancarias(id) on delete restrict,
  fecha date not null default current_date,
  tipo text not null check (tipo in ('Ingreso', 'Gasto')),
  concepto text not null check (length(btrim(concepto)) > 0),
  referencia text,
  monto numeric(14, 2) not null check (monto > 0),
  movimiento_financiero_id uuid references public.movimientos_financieros(id) on delete set null,
  registrado_por uuid references auth.users(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now()
);

create unique index if not exists movimientos_bancarios_financiero_unico_idx
  on public.movimientos_bancarios (movimiento_financiero_id)
  where movimiento_financiero_id is not null;

create table if not exists public.obligaciones_tributarias (
  id uuid primary key default gen_random_uuid(),
  tipo_impuesto text not null check (length(btrim(tipo_impuesto)) > 0),
  periodo text not null check (length(btrim(periodo)) > 0),
  fecha_vencimiento date not null,
  base_gravable numeric(14, 2) not null default 0 check (base_gravable >= 0),
  valor numeric(14, 2) not null check (valor >= 0),
  valor_pagado numeric(14, 2) not null default 0
    check (valor_pagado >= 0 and valor_pagado <= valor),
  observaciones text,
  registrado_por uuid references auth.users(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now()
);

create index if not exists movimientos_financieros_fecha_idx
  on public.movimientos_financieros (fecha desc);
create index if not exists cuentas_terceros_vencimiento_idx
  on public.cuentas_terceros (fecha_vencimiento);
create index if not exists movimientos_bancarios_cuenta_fecha_idx
  on public.movimientos_bancarios (cuenta_bancaria_id, fecha desc);
create index if not exists obligaciones_tributarias_vencimiento_idx
  on public.obligaciones_tributarias (fecha_vencimiento);

do $$
declare
  tabla text;
begin
  foreach tabla in array array[
    'cuentas_bancarias',
    'movimientos_financieros',
    'cuentas_terceros',
    'movimientos_bancarios',
    'obligaciones_tributarias'
  ]
  loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('revoke all on public.%I from anon', tabla);
    execute format('grant select, insert, update, delete on public.%I to authenticated', tabla);

    execute format('drop policy if exists %I on public.%I', tabla || '_select', tabla);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.es_admin() or public.es_contador())',
      tabla || '_select',
      tabla
    );
    execute format('drop policy if exists %I on public.%I', tabla || '_insert', tabla);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.es_admin() or public.es_contador())',
      tabla || '_insert',
      tabla
    );
    execute format('drop policy if exists %I on public.%I', tabla || '_update', tabla);
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.es_admin() or public.es_contador()) with check (public.es_admin() or public.es_contador())',
      tabla || '_update',
      tabla
    );
    execute format('drop policy if exists %I on public.%I', tabla || '_delete', tabla);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.es_admin() or public.es_contador())',
      tabla || '_delete',
      tabla
    );
  end loop;
end
$$;

drop policy if exists "registros_nomina_select" on public.registros_nomina;
create policy "registros_nomina_select" on public.registros_nomina
  for select to authenticated
  using (public.es_admin() or public.es_administrativo() or public.es_contador());

create or replace function public.listar_empleados_contabilidad()
returns table (
  usuario_id uuid,
  nombre_completo text,
  documento_id text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (public.es_admin() or public.es_contador()) then
    raise exception 'No tienes permiso para consultar la información contable del personal.';
  end if;

  return query
    select p.id, p.nombre_completo, p.documento_id
    from public.perfiles_usuario p
    where not public.rol_es_super_administrador(p.rol)
    order by p.nombre_completo;
end
$$;

revoke all on function public.listar_empleados_contabilidad() from public, anon;
grant execute on function public.listar_empleados_contabilidad() to authenticated;

notify pgrst, 'reload schema';
