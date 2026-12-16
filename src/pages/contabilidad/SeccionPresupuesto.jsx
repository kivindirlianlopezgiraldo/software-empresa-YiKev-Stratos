import { useMemo, useState } from 'react';
import { Download, Pencil, Play, Trash2 } from 'lucide-react';

import { BotonGuardar, Campo, EstadoVacio } from './UI';
import {
  INPUT,
  descargarCSV,
  numero,
  presupuestoVacio,
} from './comun';
import { supabase } from '../../lib/supabase';

function dinero(valor) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number(valor || 0));
}

export default function SeccionPresupuesto({
  presupuestos,
  cuentas,
  centros,
  guardar,
  eliminarRegistro,
  mostrar,
  soloLectura = false,
}) {
  const [form, setForm] = useState(presupuestoVacio);
  const [editando, setEditando] = useState(null);
  const [anio, setAnio] = useState(String(new Date().getFullYear()));
  const [ejecucion, setEjecucion] = useState({});
  const [cargando, setCargando] = useState(false);
  const [calculado, setCalculado] = useState(false);

  const auxiliares = useMemo(
    () =>
      cuentas.filter(
        (cuenta) =>
          cuenta.es_auxiliar &&
          cuenta.activo &&
          ['Ingreso', 'Gasto', 'Costo'].includes(cuenta.tipo),
      ),
    [cuentas],
  );

  const delAnio = useMemo(
    () => presupuestos.filter((fila) => Number(fila.anio) === Number(anio)),
    [anio, presupuestos],
  );

  const totalPresupuesto = delAnio.reduce(
    (total, fila) => total + numero(fila.valor_anual),
    0,
  );
  const totalEjecutado = delAnio.reduce((total, fila) => {
    const clave = `${fila.cuenta_codigo}|${fila.centro_costo_id || ''}`;
    return total + numero(ejecucion[clave]);
  }, 0);

  const editar = (fila) => {
    setForm({
      ...fila,
      valor_anual: String(fila.valor_anual || ''),
      centro_costo_id: fila.centro_costo_id || '',
      observaciones: fila.observaciones || '',
    });
    setEditando(fila.id);
  };

  const enviar = async (evento) => {
    evento.preventDefault();
    try {
      if (!form.cuenta_codigo) throw new Error('Selecciona la cuenta.');
      if (numero(form.valor_anual) < 0) {
        throw new Error('El valor anual no puede ser negativo.');
      }
      await guardar(
        {
          ...form,
          anio: Number(form.anio),
          valor_anual: numero(form.valor_anual),
          centro_costo_id: form.centro_costo_id || null,
          observaciones: form.observaciones.trim() || null,
        },
        editando,
      );
      setForm({ ...presupuestoVacio(), anio: Number(anio) });
      setEditando(null);
      mostrar('Presupuesto guardado', 'La línea presupuestal quedó registrada.', 'exito');
    } catch (error) {
      mostrar('No se pudo guardar el presupuesto', error.message || 'Revisa los datos.', 'error');
    }
  };

  const calcular = async () => {
    setCargando(true);
    try {
      const { data, error } = await supabase.rpc('contabilidad_ejecucion_presupuesto', {
        p_anio: Number(anio),
        p_hasta: `${anio}-12-31`,
      });
      if (error) throw error;
      const mapa = {};
      (data || []).forEach((fila) => {
        const clave = `${fila.cuenta_codigo}|${fila.centro_costo_id || ''}`;
        mapa[clave] = Number(fila.ejecutado || 0);
      });
      setEjecucion(mapa);
      setCalculado(true);
    } catch (error) {
      mostrar(
        'No se pudo calcular la ejecución',
        error.message || 'Revisa el año y que la migración 029 esté aplicada.',
        'error',
      );
    } finally {
      setCargando(false);
    }
  };

  const exportar = () => {
    descargarCSV(`presupuesto-${anio}.csv`, [
      ['PRESUPUESTO', anio],
      ['Cuenta', 'Nombre', 'Centro costo', 'Presupuesto anual', 'Ejecutado', 'Diferencia', 'Ejecución %'],
      ...delAnio.map((fila) => {
        const cuenta = cuentas.find((item) => item.codigo === fila.cuenta_codigo);
        const centro = centros.find((item) => item.id === fila.centro_costo_id);
        const clave = `${fila.cuenta_codigo}|${fila.centro_costo_id || ''}`;
        const ejecutado = numero(ejecucion[clave]);
        const presupuesto = numero(fila.valor_anual);
        return [
          fila.cuenta_codigo,
          cuenta?.nombre || '',
          centro?.nombre || '',
          presupuesto,
          ejecutado,
          presupuesto - ejecutado,
          presupuesto > 0 ? ((ejecutado / presupuesto) * 100).toFixed(2) : '0.00',
        ];
      }),
    ]);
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
              {editando ? 'Editar línea presupuestal' : 'Nueva línea presupuestal'}
            </h2>
            <p className="text-[10px] text-slate-500">
              Presupuesta ingresos, gastos y costos por cuenta y centro de costo. La ejecución
              compara contra los comprobantes contabilizados del año.
            </p>
          </div>
          {editando && (
            <button
              type="button"
              onClick={() => {
                setForm({ ...presupuestoVacio(), anio: Number(anio) });
                setEditando(null);
              }}
              className="rounded-xl bg-slate-800 px-3 py-2 text-xs text-slate-300"
            >
              Cancelar edición
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo etiqueta="Año">
            <input
              type="number"
              min="2000"
              max="2200"
              value={form.anio}
              onChange={(evento) => setForm({ ...form, anio: evento.target.value })}
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Cuenta">
            <select
              value={form.cuenta_codigo}
              onChange={(evento) => setForm({ ...form, cuenta_codigo: evento.target.value })}
              className={INPUT}
            >
              <option value="">Selecciona una cuenta</option>
              {auxiliares.map((cuenta) => (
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
          <Campo etiqueta="Valor anual">
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={form.valor_anual}
              onChange={(evento) => setForm({ ...form, valor_anual: evento.target.value })}
              className={INPUT}
            />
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
              guardando={false}
              texto={editando ? 'Guardar cambios' : 'Crear línea'}
            />
          </div>
        </div>
      </form>
      )}

      <div className="rounded-3xl border border-slate-800 bg-slate-900 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-white">Ejecución presupuestal</h2>
            <p className="text-[10px] text-slate-500">
              Presupuesto {dinero(totalPresupuesto)} · Ejecutado {dinero(totalEjecutado)} ·{' '}
              {totalPresupuesto > 0
                ? `${((totalEjecutado / totalPresupuesto) * 100).toFixed(1)}%`
                : 'Sin presupuesto'}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Campo etiqueta="Año">
              <input
                type="number"
                min="2000"
                max="2200"
                value={anio}
                onChange={(evento) => {
                  setAnio(evento.target.value);
                  setEjecucion({});
                  setCalculado(false);
                }}
                className={INPUT}
              />
            </Campo>
            <button
              type="button"
              onClick={calcular}
              disabled={cargando}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Play size={14} /> {cargando ? 'Calculando...' : 'Calcular ejecución'}
            </button>
            <button
              type="button"
              onClick={exportar}
              disabled={!delAnio.length}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-bold text-slate-300 disabled:opacity-40"
            >
              <Download size={14} /> CSV
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
        <table className="w-full min-w-[1000px] text-left text-xs">
          <thead className="text-slate-400">
            <tr className="border-b border-slate-800">
              <th className="p-3">Cuenta</th>
              <th className="p-3">Centro costo</th>
              <th className="p-3">Presupuesto anual</th>
              <th className="p-3">Ejecutado</th>
              <th className="p-3">Diferencia</th>
              <th className="p-3">Ejecución</th>
              <th className="p-3">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {delAnio.map((fila) => {
              const cuenta = cuentas.find((item) => item.codigo === fila.cuenta_codigo);
              const centro = centros.find((item) => item.id === fila.centro_costo_id);
              const presupuesto = numero(fila.valor_anual);
              const clave = `${fila.cuenta_codigo}|${fila.centro_costo_id || ''}`;
              const ejecutado = numero(ejecucion[clave]);
              const porcentaje = presupuesto > 0 ? (ejecutado / presupuesto) * 100 : 0;
              return (
                <tr key={fila.id} className="border-b border-slate-800/70 text-slate-300">
                  <td className="p-3">
                    <span className="font-mono text-blue-200">{fila.cuenta_codigo}</span>
                    <span className="block text-[10px] text-slate-500">
                      {cuenta?.nombre || ''}
                    </span>
                  </td>
                  <td className="p-3">{centro?.nombre || '—'}</td>
                  <td className="p-3">{dinero(presupuesto)}</td>
                  <td className="p-3">{dinero(ejecutado)}</td>
                  <td className="p-3">{dinero(presupuesto - ejecutado)}</td>
                  <td className="p-3">
                    {calculado ? (
                      <span
                        className={
                          porcentaje > 100 ? 'font-bold text-red-300' : 'font-bold text-emerald-300'
                        }
                      >
                        {porcentaje.toFixed(1)}%
                      </span>
                    ) : (
                      <span className="text-slate-500">Sin calcular</span>
                    )}
                  </td>
                  <td className="p-3">
                    {soloLectura ? (
                      <span className="text-slate-500">—</span>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => editar(fila)}
                          className="inline-flex items-center gap-1 text-blue-300"
                        >
                          <Pencil size={13} /> Editar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            eliminarRegistro(
                              'presupuestos_contables',
                              'id',
                              fila.id,
                              'la línea presupuestal',
                            )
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
            {!delAnio.length && (
              <EstadoVacio colSpan={7}>No hay presupuesto registrado para {anio}.</EstadoVacio>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
