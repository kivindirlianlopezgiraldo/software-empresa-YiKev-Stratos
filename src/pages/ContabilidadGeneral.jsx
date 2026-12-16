import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  FilePlus,
  Landmark,
  RefreshCw,
  Scale,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';

import { supabase } from '../lib/supabase';
import Toast from '../components/Toast';
import useConfirm from '../hooks/useConfirm';
import useToast from '../hooks/useToast';
import { numero } from './contabilidad/comun';
import SeccionPlan from './contabilidad/SeccionPlan';
import SeccionTerceros from './contabilidad/SeccionTerceros';
import SeccionComprobantes from './contabilidad/SeccionComprobantes';
import SeccionLibros from './contabilidad/SeccionLibros';
import SeccionEstados from './contabilidad/SeccionEstados';
import SeccionActivos from './contabilidad/SeccionActivos';
import SeccionPresupuesto from './contabilidad/SeccionPresupuesto';
import SeccionCatalogos from './contabilidad/SeccionCatalogos';
import SeccionCierre from './contabilidad/SeccionCierre';

const SECCIONES = [
  { id: 'comprobantes', etiqueta: 'Comprobantes', Icono: FilePlus },
  { id: 'plan', etiqueta: 'Plan de cuentas', Icono: BookOpen },
  { id: 'terceros', etiqueta: 'Terceros', Icono: Users },
  { id: 'libros', etiqueta: 'Libros', Icono: Landmark },
  { id: 'estados', etiqueta: 'Estados financieros', Icono: Scale },
  { id: 'activos', etiqueta: 'Activos fijos', Icono: Building2 },
  { id: 'presupuesto', etiqueta: 'Presupuesto', Icono: TrendingUp },
  { id: 'catalogos', etiqueta: 'Centros y tarifas', Icono: Settings2 },
  { id: 'cierre', etiqueta: 'Cierre y auditoría', Icono: ShieldCheck },
];

const TABLAS = [
  'plan_cuentas',
  'terceros_contables',
  'centros_costo',
  'tarifas_impuestos',
  'comprobantes_contables',
  'asientos_contables',
  'periodos_contables',
  'activos_fijos',
  'depreciaciones_activos',
  'presupuestos_contables',
  'auditoria_contable',
];

function esFaltaMigracion(error) {
  const codigo = error?.code || '';
  const mensaje = String(error?.message || '');
  return (
    ['42P01', 'PGRST205', '42703'].includes(codigo) ||
    /does not exist|no existe|could not find the table|schema cache|relation .* not found/i.test(
      mensaje,
    )
  );
}

export default function ContabilidadGeneral({ permisos, seccionInicial = 'comprobantes', ocultarMenu = false }) {
  const [seccion, setSeccion] = useState(seccionInicial);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);

  const [cuentas, setCuentas] = useState([]);
  const [terceros, setTerceros] = useState([]);
  const [centros, setCentros] = useState([]);
  const [tarifas, setTarifas] = useState([]);
  const [comprobantes, setComprobantes] = useState([]);
  const [periodos, setPeriodos] = useState([]);
  const [activos, setActivos] = useState([]);
  const [depreciaciones, setDepreciaciones] = useState([]);
  const [presupuestos, setPresupuestos] = useState([]);
  const [auditoria, setAuditoria] = useState([]);

  const { alerta, mostrar, cerrar } = useToast();
  const confirmar = useConfirm();

  const puedeEscribir = useMemo(
    () =>
      Boolean(
        permisos?.esContador ||
          (permisos?.esAdmin && !permisos?.esRepresentanteLegal),
      ),
    [permisos],
  );

  const recargar = useCallback(() => setRecarga((valor) => valor + 1), []);

  useEffect(() => {
    let activo = true;

    (async () => {
      setCargando(true);
      try {
        const respuestas = await Promise.all([
          supabase.from('plan_cuentas').select('*').order('codigo', { ascending: true }),
          supabase
            .from('terceros_contables')
            .select('*')
            .order('nombre', { ascending: true })
            .limit(5000),
          supabase.from('centros_costo').select('*').order('codigo', { ascending: true }),
          supabase.from('tarifas_impuestos').select('*').order('nombre', { ascending: true }),
          supabase
            .from('comprobantes_contables')
            .select('*, asientos_contables(*)')
            .order('fecha', { ascending: false })
            .limit(1000),
          supabase
            .from('periodos_contables')
            .select('*')
            .order('anio', { ascending: false })
            .order('mes', { ascending: false }),
          supabase
            .from('activos_fijos')
            .select('*')
            .order('fecha_compra', { ascending: false }),
          supabase
            .from('depreciaciones_activos')
            .select('*')
            .order('periodo', { ascending: false })
            .limit(500),
          supabase
            .from('presupuestos_contables')
            .select('*')
            .order('anio', { ascending: false }),
          supabase
            .from('auditoria_contable')
            .select('*')
            .order('creado_en', { ascending: false })
            .limit(200),
        ]);

        const conError = respuestas.find((respuesta) => respuesta.error);
        if (conError) throw conError.error;
        if (!activo) return;

        const [
          rCuentas,
          rTerceros,
          rCentros,
          rTarifas,
          rComprobantes,
          rPeriodos,
          rActivos,
          rDepreciaciones,
          rPresupuestos,
          rAuditoria,
        ] = respuestas;

        setCuentas(rCuentas.data || []);
        setTerceros(rTerceros.data || []);
        setCentros(rCentros.data || []);
        setTarifas(rTarifas.data || []);
        setComprobantes(rComprobantes.data || []);
        setPeriodos(rPeriodos.data || []);
        setActivos(rActivos.data || []);
        setDepreciaciones(rDepreciaciones.data || []);
        setPresupuestos(rPresupuestos.data || []);
        setAuditoria(rAuditoria.data || []);
        setError('');
      } catch (errorCarga) {
        if (!activo) return;
        if (esFaltaMigracion(errorCarga)) {
          setError(
            `Falta aplicar la migración 029_contabilidad_general.sql en Supabase. ` +
              `Abre el SQL Editor, ejecuta el archivo y vuelve a cargar esta página. Detalle: ${
                errorCarga.message || 'tabla no encontrada'
              }`,
          );
        } else {
          setError(errorCarga.message || 'No se pudo cargar la contabilidad general.');
        }
      } finally {
        if (activo) setCargando(false);
      }
    })();

    return () => {
      activo = false;
    };
  }, [recarga]);

  const guardarRegistro = async (tabla, datos, idCampo = 'id', idValor = null) => {
    if (!puedeEscribir) {
      throw new Error('Tu rol solo puede consultar la contabilidad.');
    }
    const consulta = idValor
      ? supabase.from(tabla).update(datos).eq(idCampo, idValor)
      : supabase.from(tabla).insert(datos);
    const { error: errorGuardar } = await consulta;
    if (errorGuardar) throw errorGuardar;
    recargar();
  };

  const eliminarRegistro = async (tabla, idCampo, idValor, descripcion) => {
    if (!puedeEscribir) {
      mostrar(
        'Solo lectura',
        'Tu rol puede consultar la contabilidad, pero no modificarla.',
        'advertencia',
      );
      return;
    }
    const confirmado = await confirmar({
      titulo: 'Eliminar registro contable',
      mensaje: `¿Eliminar ${descripcion}? Esta acción no se puede deshacer.`,
      confirmarTexto: 'Eliminar',
    });
    if (!confirmado) return;

    try {
      const { error: errorEliminar } = await supabase
        .from(tabla)
        .delete()
        .eq(idCampo, idValor);
      if (errorEliminar) throw errorEliminar;
      mostrar('Registro eliminado', `${descripcion} fue eliminado.`, 'exito');
      recargar();
    } catch (errorEliminar) {
      mostrar(
        'No se pudo eliminar',
        errorEliminar.message ||
          'Puede tener movimientos asociados o el período estar cerrado.',
        'error',
      );
    }
  };

  const guardarComprobante = async (form, contabilizar) => {
    if (!puedeEscribir) {
      throw new Error('Tu rol solo puede consultar la contabilidad.');
    }

    const lineas = form.lineas
      .filter(
        (linea) =>
          linea.cuenta_codigo &&
          (numero(linea.debito) > 0 || numero(linea.credito) > 0),
      )
      .map((linea) => ({
        cuenta_codigo: linea.cuenta_codigo,
        tercero_id: linea.tercero_id || form.tercero_id || null,
        centro_costo_id: linea.centro_costo_id || form.centro_costo_id || null,
        detalle: linea.detalle?.trim() || null,
        debito: numero(linea.debito),
        credito: numero(linea.credito),
        base_gravable: numero(linea.base_gravable),
        tarifa_impuesto: numero(linea.tarifa_impuesto),
      }));

    if (!lineas.length) {
      throw new Error('Agrega al menos un asiento con cuenta y valor.');
    }
    if (lineas.some((linea) => linea.debito > 0 && linea.credito > 0)) {
      throw new Error('Cada asiento debe ir al débito o al crédito, no a ambos.');
    }

    const debito = lineas.reduce((total, linea) => total + linea.debito, 0);
    const credito = lineas.reduce((total, linea) => total + linea.credito, 0);
    if (contabilizar && Math.abs(debito - credito) > 0.005) {
      throw new Error('El comprobante debe estar balanceado para contabilizarse.');
    }

    const cabecera = {
      tipo: form.tipo,
      fecha: form.fecha,
      descripcion: form.descripcion.trim(),
      tercero_id: form.tercero_id || null,
      centro_costo_id: form.centro_costo_id || null,
    };

    let comprobanteId = form.id;

    if (comprobanteId) {
      const { error: errorCabecera } = await supabase
        .from('comprobantes_contables')
        .update(cabecera)
        .eq('id', comprobanteId);
      if (errorCabecera) throw errorCabecera;

      const { error: errorBorrar } = await supabase
        .from('asientos_contables')
        .delete()
        .eq('comprobante_id', comprobanteId);
      if (errorBorrar) throw errorBorrar;
    } else {
      const { data, error: errorCabecera } = await supabase
        .from('comprobantes_contables')
        .insert(cabecera)
        .select('id')
        .single();
      if (errorCabecera) throw errorCabecera;
      comprobanteId = data.id;
    }

    const { error: errorAsientos } = await supabase
      .from('asientos_contables')
      .insert(lineas.map((linea) => ({ ...linea, comprobante_id: comprobanteId })));
    if (errorAsientos) throw errorAsientos;

    if (contabilizar) {
      const { error: errorContabilizar } = await supabase.rpc('contabilizar_comprobante', {
        p_id: comprobanteId,
      });
      if (errorContabilizar) throw errorContabilizar;
    }

    recargar();
  };

  const contabilizarComprobante = async (fila) => {
    if (!puedeEscribir) return;
    const confirmado = await confirmar({
      titulo: `Contabilizar comprobante ${fila.numero || ''}`,
      mensaje:
        'Al contabilizarlo, el comprobante afecta los libros y estados financieros y ya no se puede editar.',
      confirmarTexto: 'Contabilizar',
    });
    if (!confirmado) return;

    try {
      const { error: errorContabilizar } = await supabase.rpc('contabilizar_comprobante', {
        p_id: fila.id,
      });
      if (errorContabilizar) throw errorContabilizar;
      mostrar('Comprobante contabilizado', 'Ya afecta los libros contables.', 'exito');
      recargar();
    } catch (errorContabilizar) {
      mostrar(
        'No se pudo contabilizar',
        errorContabilizar.message || 'Revisa que los débitos y créditos estén balanceados.',
        'error',
      );
    }
  };

  const anularComprobante = async (fila) => {
    if (!puedeEscribir) return;
    const motivo = window.prompt(
      `Motivo de anulación del comprobante ${fila.numero || ''}:`,
      '',
    );
    if (motivo === null) return;
    if (!motivo.trim()) {
      mostrar('Falta el motivo', 'Escribe por qué se anula el comprobante.', 'advertencia');
      return;
    }

    try {
      const { error: errorAnular } = await supabase.rpc('anular_comprobante', {
        p_id: fila.id,
        p_motivo: motivo.trim(),
      });
      if (errorAnular) throw errorAnular;
      mostrar(
        'Comprobante anulado',
        'El comprobante queda en el historial sin afectar los saldos.',
        'exito',
      );
      recargar();
    } catch (errorAnular) {
      mostrar(
        'No se pudo anular',
        errorAnular.message || 'Puede pertenecer a un período cerrado.',
        'error',
      );
    }
  };

  const comun = { mostrar };

  return (
    <div className="space-y-5">
      <Toast alerta={alerta} onClose={cerrar} />

      <header className="flex flex-wrap items-start justify-between gap-4 rounded-3xl border border-slate-800 bg-slate-900 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-blue-500/20 bg-blue-500/10 text-blue-300">
            <BookOpen size={22} />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">Contabilidad general</h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-400">
              Contabilidad por partida doble: plan de cuentas, terceros, comprobantes,
              libros, estados financieros, activos fijos, presupuesto y cierre de períodos.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!puedeEscribir && (
            <span className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[10px] font-bold text-amber-200">
              Solo lectura
            </span>
          )}
          <button
            type="button"
            onClick={recargar}
            disabled={cargando}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-bold text-slate-300 disabled:opacity-50"
          >
            <RefreshCw size={14} className={cargando ? 'animate-spin' : ''} />
            {cargando ? 'Cargando...' : 'Actualizar'}
          </button>
        </div>
      </header>

      {error ? (
        <section className="rounded-3xl border border-amber-500/30 bg-amber-500/5 p-5">
          <div className="flex items-start gap-3">
            <ShieldAlert size={20} className="mt-0.5 shrink-0 text-amber-300" />
            <div>
              <h2 className="text-sm font-bold text-amber-100">
                La contabilidad general todavía no está disponible
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-amber-100/80">{error}</p>
              <p className="mt-3 text-[11px] text-amber-200/60">
                Tablas esperadas: {TABLAS.join(', ')}.
              </p>
              <button
                type="button"
                onClick={recargar}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950"
              >
                <RefreshCw size={14} /> Reintentar después de aplicar la migración
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          {!ocultarMenu && (
            <nav className="flex gap-2 overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900 p-2">
              {SECCIONES.map(({ id, etiqueta, Icono }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSeccion(id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-bold transition-colors ${
                    seccion === id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icono size={14} />
                  {etiqueta}
                </button>
              ))}
            </nav>
          )}

          {seccion === 'comprobantes' && (
            <SeccionComprobantes
              comprobantes={comprobantes}
              cuentas={cuentas}
              terceros={terceros}
              centros={centros}
              guardar={guardarComprobante}
              contabilizarComprobante={contabilizarComprobante}
              anularComprobante={anularComprobante}
              eliminarRegistro={eliminarRegistro}
              soloLectura={!puedeEscribir}
              {...comun}
            />
          )}

          {seccion === 'plan' && (
            <SeccionPlan
              cuentas={cuentas}
              guardar={(datos, codigo) =>
                guardarRegistro('plan_cuentas', datos, 'codigo', codigo)
              }
              eliminarRegistro={eliminarRegistro}
              soloLectura={!puedeEscribir}
              {...comun}
            />
          )}

          {seccion === 'terceros' && (
            <SeccionTerceros
              terceros={terceros}
              guardar={(datos, id) => guardarRegistro('terceros_contables', datos, 'id', id)}
              eliminarRegistro={eliminarRegistro}
              soloLectura={!puedeEscribir}
              {...comun}
            />
          )}

          {seccion === 'libros' && (
            <SeccionLibros cuentas={cuentas} terceros={terceros} {...comun} />
          )}

          {seccion === 'estados' && <SeccionEstados {...comun} />}

          {seccion === 'activos' && (
            <SeccionActivos
              activos={activos}
              depreciaciones={depreciaciones}
              cuentas={cuentas}
              centros={centros}
              terceros={terceros}
              guardar={(datos, id) => guardarRegistro('activos_fijos', datos, 'id', id)}
              eliminarRegistro={eliminarRegistro}
              onReload={recargar}
              soloLectura={!puedeEscribir}
              {...comun}
            />
          )}

          {seccion === 'presupuesto' && (
            <SeccionPresupuesto
              presupuestos={presupuestos}
              cuentas={cuentas}
              centros={centros}
              guardar={(datos, id) =>
                guardarRegistro('presupuestos_contables', datos, 'id', id)
              }
              eliminarRegistro={eliminarRegistro}
              soloLectura={!puedeEscribir}
              {...comun}
            />
          )}

          {seccion === 'catalogos' && (
            <SeccionCatalogos
              centros={centros}
              tarifas={tarifas}
              cuentas={cuentas}
              guardarCentro={(datos, codigo) =>
                guardarRegistro('centros_costo', datos, 'codigo', codigo)
              }
              guardarTarifa={(datos, id) =>
                guardarRegistro('tarifas_impuestos', datos, 'id', id)
              }
              eliminarRegistro={eliminarRegistro}
              soloLectura={!puedeEscribir}
              {...comun}
            />
          )}

          {seccion === 'cierre' && (
            <SeccionCierre
              periodos={periodos}
              auditoria={auditoria}
              permisos={permisos}
              onReload={recargar}
              soloLectura={!puedeEscribir}
              {...comun}
            />
          )}
        </>
      )}
    </div>
  );
}
