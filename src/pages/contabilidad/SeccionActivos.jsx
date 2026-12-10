import { useMemo, useState } from 'react';
import { Pencil, Play, Trash2 } from 'lucide-react';

import { BotonGuardar, Campo, EstadoVacio } from './UI';
import {
  INPUT,
  activoVacio,
  fechaFinMes,
  mesActualISO,
  numero,
} from './comun';
import { supabase } from '../../lib/supabase';

function dinero(valor) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number(valor || 0));
}

export default function SeccionActivos({
  activos,
  depreciaciones,
  cuentas,
  centros,
  terceros,
  guardar,
  eliminarRegistro,
  mostrar,
  onReload,
  soloLectura = false,
}) {
  const [form, setForm] = useState(activoVacio);
  const [editando, setEditando] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [periodo, setPeriodo] = useState(mesActualISO);
  const [generando, setGenerando] = useState(false);

  const cuentasActivo = useMemo(
    () => cuentas.filter((cuenta) => cuenta.tipo === 'Activo' && cuenta.activo),
    [cuentas],
  );
  const cuentasGasto = useMemo(
    () => cuentas.filter((cuenta) => cuenta.tipo === 'Gasto' && cuenta.activo),
    [cuentas],
  );

  const editar = (activo) => {
    setForm({
      ...activo,
      valor_adquisicion: String(activo.valor_adquisicion || ''),
      valor_residual: String(activo.valor_residual || ''),
      vida_util_meses: String(activo.vida_util_meses || ''),
      depreciacion_acumulada: String(activo.depreciacion_acumulada || ''),
      centro_costo_id: activo.centro_costo_id || '',
      tercero_id: activo.tercero_id || '',
      observaciones: activo.observaciones || '',
    });
    setEditando(activo.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const enviar = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    try {
      if (!form.nombre.trim()) throw new Error('Escribe el nombre del activo.');
      if (numero(form.valor_adquisicion) <= 0) {
        throw new Error('El valor de adquisición debe ser mayor que cero.');
      }
      if (numero(form.vida_util_meses) <= 0) {
        throw new Error('La vida útil debe ser mayor que cero meses.');
      }
      if (numero(form.valor_residual) > numero(form.valor_adquisicion)) {
        throw new Error('El valor residual no puede superar el valor de adquisición.');
      }
      await guardar(
        {
          ...form,
          valor_adquisicion: numero(form.valor_adquisicion),
          valor_residual: numero(form.valor_residual),
          vida_util_meses: Number(form.vida_util_meses),
          depreciacion_acumulada: numero(form.depreciacion_acumulada),
          centro_costo_id: form.centro_costo_id || null,
          tercero_id: form.tercero_id || null,
          observaciones: form.observaciones.trim() || null,
        },
        editando,
      );
      setForm(activoVacio());
      setEditando(null);
      mostrar('Activo guardado', 'El activo fijo quedó registrado.', 'exito');
    } catch (error) {
      mostrar('No se pudo guardar el activo', error.message || 'Revisa los datos.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const generarDepreciacion = async () => {
    setGenerando(true);
    try {
      if (!periodo) throw new Error('Selecciona el mes a depreciar.');
      const fecha = fechaFinMes(periodo);
      const generados = [];
      const pendientes = activos.filter((activo) => activo.estado === 'Activo');

      for (const activo of pendientes) {
        const valorAdquisicion = numero(activo.valor_adquisicion);
        const valorResidual = numero(activo.valor_residual);
        const acumulada = numero(activo.depreciacion_acumulada);
        const base = Math.max(0, valorAdquisicion - valorResidual);
        const pendiente = Math.max(0, base - acumulada);
        if (pendiente <= 0.005) continue;

        const yaDepreciado = depreciaciones.some(
          (fila) =>
            fila.activo_id === activo.id && String(fila.periodo).slice(0, 7) === periodo,
        );
        if (yaDepreciado) continue;

        const mensual = base / Number(activo.vida_util_meses || 1);
        const valor = Math.min(mensual, pendiente);
        if (valor <= 0.005) continue;

        const { data: comprobante, error: errorComprobante } = await supabase
          .from('comprobantes_contables')
          .insert({
            tipo: 'Depreciacion',
            fecha,
            descripcion: `Depreciación ${periodo} · ${activo.nombre}`,
            tercero_id: activo.tercero_id || null,
            centro_costo_id: activo.centro_costo_id || null,
          })
          .select('id')
          .single();
        if (errorComprobante) throw errorComprobante;

        const { error: errorAsientos } = await supabase.from('asientos_contables').insert([
          {
            comprobante_id: comprobante.id,
            cuenta_codigo: activo.cuenta_gasto || '5160',
            tercero_id: activo.tercero_id || null,
            centro_costo_id: activo.centro_costo_id || null,
            detalle: `Depreciación ${activo.nombre}`,
            debito: valor,
            credito: 0,
          },
          {
            comprobante_id: comprobante.id,
            cuenta_codigo: activo.cuenta_depreciacion || '1592',
            tercero_id: activo.tercero_id || null,
            centro_costo_id: activo.centro_costo_id || null,
            detalle: `Depreciación acumulada ${activo.nombre}`,
            debito: 0,
            credito: valor,
          },
        ]);
        if (errorAsientos) throw errorAsientos;

        const { error: errorContabilizar } = await supabase.rpc('contabilizar_comprobante', {
          p_id: comprobante.id,
        });
        if (errorContabilizar) throw errorContabilizar;

        const { error: errorRegistro } = await supabase.from('depreciaciones_activos').insert({
          activo_id: activo.id,
          periodo: fecha,
          valor,
          comprobante_id: comprobante.id,
        });
        if (errorRegistro) throw errorRegistro;

        const { error: errorActivo } = await supabase
          .from('activos_fijos')
          .update({ depreciacion_acumulada: acumulada + valor })
          .eq('id', activo.id);
        if (errorActivo) throw errorActivo;

        generados.push(activo.nombre);
      }

      if (generados.length) {
        mostrar(
          'Depreciación generada',
          `Se contabilizaron ${generados.length} activo(s) para ${periodo}.`,
          'exito',
        );
      } else {
        mostrar(
          'Sin depreciaciones pendientes',
          'Todos los activos ya están depreciados en ese mes o llegaron a su valor residual.',
          'advertencia',
        );
      }
      onReload();
    } catch (error) {
      mostrar(
        'No se pudo generar la depreciación',
        error.message || 'Revisa las cuentas y el período.',
        'error',
      );
      onReload();
    } finally {
      setGenerando(false);
    }
  };

  return (
    <section className="space-y-5">
      {!soloLectura && (
      <form
        onSubmit={enviar}
        className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">
              {editando ? 'Editar activo fijo' : 'Nuevo activo fijo'}
            </h2>
            <p className="text-[10px] text-slate-500">
              La depreciación mensual se calcula en línea recta: (valor de adquisición − valor
              residual) ÷ vida útil en meses.
            </p>
          </div>
          {editando && (
            <button
              type="button"
              onClick={() => {
                setForm(activoVacio());
                setEditando(null);
              }}
              className="rounded-xl bg-slate-800 px-3 py-2 text-xs text-slate-300"
            >
              Cancelar edición
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo etiqueta="Nombre">
            <input
              required
              value={form.nombre}
              onChange={(evento) => setForm({ ...form, nombre: evento.target.value })}
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Categoría">
            <input
              value={form.categoria}
              onChange={(evento) => setForm({ ...form, categoria: evento.target.value })}
              placeholder="Equipo, vehículo, inmueble..."
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Fecha de compra">
            <input
              type="date"
              value={form.fecha_compra}
              onChange={(evento) => setForm({ ...form, fecha_compra: evento.target.value })}
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Valor de adquisición">
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={form.valor_adquisicion}
              onChange={(evento) =>
                setForm({ ...form, valor_adquisicion: evento.target.value })
              }
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Valor residual">
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.valor_residual}
              onChange={(evento) => setForm({ ...form, valor_residual: evento.target.value })}
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Vida útil (meses)">
            <input
              required
              type="number"
              min="1"
              step="1"
              value={form.vida_util_meses}
              onChange={(evento) =>
                setForm({ ...form, vida_util_meses: evento.target.value })
              }
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Cuenta del activo">
            <select
              value={form.cuenta_activo}
              onChange={(evento) => setForm({ ...form, cuenta_activo: evento.target.value })}
              className={INPUT}
            >
              <option value="">Sin cuenta</option>
              {cuentasActivo.map((cuenta) => (
                <option key={cuenta.codigo} value={cuenta.codigo}>
                  {cuenta.codigo} · {cuenta.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Cuenta depreciación acumulada">
            <select
              value={form.cuenta_depreciacion}
              onChange={(evento) =>
                setForm({ ...form, cuenta_depreciacion: evento.target.value })
              }
              className={INPUT}
            >
              <option value="">Sin cuenta</option>
              {cuentasActivo.map((cuenta) => (
                <option key={cuenta.codigo} value={cuenta.codigo}>
                  {cuenta.codigo} · {cuenta.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Cuenta del gasto">
            <select
              value={form.cuenta_gasto}
              onChange={(evento) => setForm({ ...form, cuenta_gasto: evento.target.value })}
              className={INPUT}
            >
              <option value="">Sin cuenta</option>
              {cuentasGasto.map((cuenta) => (
                <option key={cuenta.codigo} value={cuenta.codigo}>
                  {cuenta.codigo} · {cuenta.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Centro de costo">
            <select
              value={form.centro_costo_id}
              onChange={(evento) =>
                setForm({ ...form, centro_costo_id: evento.target.value })
              }
              className={INPUT}
            >
              <option value="">Sin centro</option>
              {centros.map((centro) => (
                <option key={centro.id} value={centro.id}>
                  {centro.codigo} · {centro.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Proveedor / tercero">
            <select
              value={form.tercero_id}
              onChange={(evento) => setForm({ ...form, tercero_id: evento.target.value })}
              className={INPUT}
            >
              <option value="">Sin tercero</option>
              {terceros.map((tercero) => (
                <option key={tercero.id} value={tercero.id}>
                  {tercero.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Estado">
            <select
              value={form.estado}
              onChange={(evento) => setForm({ ...form, estado: evento.target.value })}
              className={INPUT}
            >
              <option>Activo</option>
              <option>Vendido</option>
              <option>Dado de baja</option>
            </select>
          </Campo>
          <Campo etiqueta="Observaciones">
            <input
              value={form.observaciones}
              onChange={(evento) => setForm({ ...form, observaciones: evento.target.value })}
              className={INPUT}
            />
          </Campo>
          <div className="flex items-end">
            <BotonGuardar
              guardando={guardando}
              texto={editando ? 'Guardar cambios' : 'Crear activo'}
            />
          </div>
        </div>
      </form>
      )}

      {!soloLectura && (
      <div className="rounded-3xl border border-slate-800 bg-slate-900 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-white">Depreciación mensual</h2>
            <p className="text-[10px] text-slate-500">
              Genera un comprobante por cada activo pendiente y actualiza la depreciación
              acumulada.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Campo etiqueta="Período">
              <input
                type="month"
                value={periodo}
                onChange={(evento) => setPeriodo(evento.target.value)}
                className={INPUT}
              />
            </Campo>
            <button
              type="button"
              onClick={generarDepreciacion}
              disabled={generando}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Play size={14} /> {generando ? 'Generando...' : 'Generar depreciación'}
            </button>
          </div>
        </div>
      </div>
      )}

      <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
        <table className="w-full min-w-[1050px] text-left text-xs">
          <thead className="text-slate-400">
            <tr className="border-b border-slate-800">
              <th className="p-3">Activo</th>
              <th className="p-3">Compra</th>
              <th className="p-3">Valor</th>
              <th className="p-3">Vida útil</th>
              <th className="p-3">Dep. acumulada</th>
              <th className="p-3">Saldo</th>
              <th className="p-3">Estado</th>
              <th className="p-3">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {activos.map((activo) => {
              const saldo = Math.max(
                0,
                numero(activo.valor_adquisicion) -
                  numero(activo.valor_residual) -
                  numero(activo.depreciacion_acumulada),
              );
              return (
                <tr key={activo.id} className="border-b border-slate-800/70 text-slate-300">
                  <td className="p-3">
                    <strong className="text-white">{activo.nombre}</strong>
                    <span className="block text-[10px] text-slate-500">
                      {activo.categoria}
                    </span>
                  </td>
                  <td className="p-3">{activo.fecha_compra}</td>
                  <td className="p-3">{dinero(activo.valor_adquisicion)}</td>
                  <td className="p-3">{activo.vida_util_meses} meses</td>
                  <td className="p-3">{dinero(activo.depreciacion_acumulada)}</td>
                  <td className="p-3 font-bold text-white">{dinero(saldo)}</td>
                  <td className="p-3">{activo.estado}</td>
                  <td className="p-3">
                    {soloLectura ? (
                      <span className="text-slate-500">—</span>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => editar(activo)}
                          className="inline-flex items-center gap-1 text-blue-300"
                        >
                          <Pencil size={13} /> Editar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            eliminarRegistro('activos_fijos', 'id', activo.id, activo.nombre)
                          }
                          className="inline-flex items-center gap-1 text-red-300"
                        >
                          <Trash2 size={13} /> Eliminar
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {!activos.length && (
              <EstadoVacio colSpan={8}>No hay activos fijos registrados.</EstadoVacio>
            )}
          </tbody>
        </table>
      </div>

      {depreciaciones.length > 0 && (
        <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
          <div className="border-b border-slate-800 p-4">
            <h2 className="text-sm font-bold text-white">Últimas depreciaciones</h2>
          </div>
          <table className="w-full min-w-[650px] text-left text-xs">
            <thead className="text-slate-400">
              <tr className="border-b border-slate-800">
                <th className="p-3">Activo</th>
                <th className="p-3">Período</th>
                <th className="p-3">Valor</th>
                <th className="p-3">Comprobante</th>
              </tr>
            </thead>
            <tbody>
              {depreciaciones.slice(0, 50).map((fila) => {
                const activo = activos.find((item) => item.id === fila.activo_id);
                return (
                  <tr key={fila.id} className="border-b border-slate-800/70 text-slate-300">
                    <td className="p-3">{activo?.nombre || 'Activo'}</td>
                    <td className="p-3">{String(fila.periodo).slice(0, 7)}</td>
                    <td className="p-3">{dinero(fila.valor)}</td>
                    <td className="p-3 font-mono text-[10px] text-slate-500">
                      {fila.comprobante_id || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
