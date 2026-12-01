-- El Administrador conserva los permisos administrativos, pero no puede gestionar Super Admin.

create or replace function public.rol_es_super_administrador(p_rol text)
returns boolean
language sql
immutable
as $$
  select lower(btrim(coalesce(p_rol, ''))) in (
    'super admin',
    'super administrador',
    'super_admin',
    'super_administrador',
    'superadmin',
    'superadministrador'
  );
$$;

create or replace function public.rol_administrativo_gestionable(p_rol text)
returns boolean
language sql
immutable
as $$
  select lower(btrim(coalesce(p_rol, ''))) = 'administrador'
    or public.rol_personal_no_privilegiado(p_rol);
$$;

revoke all on function public.rol_es_super_administrador(text) from public, anon;
revoke all on function public.rol_administrativo_gestionable(text) from public, anon;
grant execute on function public.rol_es_super_administrador(text) to authenticated;
grant execute on function public.rol_administrativo_gestionable(text) to authenticated;

create or replace function public.proteger_campos_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.es_super_admin() then
    return new;
  end if;

  if public.es_admin() then
    if public.rol_es_super_administrador(new.rol) then
      raise exception 'Solo el Super Admin puede asignar o modificar ese rol.';
    end if;
    return new;
  end if;

  if public.es_administrativo() then
    if new.id = auth.uid() and new.rol is distinct from old.rol then
      raise exception 'No puedes cambiar tu propio rol.';
    end if;
    if not public.rol_administrativo_gestionable(new.rol)
       and not (new.id = auth.uid() and new.rol is not distinct from old.rol) then
      raise exception 'El área administrativa puede asignar Administrador, pero no Super Admin.';
    end if;
    if new.id = auth.uid() and new.activo = false then
      raise exception 'No puedes desactivar tu propio acceso.';
    end if;
    return new;
  end if;

  if new.rol is distinct from old.rol
     or new.salario is distinct from old.salario
     or new.departamento is distinct from old.departamento
     or new.tipo_contrato is distinct from old.tipo_contrato
     or new.fecha_ingreso is distinct from old.fecha_ingreso
     or new.documento_id is distinct from old.documento_id
     or new.activo is distinct from old.activo
     or new.descuento_salud_base is distinct from old.descuento_salud_base
     or new.descuento_pension_base is distinct from old.descuento_pension_base
     or new.otros_descuentos_base is distinct from old.otros_descuentos_base then
    raise exception 'No tienes permiso para modificar los datos laborales ni salariales.';
  end if;

  return new;
end
$$;

drop policy if exists "perfiles_select" on public.perfiles_usuario;
create policy "perfiles_select" on public.perfiles_usuario
  for select to authenticated
  using (
    id = auth.uid()
    or public.es_super_admin()
    or (public.es_admin() and not public.rol_es_super_administrador(rol))
    or (
      public.es_administrativo()
      and public.rol_administrativo_gestionable(rol)
    )
  );

drop policy if exists "perfiles_insert" on public.perfiles_usuario;
create policy "perfiles_insert" on public.perfiles_usuario
  for insert to authenticated
  with check (
    public.es_super_admin()
    or (public.es_admin() and not public.rol_es_super_administrador(rol))
    or (
      public.es_administrativo()
      and public.rol_administrativo_gestionable(rol)
    )
  );

drop policy if exists "perfiles_update" on public.perfiles_usuario;
create policy "perfiles_update" on public.perfiles_usuario
  for update to authenticated
  using (
    id = auth.uid()
    or public.es_super_admin()
    or (public.es_admin() and not public.rol_es_super_administrador(rol))
    or (
      public.es_administrativo()
      and public.rol_administrativo_gestionable(rol)
    )
  )
  with check (
    id = auth.uid()
    or public.es_super_admin()
    or (public.es_admin() and not public.rol_es_super_administrador(rol))
    or (
      public.es_administrativo()
      and public.rol_administrativo_gestionable(rol)
    )
  );

drop policy if exists "perfiles_delete" on public.perfiles_usuario;
create policy "perfiles_delete" on public.perfiles_usuario
  for delete to authenticated
  using (
    public.es_super_admin()
    or (public.es_admin() and not public.rol_es_super_administrador(rol))
    or (
      public.es_administrativo()
      and id <> auth.uid()
      and public.rol_administrativo_gestionable(rol)
    )
  );

create or replace function public.listar_empleados_administracion()
returns table (
  usuario_id uuid,
  nombre_completo text,
  salario numeric,
  descuento_salud_base numeric,
  descuento_pension_base numeric,
  otros_descuentos_base numeric,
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
    select p.id, p.nombre_completo, p.salario, p.descuento_salud_base,
           p.descuento_pension_base, p.otros_descuentos_base, p.talla_camisa,
           p.talla_pantalon, p.talla_calzado, p.activo
    from public.perfiles_usuario p
    where public.es_super_admin()
       or (public.es_admin() and not public.rol_es_super_administrador(p.rol))
       or p.id = auth.uid()
       or (
         public.es_administrativo()
         and public.rol_administrativo_gestionable(p.rol)
       )
    order by p.nombre_completo;
end
$$;

revoke all on function public.listar_empleados_administracion() from public, anon;
grant execute on function public.listar_empleados_administracion() to authenticated;

notify pgrst, 'reload schema';
