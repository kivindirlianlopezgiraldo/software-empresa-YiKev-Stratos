import { useState } from 'react';
import { CalendarDays, Lock, Unlock } from 'lucide-react';

import { Campo, EstadoVacio } from './UI';
import { INPUT } from './comun';
import { supabase } from '../../lib/supabase';
import useConfirm from '../../hooks/useConfirm';

function fechaHora(valor) {
  if (!valor) return '—';
  return new Date(valor).toLocaleString('es-CO', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export default function SeccionCierre({
  periodos,
  auditoria,
  permisos,
  onReload,
  mostrar,
  soloLectura = false,
}) {
  const confirmar = useConfirm();
  const hoy = new Date();
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState(hoy.getMonth() + 1);
  const [trabajando, setTrabajando] = useState(false);

  const puedeReabrir = Boolean(permisos?.esAdmin && !permisos?.esRepresentanteLegal);

  const cerrar = async () => {
    const confirmado = await confirmar({
      titulo: `Cerrar período ${anio}-${String(mes).padStart(2, '0')}`,
      mensaje:
        'Después del cierre no se podrán registrar ni modificar comprobantes de ese mes hasta reabrirlo.',
      confirmarTexto: 'Cerrar período',
    });
    if (!confirmado) return;
    setTrabajando(true);
    try {
      const { error } = await supabase.rpc('cerrar_periodo_contable', {
        p_anio: Number(anio),
        p_mes: Number(mes),
      });
      if (error) throw error;
      mostrar('Período cerrado', 'El período quedó bloqueado para nuevos movimientos.', 'exito');
      onReload();
    } catch (error) {
      mostrar('No se pudo cerrar el período', error.message || 'Revisa los borradores.', 'error');
    } finally {
      setTrabajando(false);
    }
  };

  const reabrir = async (fila) => {
    const confirmado = await confirmar({
      titulo: `Reabrir período ${fila.anio}-${String(fila.mes).padStart(2, '0')}`,
      mensaje:
        'La reapertura queda registrada en el período. Úsala solo para corregir errores autorizados.',
      confirmarTexto: 'Reabrir',
    });
    if (!confirmado) return;
    setTrabajando(true);
    try {
      const { error } = await supabase.rpc('reabrir_periodo_contable', {
        p_anio: fila.anio,
        p_mes: fila.mes,
      });
      if (error) throw error;
      mostrar('Período reabierto', 'Ya se pueden registrar movimientos nuevamente.', 'exito');
      onReload();
    } catch (error) {
      mostrar('No se pudo reabrir el período', error.message || 'Revisa tus permisos.', 'error');
    } finally {
      setTrabajando(false);
    }
  };

  const registrarAbierto = async () => {
    setTrabajando(true);
    try {
      const { error } = await supabase.from('periodos_contables').upsert(
        {
          anio: Number(anio),
          mes: Number(mes),
          estado: 'Abierto',
          observaciones: 'Período creado desde el ERP.',
        },
        { onConflict: 'anio,mes', ignoreDuplicates: true },
      );
      if (error) throw error;
      mostrar('Período registrado', 'El período quedó disponible para consulta.', 'exito');
      onReload();
    } catch (error) {
      mostrar('No se pudo registrar el período', error.message, 'error');
    } finally {
      setTrabajando(false);
    }
  };

  return (
    <section className="space-y-5">
      <div className="rounded-3xl border border-slate-800 bg-slate-900 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-white">Cierre contable mensual</h2>
            <p className="text-[10px] text-slate-500">
              Cierra el mes cuando todos los comprobantes estén contabilizados. El cierre
              bloquea la edición y los nuevos registros de ese período.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Campo etiqueta="Año">
              <input
                type="number"
                min="2000"
                max="2200"
                value={anio}
                onChange={(evento) => setAnio(evento.target.value)}
                className={INPUT}
              />
            </Campo>
            <Campo etiqueta="Mes">
              <select
                value={mes}
                onChange={(evento) => setMes(evento.target.value)}
                className={INPUT}
              >
                {Array.from({ length: 12 }, (_, indice) => indice + 1).map((valor) => (
                  <option key={valor} value={valor}>
                    {String(valor).padStart(2, '0')}
                  </option>
                ))}
              </select>
            </Campo>
            {!soloLectura && (
              <>
                <button
                  type="button"
                  onClick={registrarAbierto}
                  disabled={trabajando}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-bold text-slate-300 disabled:opacity-50"
                >
                  <CalendarDays size={14} /> Registrar período
                </button>
                <button
                  type="button"
                  onClick={cerrar}
                  disabled={trabajando}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Lock size={14} /> Cerrar período
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
        <div className="border-b border-slate-800 p-4">
          <h2 className="text-sm font-bold text-white">Períodos</h2>
        </div>
        <table className="w-full min-w-[850px] text-left text-xs">
          <thead className="text-slate-400">
            <tr className="border-b border-slate-800">
              <th className="p-3">Período</th>
              <th className="p-3">Estado</th>
              <th className="p-3">Cerrado por</th>
              <th className="p-3">Cerrado en</th>
              <th className="p-3">Reabierto en</th>
              <th className="p-3">Observaciones</th>
              <th className="p-3">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {periodos.map((fila) => (
              <tr key={fila.id} className="border-b border-slate-800/70 text-slate-300">
                <td className="p-3 font-mono">
                  {fila.anio}-{String(fila.mes).padStart(2, '0')}
                </td>
                <td className="p-3">
                  <span
                    className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                      fila.estado === 'Cerrado'
                        ? 'bg-red-500/15 text-red-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {fila.estado}
                  </span>
                </td>
                <td className="p-3 font-mono text-[10px] text-slate-500">
                  {fila.cerrado_por ? String(fila.cerrado_por).slice(0, 8) : '—'}
                </td>
                <td className="p-3">{fechaHora(fila.cerrado_en)}</td>
                <td className="p-3">{fechaHora(fila.reabierto_en)}</td>
                <td className="p-3">{fila.observaciones || '—'}</td>
                <td className="p-3">
                  {fila.estado === 'Cerrado' && puedeReabrir ? (
                    <button
                      type="button"
                      onClick={() => reabrir(fila)}
                      disabled={trabajando}
                      className="inline-flex items-center gap-1 text-amber-300 disabled:opacity-50"
                    >
                      <Unlock size={13} /> Reabrir
                    </button>
                  ) : (
                    <span className="text-slate-500">—</span>
                  )}
                </td>
              </tr>
            ))}
            {!periodos.length && (
              <EstadoVacio colSpan={7}>Todavía no hay períodos registrados.</EstadoVacio>
            )}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
        <div className="border-b border-slate-800 p-4">
          <h2 className="text-sm font-bold text-white">Auditoría contable</h2>
          <p className="text-[10px] text-slate-500">
            Registro automático de altas, cambios y anulaciones sobre comprobantes y asientos.
          </p>
        </div>
        <table className="w-full min-w-[900px] text-left text-xs">
          <thead className="text-slate-400">
            <tr className="border-b border-slate-800">
              <th className="p-3">Fecha</th>
              <th className="p-3">Tabla</th>
              <th className="p-3">Acción</th>
              <th className="p-3">Referencia</th>
              <th className="p-3">Detalle</th>
              <th className="p-3">Usuario</th>
            </tr>
          </thead>
          <tbody>
            {auditoria.map((fila) => (
              <tr key={fila.id} className="border-b border-slate-800/70 text-slate-300">
                <td className="p-3 whitespace-nowrap">{fechaHora(fila.creado_en)}</td>
                <td className="p-3">{fila.tabla}</td>
                <td className="p-3">
                  <span
                    className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                      fila.accion === 'DELETE'
                        ? 'bg-red-500/15 text-red-300'
                        : fila.accion === 'UPDATE'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {fila.accion}
                  </span>
                </td>
                <td className="p-3 font-mono text-[10px] text-slate-500">
                  {fila.registro_id ? String(fila.registro_id).slice(0, 8) : '—'}
                </td>
                <td className="p-3">
                  {fila.datos?.descripcion ||
                    fila.datos?.detalle ||
                    fila.datos?.nombre ||
                    fila.datos?.estado ||
                    '—'}
                </td>
                <td className="p-3 font-mono text-[10px] text-slate-500">
                  {fila.usuario_id ? String(fila.usuario_id).slice(0, 8) : 'sistema'}
                </td>
              </tr>
            ))}
            {!auditoria.length && (
              <EstadoVacio colSpan={6}>Todavía no hay movimientos auditados.</EstadoVacio>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
