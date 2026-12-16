-- ============================================================================
-- YiKev Stratos ERP - SQL para implementar (contabilidad general + permisos)
-- ============================================================================
-- Ejecuta este archivo COMPLETO en Supabase > SQL Editor.
-- Es idempotente: se puede ejecutar varias veces sin dañar datos.
--
-- ORDEN incluido en este archivo:
--   1) 028_permisos_por_rol.sql
--   2) 029_contabilidad_general.sql (contabilidad formal tipo empresa grande)
--   3) APLICAR_PENDIENTES.sql (retales, foto de perfil, tipo_entrega)
--
-- Requisito previo: tener aplicadas las migraciones 001 a 027 (especialmente 026).
-- Al final se recarga el esquema de PostgREST.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- INICIO: supabase\migrations\028_permisos_por_rol.sql
-- ----------------------------------------------------------------------------
-- Correcciones de permisos detectadas en la auditoría por roles.
--
-- 1) El Jefe de Taller recupera la lectura de colaboradores. Las migraciones
--    023 y 024 reemplazaron `perfiles_select` y dejaron por fuera `es_jefe()`,
--    por eso la asignación de mediciones mostraba 0 instaladores.
-- 2) El Instalador deja de ver las órdenes de otros instaladores. Solo ve las
--    suyas y la bolsa de órdenes sin asignar.
-- 3) Ítems y vidrios heredan la visibilidad de su orden.
-- 4) El área administrativa puede gestionar clientes.
-- 5) El Representante Legal queda en solo lectura sobre clientes y no puede
--    eliminar perfiles de personal.

-- ----------------------------------------------------------------------------
-- 1) Rol Representante Legal
-- ----------------------------------------------------------------------------
create or replace function public.es_representante_legal()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select lower(btrim(rol)) = 'representante legal'
    from public.perfiles_usuario
    where id = auth.uid()
  ), false);
$$;

revoke all on function public.es_representante_legal() from public, anon;
grant execute on function public.es_representante_legal() to authenticated;

-- ----------------------------------------------------------------------------
-- 2) Visibilidad de una orden según el rol
--    Se usa en `ordenes_trabajo`, `orden_items` y `orden_vidrios`.
-- ----------------------------------------------------------------------------
create or replace function public.puede_ver_orden(p_orden_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select public.es_admin()
        or public.es_jefe()
        or public.es_taller()
        or public.es_bodega()
        or (
          public.es_instalador()
          and (o.instalador_id is null or o.instalador_id = auth.uid())
        )
    from public.ordenes_trabajo o
    where o.id = p_orden_id
  ), false);
$$;

revoke all on function public.puede_ver_orden(uuid) from public, anon;
grant execute on function public.puede_ver_orden(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 3) Perfiles: el Jefe vuelve a ver a los colaboradores (sin Super Admin)
-- ----------------------------------------------------------------------------
drop policy if exists "perfiles_select" on public.perfiles_usuario;
create policy "perfiles_select" on public.perfiles_usuario
  for select to authenticated
  using (
    id = auth.uid()
    or public.es_super_admin()
    or (public.es_jefe() and not public.rol_es_super_administrador(rol))
    or (public.es_admin() and not public.rol_es_super_administrador(rol))
    or (
      public.es_administrativo()
      and public.rol_administrativo_gestionable(rol)
    )
  );

-- El Representante Legal no elimina perfiles; solo administra la información.
drop policy if exists "perfiles_delete" on public.perfiles_usuario;
create policy "perfiles_delete" on public.perfiles_usuario
  for delete to authenticated
  using (
    public.es_super_admin()
    or (
      public.es_admin()
      and not public.es_representante_legal()
      and not public.rol_es_super_administrador(rol)
    )
    or (
      public.es_administrativo()
      and id <> auth.uid()
      and public.rol_administrativo_gestionable(rol)
    )
  );

-- ----------------------------------------------------------------------------
-- 4) Órdenes: cada rol ve lo que le corresponde
-- ----------------------------------------------------------------------------
drop policy if exists "ordenes_select" on public.ordenes_trabajo;
create policy "ordenes_select" on public.ordenes_trabajo
  for select to authenticated
  using (public.puede_ver_orden(id));

drop policy if exists "orden_items_select" on public.orden_items;
create policy "orden_items_select" on public.orden_items
  for select to authenticated
  using (public.puede_ver_orden(orden_id));

drop policy if exists "orden_vidrios_select" on public.orden_vidrios;
create policy "orden_vidrios_select" on public.orden_vidrios
  for select to authenticated
  using (public.puede_ver_orden(orden_id));

-- ----------------------------------------------------------------------------
-- 5) Clientes: lectura para administración y jefatura; escritura operativa.
--    El Representante Legal queda en solo lectura.
-- ----------------------------------------------------------------------------
drop policy if exists "clientes_select" on public.clientes;
create policy "clientes_select"
  on public.clientes for select to authenticated
  using (public.es_admin() or public.es_jefe() or public.es_administrativo());

drop policy if exists "clientes_insert" on public.clientes;
create policy "clientes_insert"
  on public.clientes for insert to authenticated
  with check (
    (public.es_admin() and not public.es_representante_legal())
    or public.es_jefe()
    or public.es_administrativo()
  );

drop policy if exists "clientes_update" on public.clientes;
create policy "clientes_update"
  on public.clientes for update to authenticated
  using (
    (public.es_admin() and not public.es_representante_legal())
    or public.es_jefe()
    or public.es_administrativo()
  )
  with check (
    (public.es_admin() and not public.es_representante_legal())
    or public.es_jefe()
    or public.es_administrativo()
  );

drop policy if exists "clientes_delete" on public.clientes;
create policy "clientes_delete"
  on public.clientes for delete to authenticated
  using (
    (public.es_admin() and not public.es_representante_legal())
    or public.es_jefe()
    or public.es_administrativo()
  );

-- ----------------------------------------------------------------------------
-- 6) Nómina: el Representante Legal no elimina registros de pago.
-- ----------------------------------------------------------------------------
drop policy if exists "registros_nomina_delete" on public.registros_nomina;
create policy "registros_nomina_delete"
  on public.registros_nomina for delete to authenticated
  using (
    (public.es_admin() and not public.es_representante_legal())
    or public.es_administrativo()
  );

notify pgrst, 'reload schema';

-- FIN: supabase\migrations\028_permisos_por_rol.sql

-- ----------------------------------------------------------------------------
-- INICIO: supabase\migrations\029_contabilidad_general.sql
-- ----------------------------------------------------------------------------
-- ============================================================================
-- Contabilidad general para empresa: PUC, terceros, comprobantes, libros,
-- estados financieros, activos fijos, presupuesto, cierre y auditoría.
-- Ejecutar después de 026_modulo_contabilidad.sql y 028_permisos_por_rol.sql.
-- Es idempotente: se puede ejecutar varias veces.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0) Funciones de permisos contables
-- ----------------------------------------------------------------------------
create or replace function public.es_representante_legal()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select lower(btrim(rol)) = 'representante legal'
    from public.perfiles_usuario
    where id = auth.uid()
  ), false);
$$;

create or replace function public.puede_ver_contabilidad()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.es_admin() or public.es_contador();
$$;

-- El Representante Legal consulta, pero no modifica la contabilidad.
create or replace function public.puede_escribir_contabilidad()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.es_contador()
    or (public.es_admin() and not public.es_representante_legal());
$$;

revoke all on function public.puede_ver_contabilidad() from public, anon;
revoke all on function public.puede_escribir_contabilidad() from public, anon;
grant execute on function public.puede_ver_contabilidad() to authenticated;
grant execute on function public.puede_escribir_contabilidad() to authenticated;

-- ----------------------------------------------------------------------------
-- 1) Catálogos
-- ----------------------------------------------------------------------------
create table if not exists public.centros_costo (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (length(btrim(codigo)) > 0),
  nombre text not null check (length(btrim(nombre)) > 0),
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create table if not exists public.terceros_contables (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'Cliente'
    check (tipo in ('Cliente', 'Proveedor', 'Empleado', 'Entidad', 'Otro')),
  nombre text not null check (length(btrim(nombre)) > 0),
  numero_documento text,
  digito_verificacion text,
  regimen text,
  responsabilidad_fiscal text[] not null default '{}',
  email text,
  telefono text,
  direccion text,
  ciudad text,
  es_retenedor boolean not null default false,
  es_autorretenedor boolean not null default false,
  activo boolean not null default true,
  creado_por uuid references auth.users(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now()
);

create unique index if not exists terceros_contables_documento_unico_idx
  on public.terceros_contables (numero_documento)
  where numero_documento is not null;

create table if not exists public.plan_cuentas (
  codigo text primary key check (codigo ~ '^[0-9]+$'),
  nombre text not null check (length(btrim(nombre)) > 0),
  tipo text not null
    check (tipo in ('Activo', 'Pasivo', 'Patrimonio', 'Ingreso', 'Gasto', 'Costo')),
  naturaleza text not null check (naturaleza in ('Debito', 'Credito')),
  nivel integer not null default 1 check (nivel between 1 and 8),
  es_auxiliar boolean not null default false,
  requiere_tercero boolean not null default false,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create index if not exists plan_cuentas_tipo_idx on public.plan_cuentas (tipo, codigo);

create table if not exists public.tarifas_impuestos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique check (length(btrim(nombre)) > 0),
  tipo text not null default 'IVA'
    check (tipo in ('IVA', 'Retefuente', 'ReteICA', 'ReteIVA', 'ICA', 'Otro')),
  tarifa numeric(6, 3) not null default 0 check (tarifa >= 0),
  cuenta_codigo text references public.plan_cuentas (codigo) on delete set null,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2) Períodos contables
-- ----------------------------------------------------------------------------
create table if not exists public.periodos_contables (
  id uuid primary key default gen_random_uuid(),
  anio integer not null check (anio between 2000 and 2200),
  mes integer not null check (mes between 1 and 12),
  estado text not null default 'Abierto' check (estado in ('Abierto', 'Cerrado')),
  cerrado_por uuid references auth.users(id) on delete set null,
  cerrado_en timestamptz,
  reabierto_por uuid references auth.users(id) on delete set null,
  reabierto_en timestamptz,
  observaciones text,
  creado_en timestamptz not null default now(),
  unique (anio, mes)
);

-- ----------------------------------------------------------------------------
-- 3) Comprobantes y asientos (partida doble)
-- ----------------------------------------------------------------------------
create table if not exists public.comprobantes_contables (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'Diario'
    check (tipo in ('Ingreso', 'Egreso', 'Diario', 'Ajuste', 'Nomina', 'Depreciacion', 'Cierre')),
  numero integer,
  fecha date not null default current_date,
  descripcion text not null check (length(btrim(descripcion)) > 0),
  tercero_id uuid references public.terceros_contables (id) on delete set null,
  centro_costo_id uuid references public.centros_costo (id) on delete set null,
  estado text not null default 'Borrador'
    check (estado in ('Borrador', 'Contabilizado', 'Anulado')),
  total_debito numeric(16, 2) not null default 0 check (total_debito >= 0),
  total_credito numeric(16, 2) not null default 0 check (total_credito >= 0),
  creado_por uuid references auth.users(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now(),
  contabilizado_por uuid references auth.users(id) on delete set null,
  contabilizado_en timestamptz,
  anulado_por uuid references auth.users(id) on delete set null,
  anulado_en timestamptz,
  motivo_anulacion text
);

create unique index if not exists comprobantes_numero_anio_unico_idx
  on public.comprobantes_contables (tipo, numero, (extract(year from fecha)))
  where numero is not null;

create index if not exists comprobantes_fecha_idx
  on public.comprobantes_contables (fecha desc, tipo, numero);
create index if not exists comprobantes_estado_idx
  on public.comprobantes_contables (estado, fecha desc);

create table if not exists public.asientos_contables (
  id uuid primary key default gen_random_uuid(),
  comprobante_id uuid not null references public.comprobantes_contables (id) on delete cascade,
  cuenta_codigo text not null references public.plan_cuentas (codigo) on delete restrict,
  tercero_id uuid references public.terceros_contables (id) on delete set null,
  centro_costo_id uuid references public.centros_costo (id) on delete set null,
  detalle text,
  debito numeric(16, 2) not null default 0 check (debito >= 0),
  credito numeric(16, 2) not null default 0 check (credito >= 0),
  base_gravable numeric(16, 2) not null default 0 check (base_gravable >= 0),
  tarifa_impuesto numeric(6, 3) not null default 0 check (tarifa_impuesto >= 0),
  creado_en timestamptz not null default now(),
  constraint asientos_un_solo_lado check (not (debito > 0 and credito > 0)),
  constraint asientos_valor_positivo check (debito > 0 or credito > 0)
);

create index if not exists asientos_comprobante_idx on public.asientos_contables (comprobante_id);
create index if not exists asientos_cuenta_idx on public.asientos_contables (cuenta_codigo);

-- ----------------------------------------------------------------------------
-- 4) Activos fijos, depreciación, presupuesto
-- ----------------------------------------------------------------------------
create table if not exists public.activos_fijos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) > 0),
  categoria text not null default 'Equipo',
  fecha_compra date not null default current_date,
  valor_adquisicion numeric(16, 2) not null check (valor_adquisicion >= 0),
  valor_residual numeric(16, 2) not null default 0 check (valor_residual >= 0),
  vida_util_meses integer not null default 60 check (vida_util_meses > 0),
  depreciacion_acumulada numeric(16, 2) not null default 0 check (depreciacion_acumulada >= 0),
  cuenta_activo text references public.plan_cuentas (codigo) on delete set null default '1524',
  cuenta_depreciacion text references public.plan_cuentas (codigo) on delete set null default '1592',
  cuenta_gasto text references public.plan_cuentas (codigo) on delete set null default '5160',
  centro_costo_id uuid references public.centros_costo (id) on delete set null,
  tercero_id uuid references public.terceros_contables (id) on delete set null,
  estado text not null default 'Activo' check (estado in ('Activo', 'Vendido', 'Dado de baja')),
  observaciones text,
  creado_por uuid references auth.users(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now(),
  constraint activos_residual_menor check (valor_residual <= valor_adquisicion),
  constraint activos_depreciacion_menor check (depreciacion_acumulada <= valor_adquisicion)
);

create table if not exists public.depreciaciones_activos (
  id uuid primary key default gen_random_uuid(),
  activo_id uuid not null references public.activos_fijos (id) on delete cascade,
  periodo date not null,
  valor numeric(16, 2) not null check (valor > 0),
  comprobante_id uuid references public.comprobantes_contables (id) on delete set null,
  creado_por uuid references auth.users(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now(),
  unique (activo_id, periodo)
);

create table if not exists public.presupuestos_contables (
  id uuid primary key default gen_random_uuid(),
  anio integer not null check (anio between 2000 and 2200),
  cuenta_codigo text not null references public.plan_cuentas (codigo) on delete cascade,
  centro_costo_id uuid references public.centros_costo (id) on delete set null,
  valor_anual numeric(16, 2) not null default 0 check (valor_anual >= 0),
  observaciones text,
  creado_por uuid references auth.users(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now()
);

create unique index if not exists presupuestos_unico_idx
  on public.presupuestos_contables (
    anio,
    cuenta_codigo,
    coalesce(centro_costo_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

-- ----------------------------------------------------------------------------
-- 5) Auditoría contable
-- ----------------------------------------------------------------------------
create table if not exists public.auditoria_contable (
  id bigserial primary key,
  tabla text not null,
  accion text not null check (accion in ('INSERT', 'UPDATE', 'DELETE')),
  registro_id uuid,
  datos jsonb,
  usuario_id uuid,
  creado_en timestamptz not null default now()
);

create index if not exists auditoria_contable_fecha_idx
  on public.auditoria_contable (creado_en desc);

create or replace function public.fn_auditar_contabilidad()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_registro jsonb;
begin
  v_registro := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into public.auditoria_contable (tabla, accion, registro_id, datos, usuario_id)
  values (tg_table_name, tg_op, (v_registro->>'id')::uuid, v_registro, auth.uid());
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6) Columnas de enlace con la contabilidad de caja existente
-- ----------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.cuentas_bancarias') is not null then
    alter table public.cuentas_bancarias
      add column if not exists cuenta_contable_codigo text default '1110',
      add column if not exists conciliada_hasta date;
  end if;

  if to_regclass('public.movimientos_financieros') is not null then
    alter table public.movimientos_financieros
      add column if not exists comprobante_id uuid references public.comprobantes_contables (id) on delete set null;
  end if;

  if to_regclass('public.cuentas_terceros') is not null then
    alter table public.cuentas_terceros
      add column if not exists tercero_id uuid references public.terceros_contables (id) on delete set null,
      add column if not exists comprobante_id uuid references public.comprobantes_contables (id) on delete set null;
  end if;

  if to_regclass('public.movimientos_bancarios') is not null then
    alter table public.movimientos_bancarios
      add column if not exists comprobante_id uuid references public.comprobantes_contables (id) on delete set null,
      add column if not exists conciliado boolean not null default false;
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- 7) Reglas de integridad
-- ----------------------------------------------------------------------------
create or replace function public.fn_asignar_numero_comprobante()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_anio integer := extract(year from new.fecha)::integer;
begin
  if new.numero is null then
    perform pg_advisory_xact_lock(hashtext('comprobante-' || new.tipo || '-' || v_anio)::bigint);
    select coalesce(max(numero), 0) + 1
      into new.numero
      from public.comprobantes_contables
     where tipo = new.tipo
       and extract(year from fecha)::integer = v_anio;
  end if;
  return new;
end;
$$;

drop trigger if exists tr_asignar_numero_comprobante on public.comprobantes_contables;
create trigger tr_asignar_numero_comprobante
  before insert on public.comprobantes_contables
  for each row execute function public.fn_asignar_numero_comprobante();

create or replace function public.fn_validar_periodo_contable()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_estado text;
begin
  select estado into v_estado
    from public.periodos_contables
   where anio = extract(year from new.fecha)::integer
     and mes = extract(month from new.fecha)::integer;

  if v_estado = 'Cerrado' then
    raise exception 'El período %-% está cerrado. Reábrelo antes de registrar movimientos.',
      extract(year from new.fecha)::integer, extract(month from new.fecha)::integer;
  end if;
  return new;
end;
$$;

drop trigger if exists tr_validar_periodo_contable on public.comprobantes_contables;
create trigger tr_validar_periodo_contable
  before insert or update of fecha, estado on public.comprobantes_contables
  for each row execute function public.fn_validar_periodo_contable();

-- Solo se eliminan comprobantes en borrador. Los contabilizados se anulan.
create or replace function public.fn_proteger_borrado_comprobante()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.estado <> 'Borrador' then
    raise exception 'El comprobante % está %. Anúlalo en lugar de eliminarlo.',
      old.numero, lower(old.estado);
  end if;
  return old;
end;
$$;

drop trigger if exists tr_proteger_borrado_comprobante on public.comprobantes_contables;
create trigger tr_proteger_borrado_comprobante
  before delete on public.comprobantes_contables
  for each row execute function public.fn_proteger_borrado_comprobante();

-- Toda línea debe usar una cuenta auxiliar activa y, si la cuenta lo exige,
-- estar asociada a un tercero.
create or replace function public.fn_validar_cuenta_asiento()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cuenta public.plan_cuentas%rowtype;
begin
  select * into v_cuenta
    from public.plan_cuentas
   where codigo = new.cuenta_codigo;

  if not found then
    raise exception 'La cuenta % no existe en el plan de cuentas.', new.cuenta_codigo;
  end if;
  if not v_cuenta.activo then
    raise exception 'La cuenta % está inactiva y no puede recibir asientos.', new.cuenta_codigo;
  end if;
  if not v_cuenta.es_auxiliar then
    raise exception 'La cuenta % es de nivel superior. Usa una cuenta auxiliar.', new.cuenta_codigo;
  end if;
  if v_cuenta.requiere_tercero and new.tercero_id is null then
    raise exception 'La cuenta % exige un tercero en el asiento.', new.cuenta_codigo;
  end if;
  return new;
end;
$$;

drop trigger if exists tr_validar_cuenta_asiento on public.asientos_contables;
create trigger tr_validar_cuenta_asiento
  before insert or update of cuenta_codigo, tercero_id on public.asientos_contables
  for each row execute function public.fn_validar_cuenta_asiento();

create or replace function public.fn_proteger_comprobante()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.estado = 'Anulado' then
    raise exception 'El comprobante % está anulado y no se puede modificar.', old.numero;
  end if;

  if old.estado = 'Contabilizado' and new.estado = 'Borrador' then
    raise exception 'El comprobante % está contabilizado. Anúlalo en lugar de devolverlo a borrador.',
      old.numero;
  end if;

  if old.estado = 'Contabilizado' and new.estado = 'Contabilizado' then
    if (new.fecha, new.descripcion, new.tercero_id, new.centro_costo_id)
       is distinct from
       (old.fecha, old.descripcion, old.tercero_id, old.centro_costo_id) then
      raise exception 'El comprobante % está contabilizado. No se puede editar.', old.numero;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tr_proteger_comprobante on public.comprobantes_contables;
create trigger tr_proteger_comprobante
  before update on public.comprobantes_contables
  for each row execute function public.fn_proteger_comprobante();

create or replace function public.fn_bloquear_asiento_contabilizado()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_estado text;
  v_comprobante uuid;
begin
  if tg_op = 'DELETE' then
    v_comprobante := old.comprobante_id;
  else
    v_comprobante := new.comprobante_id;
  end if;

  select estado into v_estado
    from public.comprobantes_contables
   where id = v_comprobante;

  if v_estado is distinct from 'Borrador' then
    raise exception 'No se pueden modificar los asientos de un comprobante %.',
      lower(coalesce(v_estado, 'inexistente'));
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists tr_bloquear_asiento_contabilizado on public.asientos_contables;
create trigger tr_bloquear_asiento_contabilizado
  before insert or update or delete on public.asientos_contables
  for each row execute function public.fn_bloquear_asiento_contabilizado();

drop trigger if exists tr_auditar_comprobante on public.comprobantes_contables;
create trigger tr_auditar_comprobante
  after insert or update or delete on public.comprobantes_contables
  for each row execute function public.fn_auditar_contabilidad();

drop trigger if exists tr_auditar_asiento on public.asientos_contables;
create trigger tr_auditar_asiento
  after insert or update or delete on public.asientos_contables
  for each row execute function public.fn_auditar_contabilidad();

-- ----------------------------------------------------------------------------
-- 8) Funciones de operación y reportes
-- ----------------------------------------------------------------------------
create or replace function public.contabilizar_comprobante(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_estado text;
  v_fecha date;
  v_cerrado boolean;
  v_debito numeric(16, 2);
  v_credito numeric(16, 2);
begin
  if not public.puede_escribir_contabilidad() then
    raise exception 'No tienes permiso para contabilizar comprobantes.';
  end if;

  select estado, fecha into v_estado, v_fecha
    from public.comprobantes_contables
   where id = p_id
   for update;

  if v_estado is null then
    raise exception 'El comprobante no existe.';
  end if;
  if v_estado <> 'Borrador' then
    raise exception 'Solo se pueden contabilizar comprobantes en borrador.';
  end if;

  select exists(
    select 1 from public.periodos_contables
     where anio = extract(year from v_fecha)::integer
       and mes = extract(month from v_fecha)::integer
       and estado = 'Cerrado'
  ) into v_cerrado;

  if v_cerrado then
    raise exception 'El período %-% está cerrado. Reábrelo antes de contabilizar.',
      extract(year from v_fecha)::integer, extract(month from v_fecha)::integer;
  end if;

  select coalesce(sum(debito), 0), coalesce(sum(credito), 0)
    into v_debito, v_credito
    from public.asientos_contables
   where comprobante_id = p_id;

  if v_debito = 0 and v_credito = 0 then
    raise exception 'El comprobante no tiene asientos.';
  end if;
  if abs(v_debito - v_credito) > 0.005 then
    raise exception 'El comprobante no está balanceado: débitos % y créditos %.',
      v_debito, v_credito;
  end if;

  update public.comprobantes_contables
     set estado = 'Contabilizado',
         total_debito = v_debito,
         total_credito = v_credito,
         contabilizado_por = auth.uid(),
         contabilizado_en = now()
   where id = p_id;
end;
$$;

create or replace function public.anular_comprobante(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_estado text;
  v_fecha date;
  v_cerrado boolean;
begin
  if not public.puede_escribir_contabilidad() then
    raise exception 'No tienes permiso para anular comprobantes.';
  end if;

  select estado, fecha into v_estado, v_fecha
    from public.comprobantes_contables
   where id = p_id
   for update;

  if v_estado is null then
    raise exception 'El comprobante no existe.';
  end if;
  if v_estado <> 'Contabilizado' then
    raise exception 'Solo se pueden anular comprobantes contabilizados.';
  end if;

  select exists(
    select 1 from public.periodos_contables
     where anio = extract(year from v_fecha)::integer
       and mes = extract(month from v_fecha)::integer
       and estado = 'Cerrado'
  ) into v_cerrado;

  if v_cerrado then
    raise exception 'No se puede anular un comprobante de un período cerrado.';
  end if;

  update public.comprobantes_contables
     set estado = 'Anulado',
         anulado_por = auth.uid(),
         anulado_en = now(),
         motivo_anulacion = nullif(btrim(p_motivo), '')
   where id = p_id;
end;
$$;

create or replace function public.cerrar_periodo_contable(p_anio integer, p_mes integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_borradores integer;
begin
  if not public.puede_escribir_contabilidad() then
    raise exception 'No tienes permiso para cerrar períodos.';
  end if;
  if p_mes not between 1 and 12 then
    raise exception 'El mes debe estar entre 1 y 12.';
  end if;

  select count(*) into v_borradores
    from public.comprobantes_contables
   where extract(year from fecha)::integer = p_anio
     and extract(month from fecha)::integer = p_mes
     and estado = 'Borrador';

  if v_borradores > 0 then
    raise exception 'Hay % comprobante(s) en borrador en el período. Contabilízalos o elimínalos antes de cerrar.', v_borradores;
  end if;

  insert into public.periodos_contables (anio, mes, estado, cerrado_por, cerrado_en)
  values (p_anio, p_mes, 'Cerrado', auth.uid(), now())
  on conflict (anio, mes) do update
    set estado = 'Cerrado',
        cerrado_por = auth.uid(),
        cerrado_en = now(),
        reabierto_por = null,
        reabierto_en = null;
end;
$$;

create or replace function public.reabrir_periodo_contable(p_anio integer, p_mes integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.es_admin() and not public.es_representante_legal()) then
    raise exception 'Solo un administrador puede reabrir un período cerrado.';
  end if;

  update public.periodos_contables
     set estado = 'Abierto',
         reabierto_por = auth.uid(),
         reabierto_en = now()
   where anio = p_anio and mes = p_mes;

  if not found then
    raise exception 'El período %-% no existe.', p_anio, p_mes;
  end if;
end;
$$;

create or replace function public.contabilidad_balance_prueba(
  p_desde date,
  p_hasta date
)
returns table (
  codigo text,
  nombre text,
  tipo text,
  naturaleza text,
  debito numeric,
  credito numeric,
  saldo numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.puede_ver_contabilidad() then
    raise exception 'No tienes permiso para consultar la contabilidad.';
  end if;

  return query
    select c.codigo,
           c.nombre,
           c.tipo,
           c.naturaleza,
           coalesce(sum(a.debito), 0)::numeric(16, 2),
           coalesce(sum(a.credito), 0)::numeric(16, 2),
           case
             when c.naturaleza = 'Debito'
               then (coalesce(sum(a.debito), 0) - coalesce(sum(a.credito), 0))::numeric(16, 2)
             else (coalesce(sum(a.credito), 0) - coalesce(sum(a.debito), 0))::numeric(16, 2)
           end
      from public.plan_cuentas c
      join public.asientos_contables a on a.cuenta_codigo = c.codigo
      join public.comprobantes_contables co
        on co.id = a.comprobante_id
       and co.estado = 'Contabilizado'
     where co.fecha between p_desde and p_hasta
     group by c.codigo, c.nombre, c.tipo, c.naturaleza
     order by c.codigo;
end;
$$;

create or replace function public.contabilidad_libro_diario(
  p_desde date,
  p_hasta date
)
returns table (
  comprobante_id uuid,
  fecha date,
  tipo text,
  numero integer,
  cuenta_codigo text,
  cuenta_nombre text,
  tercero text,
  detalle text,
  debito numeric,
  credito numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.puede_ver_contabilidad() then
    raise exception 'No tienes permiso para consultar la contabilidad.';
  end if;

  return query
    select co.id, co.fecha, co.tipo, co.numero, a.cuenta_codigo, c.nombre,
           coalesce(t.nombre, ''), coalesce(a.detalle, co.descripcion, ''),
           a.debito, a.credito
      from public.asientos_contables a
      join public.comprobantes_contables co on co.id = a.comprobante_id
      join public.plan_cuentas c on c.codigo = a.cuenta_codigo
      left join public.terceros_contables t on t.id = a.tercero_id
     where co.estado = 'Contabilizado'
       and co.fecha between p_desde and p_hasta
     order by co.fecha, co.tipo, co.numero, a.creado_en, a.id;
end;
$$;

create or replace function public.contabilidad_libro_mayor(
  p_cuenta text,
  p_desde date,
  p_hasta date
)
returns table (
  fecha date,
  tipo text,
  numero integer,
  tercero text,
  detalle text,
  debito numeric,
  credito numeric,
  saldo numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.puede_ver_contabilidad() then
    raise exception 'No tienes permiso para consultar la contabilidad.';
  end if;

  return query
    with saldo_inicial as (
      select coalesce(sum(a.debito - a.credito), 0)::numeric(16, 2) as valor
        from public.asientos_contables a
        join public.comprobantes_contables co on co.id = a.comprobante_id
       where a.cuenta_codigo = p_cuenta
         and co.estado = 'Contabilizado'
         and co.fecha < p_desde
    ),
    movimientos as (
      select co.fecha, co.tipo, co.numero, a.creado_en, a.id,
             coalesce(t.nombre, '') as tercero,
             coalesce(a.detalle, co.descripcion, '') as detalle,
             a.debito, a.credito
        from public.asientos_contables a
        join public.comprobantes_contables co on co.id = a.comprobante_id
        left join public.terceros_contables t on t.id = a.tercero_id
       where a.cuenta_codigo = p_cuenta
         and co.estado = 'Contabilizado'
         and co.fecha between p_desde and p_hasta
    )
    select p_desde - 1,
           'Saldo'::text,
           0,
           ''::text,
           'Saldo inicial'::text,
           0::numeric(16, 2),
           0::numeric(16, 2),
           s.valor
      from saldo_inicial s
    union all
    select m.fecha, m.tipo, m.numero, m.tercero, m.detalle, m.debito, m.credito,
           (s.valor + sum(m.debito - m.credito) over (
              order by m.fecha, m.numero, m.creado_en, m.id
           ))::numeric(16, 2)
      from movimientos m
      cross join saldo_inicial s
     order by 1, 3, 5;
end;
$$;

create or replace function public.contabilidad_estado_resultados(
  p_desde date,
  p_hasta date
)
returns table (
  codigo text,
  nombre text,
  grupo text,
  valor numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.puede_ver_contabilidad() then
    raise exception 'No tienes permiso para consultar la contabilidad.';
  end if;

  return query
    select c.codigo, c.nombre,
           case left(c.codigo, 1)
             when '4' then 'Ingreso'
             when '5' then 'Gasto'
             when '6' then 'Costo'
             else 'Costo'
           end,
           case
             when left(c.codigo, 1) = '4'
               then (coalesce(sum(a.credito), 0) - coalesce(sum(a.debito), 0))::numeric(16, 2)
             else (coalesce(sum(a.debito), 0) - coalesce(sum(a.credito), 0))::numeric(16, 2)
           end
      from public.plan_cuentas c
      join public.asientos_contables a on a.cuenta_codigo = c.codigo
      join public.comprobantes_contables co
        on co.id = a.comprobante_id
       and co.estado = 'Contabilizado'
     where left(c.codigo, 1) in ('4', '5', '6', '7')
       and co.fecha between p_desde and p_hasta
     group by c.codigo, c.nombre
     order by c.codigo;
end;
$$;

create or replace function public.contabilidad_balance_general(p_hasta date)
returns table (
  codigo text,
  nombre text,
  grupo text,
  saldo numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.puede_ver_contabilidad() then
    raise exception 'No tienes permiso para consultar la contabilidad.';
  end if;

  return query
    select c.codigo, c.nombre,
           case left(c.codigo, 1)
             when '1' then 'Activo'
             when '2' then 'Pasivo'
             else 'Patrimonio'
           end,
           case
             when left(c.codigo, 1) = '1'
               then (coalesce(sum(a.debito), 0) - coalesce(sum(a.credito), 0))::numeric(16, 2)
             else (coalesce(sum(a.credito), 0) - coalesce(sum(a.debito), 0))::numeric(16, 2)
           end
      from public.plan_cuentas c
      join public.asientos_contables a on a.cuenta_codigo = c.codigo
      join public.comprobantes_contables co
        on co.id = a.comprobante_id
       and co.estado = 'Contabilizado'
     where left(c.codigo, 1) in ('1', '2', '3')
       and co.fecha <= p_hasta
     group by c.codigo, c.nombre
     order by c.codigo;
end;
$$;

-- Auxiliar por tercero: movimientos contabilizados de un tercero en un rango.
create or replace function public.contabilidad_auxiliar_tercero(
  p_tercero uuid,
  p_desde date,
  p_hasta date
)
returns table (
  fecha date,
  tipo text,
  numero integer,
  cuenta_codigo text,
  cuenta_nombre text,
  detalle text,
  debito numeric,
  credito numeric,
  saldo numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.puede_ver_contabilidad() then
    raise exception 'No tienes permiso para consultar la contabilidad.';
  end if;

  return query
    with saldo_inicial as (
      select coalesce(sum(a.debito - a.credito), 0)::numeric(16, 2) as valor
        from public.asientos_contables a
        join public.comprobantes_contables co on co.id = a.comprobante_id
       where coalesce(a.tercero_id, co.tercero_id) = p_tercero
         and co.estado = 'Contabilizado'
         and co.fecha < p_desde
    ),
    movimientos as (
      select co.fecha, co.tipo, co.numero, a.cuenta_codigo, c.nombre as cuenta_nombre,
             a.creado_en, a.id,
             coalesce(a.detalle, co.descripcion, '') as detalle,
             a.debito, a.credito
        from public.asientos_contables a
        join public.comprobantes_contables co on co.id = a.comprobante_id
        join public.plan_cuentas c on c.codigo = a.cuenta_codigo
       where coalesce(a.tercero_id, co.tercero_id) = p_tercero
         and co.estado = 'Contabilizado'
         and co.fecha between p_desde and p_hasta
    )
    select p_desde - 1,
           'Saldo'::text,
           0,
           ''::text,
           ''::text,
           'Saldo inicial'::text,
           0::numeric(16, 2),
           0::numeric(16, 2),
           s.valor
      from saldo_inicial s
    union all
    select m.fecha, m.tipo, m.numero, m.cuenta_codigo, m.cuenta_nombre, m.detalle,
           m.debito, m.credito,
           (s.valor + sum(m.debito - m.credito) over (
              order by m.fecha, m.numero, m.creado_en, m.id
           ))::numeric(16, 2)
      from movimientos m
      cross join saldo_inicial s
     order by 1, 3, 5;
end;
$$;

-- Ejecución presupuestal: compara presupuesto anual contra lo ejecutado.
create or replace function public.contabilidad_ejecucion_presupuesto(
  p_anio integer,
  p_hasta date default null
)
returns table (
  cuenta_codigo text,
  cuenta_nombre text,
  centro_costo_id uuid,
  centro_costo text,
  presupuesto numeric,
  ejecutado numeric,
  variacion numeric,
  cumplimiento_pct numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_hasta date := coalesce(p_hasta, make_date(p_anio, 12, 31));
begin
  if not public.puede_ver_contabilidad() then
    raise exception 'No tienes permiso para consultar la contabilidad.';
  end if;

  return query
    select p.cuenta_codigo,
           c.nombre,
           p.centro_costo_id,
           cc.nombre,
           p.valor_anual::numeric(16, 2),
           coalesce(sum(
             case
               when left(c.codigo, 1) = '4'
                 then (a.credito - a.debito)
               else (a.debito - a.credito)
             end
           ), 0)::numeric(16, 2) as ejecutado,
           (p.valor_anual - coalesce(sum(
             case
               when left(c.codigo, 1) = '4'
                 then (a.credito - a.debito)
               else (a.debito - a.credito)
             end
           ), 0))::numeric(16, 2) as variacion,
           case
             when p.valor_anual = 0 then 0::numeric(16, 2)
             else round((coalesce(sum(
               case
                 when left(c.codigo, 1) = '4'
                   then (a.credito - a.debito)
                 else (a.debito - a.credito)
               end
             ), 0) / p.valor_anual) * 100, 2)
           end as cumplimiento_pct
      from public.presupuestos_contables p
      join public.plan_cuentas c on c.codigo = p.cuenta_codigo
      left join public.centros_costo cc on cc.id = p.centro_costo_id
      left join public.asientos_contables a
        on a.cuenta_codigo = p.cuenta_codigo
       and (p.centro_costo_id is null or a.centro_costo_id = p.centro_costo_id)
      left join public.comprobantes_contables co
        on co.id = a.comprobante_id
       and co.estado = 'Contabilizado'
       and co.fecha between make_date(p_anio, 1, 1) and v_hasta
     where p.anio = p_anio
     group by p.cuenta_codigo, c.nombre, p.centro_costo_id, cc.nombre, p.valor_anual, c.codigo
     order by p.cuenta_codigo, cc.nombre;
end;
$$;

revoke all on function public.contabilizar_comprobante(uuid) from public, anon;
revoke all on function public.anular_comprobante(uuid, text) from public, anon;
revoke all on function public.cerrar_periodo_contable(integer, integer) from public, anon;
revoke all on function public.reabrir_periodo_contable(integer, integer) from public, anon;
revoke all on function public.contabilidad_balance_prueba(date, date) from public, anon;
revoke all on function public.contabilidad_libro_diario(date, date) from public, anon;
revoke all on function public.contabilidad_libro_mayor(text, date, date) from public, anon;
revoke all on function public.contabilidad_estado_resultados(date, date) from public, anon;
revoke all on function public.contabilidad_balance_general(date) from public, anon;
revoke all on function public.contabilidad_auxiliar_tercero(uuid, date, date) from public, anon;
revoke all on function public.contabilidad_ejecucion_presupuesto(integer, date) from public, anon;

grant execute on function public.contabilizar_comprobante(uuid) to authenticated;
grant execute on function public.anular_comprobante(uuid, text) to authenticated;
grant execute on function public.cerrar_periodo_contable(integer, integer) to authenticated;
grant execute on function public.reabrir_periodo_contable(integer, integer) to authenticated;
grant execute on function public.contabilidad_balance_prueba(date, date) to authenticated;
grant execute on function public.contabilidad_libro_diario(date, date) to authenticated;
grant execute on function public.contabilidad_libro_mayor(text, date, date) to authenticated;
grant execute on function public.contabilidad_estado_resultados(date, date) to authenticated;
grant execute on function public.contabilidad_balance_general(date) to authenticated;
grant execute on function public.contabilidad_auxiliar_tercero(uuid, date, date) to authenticated;
grant execute on function public.contabilidad_ejecucion_presupuesto(integer, date) to authenticated;

-- ----------------------------------------------------------------------------
-- 9) RLS
-- ----------------------------------------------------------------------------
do $$
declare
  tabla text;
begin
  foreach tabla in array array[
    'centros_costo',
    'terceros_contables',
    'plan_cuentas',
    'tarifas_impuestos',
    'periodos_contables',
    'comprobantes_contables',
    'asientos_contables',
    'activos_fijos',
    'depreciaciones_activos',
    'presupuestos_contables'
  ]
  loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('revoke all on public.%I from anon', tabla);
    execute format('grant select, insert, update, delete on public.%I to authenticated', tabla);

    execute format('drop policy if exists %I on public.%I', tabla || '_select', tabla);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.puede_ver_contabilidad())',
      tabla || '_select', tabla
    );
    execute format('drop policy if exists %I on public.%I', tabla || '_insert', tabla);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.puede_escribir_contabilidad())',
      tabla || '_insert', tabla
    );
    execute format('drop policy if exists %I on public.%I', tabla || '_update', tabla);
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.puede_escribir_contabilidad()) with check (public.puede_escribir_contabilidad())',
      tabla || '_update', tabla
    );
    execute format('drop policy if exists %I on public.%I', tabla || '_delete', tabla);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.puede_escribir_contabilidad())',
      tabla || '_delete', tabla
    );
  end loop;
end
$$;

-- La auditoría solo se escribe por triggers; nadie la edita desde el cliente.
alter table public.auditoria_contable enable row level security;
revoke all on public.auditoria_contable from anon, authenticated;
grant select on public.auditoria_contable to authenticated;
drop policy if exists auditoria_contable_select on public.auditoria_contable;
create policy auditoria_contable_select on public.auditoria_contable
  for select to authenticated
  using (public.puede_ver_contabilidad());

-- Alinear las tablas de caja de la migración 026 con el mismo criterio:
-- el Representante Legal consulta, pero no escribe.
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
    if to_regclass('public.' || tabla) is not null then
      execute format('drop policy if exists %I on public.%I', tabla || '_select', tabla);
      execute format(
        'create policy %I on public.%I for select to authenticated using (public.puede_ver_contabilidad())',
        tabla || '_select', tabla
      );
      execute format('drop policy if exists %I on public.%I', tabla || '_insert', tabla);
      execute format(
        'create policy %I on public.%I for insert to authenticated with check (public.puede_escribir_contabilidad())',
        tabla || '_insert', tabla
      );
      execute format('drop policy if exists %I on public.%I', tabla || '_update', tabla);
      execute format(
        'create policy %I on public.%I for update to authenticated using (public.puede_escribir_contabilidad()) with check (public.puede_escribir_contabilidad())',
        tabla || '_update', tabla
      );
      execute format('drop policy if exists %I on public.%I', tabla || '_delete', tabla);
      execute format(
        'create policy %I on public.%I for delete to authenticated using (public.puede_escribir_contabilidad())',
        tabla || '_delete', tabla
      );
    end if;
  end loop;
end
$$;

-- ----------------------------------------------------------------------------
-- 10) Semillas: PUC, centros de costo y tarifas
-- ----------------------------------------------------------------------------
insert into public.plan_cuentas (codigo, nombre, tipo, naturaleza, nivel, es_auxiliar, requiere_tercero) values
  ('1',    'Activo',                                      'Activo',     'Debito',  1, false, false),
  ('11',   'Disponible',                                   'Activo',     'Debito',  2, false, false),
  ('1105', 'Caja',                                         'Activo',     'Debito',  4, true,  false),
  ('1110', 'Bancos',                                       'Activo',     'Debito',  4, true,  false),
  ('1120', 'Cuentas de ahorro',                            'Activo',     'Debito',  4, true,  false),
  ('13',   'Deudores',                                     'Activo',     'Debito',  2, false, false),
  ('1305', 'Clientes',                                     'Activo',     'Debito',  4, true,  true),
  ('1355', 'Anticipo de impuestos',                        'Activo',     'Debito',  4, true,  false),
  ('14',   'Inventarios',                                  'Activo',     'Debito',  2, false, false),
  ('1435', 'Mercancías no fabricadas por la empresa',      'Activo',     'Debito',  4, true,  false),
  ('15',   'Propiedades, planta y equipo',                 'Activo',     'Debito',  2, false, false),
  ('1524', 'Equipo de oficina',                            'Activo',     'Debito',  4, true,  false),
  ('1528', 'Equipo de computación y comunicación',         'Activo',     'Debito',  4, true,  false),
  ('1540', 'Flota y equipo de transporte',                 'Activo',     'Debito',  4, true,  false),
  ('1592', 'Depreciación acumulada',                       'Activo',     'Credito', 4, true,  false),
  ('2',    'Pasivo',                                       'Pasivo',     'Credito', 1, false, false),
  ('22',   'Proveedores',                                  'Pasivo',     'Credito', 2, false, false),
  ('2205', 'Proveedores nacionales',                       'Pasivo',     'Credito', 4, true,  true),
  ('23',   'Cuentas por pagar',                            'Pasivo',     'Credito', 2, false, false),
  ('2375', 'Retención en la fuente',                       'Pasivo',     'Credito', 4, true,  false),
  ('24',   'Impuestos, gravámenes y tasas',                'Pasivo',     'Credito', 2, false, false),
  ('2408', 'Impuesto sobre las ventas por pagar',          'Pasivo',     'Credito', 4, true,  false),
  ('25',   'Obligaciones laborales',                       'Pasivo',     'Credito', 2, false, false),
  ('2505', 'Salarios por pagar',                           'Pasivo',     'Credito', 4, true,  false),
  ('3',    'Patrimonio',                                   'Patrimonio', 'Credito', 1, false, false),
  ('31',   'Capital social',                               'Patrimonio', 'Credito', 2, false, false),
  ('3115', 'Aportes sociales',                             'Patrimonio', 'Credito', 4, true,  false),
  ('36',   'Resultados del ejercicio',                     'Patrimonio', 'Credito', 2, false, false),
  ('3605', 'Utilidad del ejercicio',                       'Patrimonio', 'Credito', 4, true,  false),
  ('4',    'Ingresos',                                     'Ingreso',    'Credito', 1, false, false),
  ('41',   'Operacionales',                                'Ingreso',    'Credito', 2, false, false),
  ('4105', 'Comercio al por mayor y al por menor',         'Ingreso',    'Credito', 4, true,  false),
  ('4135', 'Servicios de instalación y mantenimiento',     'Ingreso',    'Credito', 4, true,  false),
  ('5',    'Gastos',                                       'Gasto',      'Debito',  1, false, false),
  ('51',   'Gastos de administración',                     'Gasto',      'Debito',  2, false, false),
  ('5105', 'Gastos de personal',                           'Gasto',      'Debito',  4, true,  false),
  ('5135', 'Servicios',                                    'Gasto',      'Debito',  2, false, false),
  ('5160', 'Depreciaciones',                               'Gasto',      'Debito',  4, true,  false),
  ('52',   'Gastos de ventas',                             'Gasto',      'Debito',  2, false, false),
  ('5205', 'Gastos de personal',                           'Gasto',      'Debito',  4, true,  false),
  ('53',   'Impuestos',                                    'Gasto',      'Debito',  2, false, false),
  ('5305', 'Impuesto de renta y complementarios',          'Gasto',      'Debito',  4, true,  false),
  ('54',   'Gastos financieros',                           'Gasto',      'Debito',  2, false, false),
  ('5405', 'Gastos bancarios',                             'Gasto',      'Debito',  4, true,  false),
  ('6',    'Costos de ventas',                             'Costo',      'Debito',  1, false, false),
  ('61',   'Costo de ventas',                              'Costo',      'Debito',  2, false, false),
  ('6135', 'Costo de ventas de servicios',                 'Costo',      'Debito',  4, true,  false),
  ('7',    'Costos de producción',                         'Costo',      'Debito',  1, false, false)
on conflict (codigo) do nothing;

insert into public.centros_costo (codigo, nombre) values
  ('ADMIN',       'Administración'),
  ('VENTAS',      'Ventas y comercial'),
  ('TALLER',      'Taller y producción'),
  ('INSTALACION', 'Instalación en obra'),
  ('BODEGA',      'Bodega y almacén')
on conflict (codigo) do nothing;

insert into public.tarifas_impuestos (nombre, tipo, tarifa, cuenta_codigo) values
  ('IVA 19%',                    'IVA',        19.000, '2408'),
  ('IVA 5%',                     'IVA',         5.000, '2408'),
  ('IVA 0%',                     'IVA',         0.000, '2408'),
  ('Retefuente servicios 10%',   'Retefuente', 10.000, '2375'),
  ('Retefuente servicios 11%',   'Retefuente', 11.000, '2375'),
  ('Retefuente compras 2.5%',    'Retefuente',  2.500, '2375'),
  ('ReteICA',                    'ReteICA',     0.414, '2375'),
  ('ReteIVA 15%',                'ReteIVA',    15.000, '2375')
on conflict (nombre) do nothing;

notify pgrst, 'reload schema';

-- FIN: supabase\migrations\029_contabilidad_general.sql

-- ----------------------------------------------------------------------------
-- INICIO: supabase\APLICAR_PENDIENTES.sql
-- ----------------------------------------------------------------------------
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

-- FIN: supabase\APLICAR_PENDIENTES.sql
