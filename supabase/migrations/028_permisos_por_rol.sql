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
