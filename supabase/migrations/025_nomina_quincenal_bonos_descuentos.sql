-- Guarda bonos y descuentos adicionales en cada registro de nómina quincenal.

alter table public.registros_nomina
  add column if not exists bonificaciones numeric(14, 2) not null default 0
    check (bonificaciones >= 0),
  add column if not exists descuento_extra numeric(14, 2) not null default 0
    check (descuento_extra >= 0);

notify pgrst, 'reload schema';
