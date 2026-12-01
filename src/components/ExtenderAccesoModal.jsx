import { useEffect, useState } from 'react';
import { CalendarClock, ShieldAlert } from 'lucide-react';

import { supabase } from '../lib/supabase';
import Modal from './Modal';

function fechaHoraBogota(fecha) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(fecha);
  const valores = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
  return `${valores.year}-${valores.month}-${valores.day}T${valores.hour}:${valores.minute}`;
}

function explicarError(error) {
  const mensaje = error?.message || 'No se pudo extender el acceso.';
  if (/herramienta_accesos_extendidos/i.test(mensaje)) {
    return `Falta aplicar la migración 014 de extensiones de horario en Supabase. Detalle: ${mensaje}`;
  }
  return mensaje;
}

export default function ExtenderAccesoModal({ abierto, perfil, onClose, onGuardado }) {
  const [colaboradores, setColaboradores] = useState([]);
  const [colaboradorId, setColaboradorId] = useState('');
  const [modoVarios, setModoVarios] = useState(false);
  const [colaboradoresSeleccionados, setColaboradoresSeleccionados] = useState([]);
  const [venceEn, setVenceEn] = useState(() => fechaHoraBogota(new Date(Date.now() + 2 * 60 * 60 * 1000)));
  const [motivo, setMotivo] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!abierto) return undefined;
    let activo = true;

    supabase
      .from('perfiles_usuario')
      .select('id, nombre_completo, rol, activo')
      .order('nombre_completo', { ascending: true })
      .then(({ data, error: errorConsulta }) => {
        if (!activo) return;
        if (errorConsulta) throw errorConsulta;
        const filasActivas = (data || []).filter((fila) => fila.activo !== false);
        setColaboradores(filasActivas);
        setColaboradorId((actual) =>
          filasActivas.some((fila) => fila.id === actual) ? actual : '',
        );
      })
      .catch((errorCarga) => {
        if (activo) setError(errorCarga.message || 'No se pudieron cargar los empleados.');
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [abierto]);

  const guardar = async (evento) => {
    evento.preventDefault();
    if (guardando) return;

    const expiracion = new Date(`${venceEn}:00-05:00`);
    const usuariosSeleccionados = modoVarios
      ? colaboradoresSeleccionados
      : colaboradorId
        ? [colaboradorId]
        : [];
    if (!usuariosSeleccionados.length) {
      setError(modoVarios
        ? 'Selecciona al menos un empleado que necesite continuar trabajando.'
        : 'Selecciona el empleado que necesita continuar trabajando.');
      return;
    }
    if (Number.isNaN(expiracion.getTime()) || expiracion <= new Date()) {
      setError('La fecha y hora de vencimiento deben ser posteriores a este momento.');
      return;
    }

    setGuardando(true);
    setError('');
    try {
      const { error: errorInsert } = await supabase
        .from('herramienta_accesos_extendidos')
        .insert(usuariosSeleccionados.map((usuarioId) => ({
          usuario_id: usuarioId,
          vence_en: expiracion.toISOString(),
          motivo: motivo.trim() || null,
          concedido_por: perfil?.id ?? null,
          concedido_por_nombre: perfil?.nombre_completo ?? null,
        })));
      if (errorInsert) throw errorInsert;

      onGuardado?.();
      onClose();
    } catch (errorGuardar) {
      setError(explicarError(errorGuardar));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal
      abierto={abierto}
      onClose={onClose}
      icono={<CalendarClock size={20} />}
      titulo="Extender acceso fuera de horario"
      subtitulo="Concede acceso temporal a un empleado. Se cerrará automáticamente al vencer."
      ancho="max-w-lg"
    >
      <form onSubmit={guardar} className="space-y-4">
        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
            <ShieldAlert size={15} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <label className="flex items-center gap-2 text-xs font-semibold text-slate-300">
          <input
            type="checkbox"
            checked={modoVarios}
            disabled={cargando}
            onChange={(evento) => {
              const activar = evento.target.checked;
              if (activar) {
                setColaboradoresSeleccionados(colaboradorId ? [colaboradorId] : []);
              } else {
                setColaboradorId(colaboradoresSeleccionados[0] || '');
              }
              setModoVarios(activar);
            }}
            className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-blue-600 focus:ring-blue-500"
          />
          Extender acceso a varios empleados
        </label>

        {modoVarios ? (
          <fieldset disabled={cargando} className="max-h-44 space-y-2 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-3">
            <legend className="px-1 text-xs font-semibold text-slate-300">Selecciona los empleados</legend>
            {colaboradores.map((colaborador) => (
              <label key={colaborador.id} className="flex items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={colaboradoresSeleccionados.includes(colaborador.id)}
                  onChange={(evento) => {
                    setColaboradoresSeleccionados((actuales) => (
                      evento.target.checked
                        ? [...actuales, colaborador.id]
                        : actuales.filter((id) => id !== colaborador.id)
                    ));
                  }}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-blue-600 focus:ring-blue-500"
                />
                <span>{colaborador.nombre_completo} · {colaborador.rol}</span>
              </label>
            ))}
            {!cargando && !colaboradores.length && (
              <p className="text-xs text-slate-400">No hay empleados activos disponibles.</p>
            )}
          </fieldset>
        ) : (
          <label className="block space-y-1 text-xs font-semibold text-slate-300">
            Empleado
            <select
              required
              value={colaboradorId}
              onChange={(evento) => setColaboradorId(evento.target.value)}
              disabled={cargando}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              <option value="">{cargando ? 'Cargando empleados...' : 'Selecciona un empleado...'}</option>
              {colaboradores.map((colaborador) => (
                <option key={colaborador.id} value={colaborador.id}>
                  {colaborador.nombre_completo} · {colaborador.rol}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="block space-y-1 text-xs font-semibold text-slate-300">
          Acceso permitido hasta (hora de Colombia)
          <input
            type="datetime-local"
            required
            value={venceEn}
            min={fechaHoraBogota(new Date())}
            onChange={(evento) => setVenceEn(evento.target.value)}
            className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
          />
        </label>

        <label className="block space-y-1 text-xs font-semibold text-slate-300">
          Motivo (opcional)
          <textarea
            rows="2"
            value={motivo}
            onChange={(evento) => setMotivo(evento.target.value)}
            placeholder="Ej. Instalación demorada en obra"
            className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
          />
        </label>

        <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
          <button type="button" onClick={onClose} className="rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-300">
            Cerrar
          </button>
          <button
            type="submit"
            disabled={guardando || cargando || !colaboradores.length}
            className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {guardando ? 'Guardando...' : modoVarios ? 'Extender accesos' : 'Extender acceso'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
