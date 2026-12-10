import { Fragment, useMemo, useState } from 'react';
import { CheckCircle2, Eye, Pencil, Plus, Trash2, XCircle } from 'lucide-react';

import { Campo, EstadoVacio } from './UI';
import {
  INPUT,
  TIPOS_COMPROBANTE,
  comprobanteVacio,
  etiquetaComprobante,
  hoyISO,
  inicioMesISO,
  lineaVacia,
  numero,
} from './comun';

function colorEstado(estado) {
  if (estado === 'Contabilizado') return 'bg-emerald-500/15 text-emerald-300';
  if (estado === 'Anulado') return 'bg-red-500/15 text-red-300';
  return 'bg-amber-500/15 text-amber-300';
}

export default function SeccionComprobantes({
  comprobantes,
  cuentas,
  terceros,
  centros,
  guardar,
  contabilizarComprobante,
  anularComprobante,
  eliminarRegistro,
  mostrar,
  soloLectura = false,
}) {
  const [form, setForm] = useState(comprobanteVacio);
  const [guardando, setGuardando] = useState(false);
  const [detalle, setDetalle] = useState(null);
  const [filtro, setFiltro] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('Todos');
  const [desde, setDesde] = useState(inicioMesISO);
  const [hasta, setHasta] = useState(hoyISO);

  const cuentasAuxiliares = useMemo(
    () => cuentas.filter((cuenta) => cuenta.es_auxiliar && cuenta.activo),
    [cuentas],
  );

  const totales = useMemo(() => {
    const debito = form.lineas.reduce((total, linea) => total + numero(linea.debito), 0);
    const credito = form.lineas.reduce((total, linea) => total + numero(linea.credito), 0);
    return {
      debito,
      credito,
      diferencia: debito - credito,
      lineas: form.lineas.filter(
        (linea) => linea.cuenta_codigo && (numero(linea.debito) > 0 || numero(linea.credito) > 0),
      ).length,
    };
  }, [form.lineas]);

  const filtrados = useMemo(() => {
    const texto = filtro.trim().toLowerCase();
    return comprobantes.filter((fila) => {
      const fecha = String(fila.fecha).slice(0, 10);
      const coincideEstado = estadoFiltro === 'Todos' || fila.estado === estadoFiltro;
      const coincideFecha = fecha >= desde && fecha <= hasta;
      const coincideTexto =
        !texto ||
        String(fila.numero || '').includes(texto) ||
        String(fila.descripcion || '').toLowerCase().includes(texto) ||
        String(fila.tercero_id || '').includes(texto);
      return coincideEstado && coincideFecha && coincideTexto;
    });
  }, [comprobantes, desde, estadoFiltro, filtro, hasta]);

  const actualizarLinea = (indice, campo, valor) => {
    setForm((actual) => ({
      ...actual,
      lineas: actual.lineas.map((linea, posicion) =>
        posicion === indice ? { ...linea, [campo]: valor } : linea,
      ),
    }));
  };

  const agregarLinea = () => {
    setForm((actual) => ({ ...actual, lineas: [...actual.lineas, lineaVacia()] }));
  };

  const quitarLinea = (indice) => {
    setForm((actual) => ({
      ...actual,
      lineas:
        actual.lineas.length > 1
          ? actual.lineas.filter((_, posicion) => posicion !== indice)
          : [lineaVacia()],
    }));
  };

  const limpiar = () => {
    setForm(comprobanteVacio());
    setDetalle(null);
  };

  const enviar = async (evento, contabilizar) => {
    if (evento) evento.preventDefault();
    setGuardando(true);
    try {
      if (!form.descripcion.trim()) throw new Error('Escribe la descripción del comprobante.');
      if (!form.fecha) throw new Error('Selecciona la fecha.');
      if (totales.lineas === 0) throw new Error('Agrega al menos un asiento con cuenta y valor.');
      if (contabilizar && Math.abs(totales.diferencia) > 0.005) {
        throw new Error('Para contabilizar, los débitos y créditos deben ser iguales.');
      }
      await guardar(form, contabilizar);
      mostrar(
        contabilizar ? 'Comprobante contabilizado' : 'Borrador guardado',
        contabilizar
          ? 'El comprobante ya afecta los libros y estados financieros.'
          : 'Puedes editarlo antes de contabilizarlo.',
        'exito',
      );
      limpiar();
    } catch (error) {
      mostrar('No se pudo guardar el comprobante', error.message || 'Revisa los datos.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const editar = (fila) => {
    setForm({
      id: fila.id,
      numero: fila.numero,
      tipo: fila.tipo,
      fecha: String(fila.fecha).slice(0, 10),
      descripcion: fila.descripcion || '',
      tercero_id: fila.tercero_id || '',
      centro_costo_id: fila.centro_costo_id || '',
      estado: fila.estado,
      lineas: (fila.asientos_contables || []).length
        ? fila.asientos_contables.map((asiento) => ({
            cuenta_codigo: asiento.cuenta_codigo,
            tercero_id: asiento.tercero_id || '',
            centro_costo_id: asiento.centro_costo_id || '',
            detalle: asiento.detalle || '',
            debito: String(asiento.debito || ''),
            credito: String(asiento.credito || ''),
            base_gravable: String(asiento.base_gravable || ''),
            tarifa_impuesto: String(asiento.tarifa_impuesto || ''),
          }))
        : [lineaVacia(), lineaVacia()],
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const balanceado = Math.abs(totales.diferencia) <= 0.005 && totales.lineas > 0;

  return (
    <section className="space-y-5">
      {!soloLectura && (
      <form
        onSubmit={(evento) => enviar(evento, false)}
        className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">
              {form.id ? `Editar comprobante ${form.numero || ''}` : 'Nuevo comprobante contable'}
            </h2>
            <p className="text-[10px] text-slate-500">
              Partida doble: cada débito debe tener un crédito por el mismo valor. El número se
              asigna automáticamente al guardar.
            </p>
          </div>
          {form.id && (
            <button
              type="button"
              onClick={limpiar}
              className="rounded-xl bg-slate-800 px-3 py-2 text-xs text-slate-300"
            >
              Cancelar edición
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo etiqueta="Tipo">
            <select
              value={form.tipo}
              onChange={(evento) => setForm({ ...form, tipo: evento.target.value })}
              className={INPUT}
            >
              {TIPOS_COMPROBANTE.map(({ valor, etiqueta }) => (
                <option key={valor} value={valor}>
                  {etiqueta}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Fecha">
            <input
              required
              type="date"
              value={form.fecha}
              onChange={(evento) => setForm({ ...form, fecha: evento.target.value })}
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Descripción">
            <input
              required
              value={form.descripcion}
              onChange={(evento) => setForm({ ...form, descripcion: evento.target.value })}
              placeholder="Ej. Venta de ventana, pago de nómina..."
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Tercero (opcional)">
            <select
              value={form.tercero_id}
              onChange={(evento) => setForm({ ...form, tercero_id: evento.target.value })}
              className={INPUT}
            >
              <option value="">Sin tercero</option>
              {terceros
                .filter((tercero) => tercero.activo)
                .map((tercero) => (
                  <option key={tercero.id} value={tercero.id}>
                    {tercero.nombre}
                  </option>
                ))}
            </select>
          </Campo>
          <Campo etiqueta="Centro de costo (opcional)">
            <select
              value={form.centro_costo_id}
              onChange={(evento) =>
                setForm({ ...form, centro_costo_id: evento.target.value })
              }
              className={INPUT}
            >
              <option value="">Sin centro de costo</option>
              {centros
                .filter((centro) => centro.activo)
                .map((centro) => (
                  <option key={centro.id} value={centro.id}>
                    {centro.codigo} · {centro.nombre}
                  </option>
                ))}
            </select>
          </Campo>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-800">
          <table className="w-full min-w-[1120px] text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400">
              <tr>
                <th className="p-2">Cuenta</th>
                <th className="p-2">Tercero</th>
                <th className="p-2">Centro costo</th>
                <th className="p-2">Detalle</th>
                <th className="p-2">Débito</th>
                <th className="p-2">Crédito</th>
                <th className="p-2">Base</th>
                <th className="p-2">Tarifa %</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {form.lineas.map((linea, indice) => (
                <tr key={indice} className="border-t border-slate-800/70">
                  <td className="p-2">
                    <select
                      value={linea.cuenta_codigo}
                      onChange={(evento) =>
                        actualizarLinea(indice, 'cuenta_codigo', evento.target.value)
                      }
                      className={`${INPUT} min-w-[190px]`}
                    >
                      <option value="">Selecciona cuenta</option>
                      {cuentasAuxiliares.map((cuenta) => (
                        <option key={cuenta.codigo} value={cuenta.codigo}>
                          {cuenta.codigo} · {cuenta.nombre}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="p-2">
                    <select
                      value={linea.tercero_id}
                      onChange={(evento) =>
                        actualizarLinea(indice, 'tercero_id', evento.target.value)
                      }
                      className={`${INPUT} min-w-[150px]`}
                    >
                      <option value="">Heredar</option>
                      {terceros
                        .filter((tercero) => tercero.activo)
                        .map((tercero) => (
                          <option key={tercero.id} value={tercero.id}>
                            {tercero.nombre}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td className="p-2">
                    <select
                      value={linea.centro_costo_id}
                      onChange={(evento) =>
                        actualizarLinea(indice, 'centro_costo_id', evento.target.value)
                      }
                      className={`${INPUT} min-w-[130px]`}
                    >
                      <option value="">Heredar</option>
                      {centros
                        .filter((centro) => centro.activo)
                        .map((centro) => (
                          <option key={centro.id} value={centro.id}>
                            {centro.nombre}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td className="p-2">
                    <input
                      value={linea.detalle}
                      onChange={(evento) =>
                        actualizarLinea(indice, 'detalle', evento.target.value)
                      }
                      className={`${INPUT} min-w-[140px]`}
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={linea.debito}
                      onChange={(evento) =>
                        actualizarLinea(indice, 'debito', evento.target.value)
                      }
                      className={`${INPUT} min-w-[100px]`}
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={linea.credito}
                      onChange={(evento) =>
                        actualizarLinea(indice, 'credito', evento.target.value)
                      }
                      className={`${INPUT} min-w-[100px]`}
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={linea.base_gravable}
                      onChange={(evento) =>
                        actualizarLinea(indice, 'base_gravable', evento.target.value)
                      }
                      className={`${INPUT} min-w-[90px]`}
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={linea.tarifa_impuesto}
                      onChange={(evento) =>
                        actualizarLinea(indice, 'tarifa_impuesto', evento.target.value)
                      }
                      className={`${INPUT} min-w-[80px]`}
                    />
                  </td>
                  <td className="p-2">
                    <button
                      type="button"
                      onClick={() => quitarLinea(indice)}
                      className="text-red-300"
                      title="Quitar línea"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={agregarLinea}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 hover:text-white"
          >
            <Plus size={14} /> Agregar asiento
          </button>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-slate-400">
              Débitos <strong className="text-white">{formatNumero(totales.debito)}</strong>
            </span>
            <span className="text-slate-400">
              Créditos <strong className="text-white">{formatNumero(totales.credito)}</strong>
            </span>
            <span
              className={`rounded-lg px-2 py-1 font-bold ${
                balanceado
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {balanceado
                ? 'Balanceado'
                : `Diferencia ${formatNumero(totales.diferencia)}`}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={guardando}
            className="rounded-xl bg-slate-700 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
          >
            {guardando ? 'Guardando...' : form.id ? 'Guardar borrador' : 'Crear borrador'}
          </button>
          <button
            type="button"
            disabled={guardando || !balanceado}
            onClick={() => enviar(null, true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <CheckCircle2 size={14} /> Guardar y contabilizar
          </button>
        </div>
      </form>
      )}

      <div className="rounded-3xl border border-slate-800 bg-slate-900">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-800 p-4">
          <input
            value={filtro}
            onChange={(evento) => setFiltro(evento.target.value)}
            placeholder="Buscar número o descripción..."
            className={`${INPUT} sm:max-w-xs`}
          />
          <select
            value={estadoFiltro}
            onChange={(evento) => setEstadoFiltro(evento.target.value)}
            className={`${INPUT} sm:max-w-[170px]`}
          >
            <option>Todos</option>
            <option>Borrador</option>
            <option>Contabilizado</option>
            <option>Anulado</option>
          </select>
          <input
            type="date"
            value={desde}
            onChange={(evento) => setDesde(evento.target.value)}
            className={`${INPUT} sm:max-w-[155px]`}
          />
          <input
            type="date"
            value={hasta}
            onChange={(evento) => setHasta(evento.target.value)}
            className={`${INPUT} sm:max-w-[155px]`}
          />
          <span className="text-[10px] text-slate-500">{filtrados.length} comprobantes</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left text-xs">
            <thead className="text-slate-400">
              <tr className="border-b border-slate-800">
                <th className="p-3">Fecha</th>
                <th className="p-3">Tipo / número</th>
                <th className="p-3">Descripción / tercero</th>
                <th className="p-3">Débito</th>
                <th className="p-3">Crédito</th>
                <th className="p-3">Estado</th>
                <th className="p-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((fila) => {
                const tercero = terceros.find((item) => item.id === fila.tercero_id);
                const asientos = fila.asientos_contables || [];
                return (
                  <Fragment key={fila.id}>
                    <tr className="border-b border-slate-800/70 text-slate-300">
                      <td className="p-3">{String(fila.fecha).slice(0, 10)}</td>
                      <td className="p-3">
                        {etiquetaComprobante(fila.tipo)}
                        <span className="block font-mono text-[10px] text-slate-500">
                          N.° {fila.numero || '—'}
                        </span>
                      </td>
                      <td className="p-3">
                        {fila.descripcion}
                        <span className="block text-[10px] text-slate-500">
                          {tercero?.nombre || 'Sin tercero'}
                        </span>
                      </td>
                      <td className="p-3">{formatNumero(fila.total_debito)}</td>
                      <td className="p-3">{formatNumero(fila.total_credito)}</td>
                      <td className="p-3">
                        <span
                          className={`rounded-lg px-2 py-1 text-[10px] font-bold ${colorEstado(
                            fila.estado,
                          )}`}
                        >
                          {fila.estado}
                        </span>
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setDetalle((actual) => (actual === fila.id ? null : fila.id))
                            }
                            className="inline-flex items-center gap-1 text-slate-300"
                          >
                            <Eye size={13} /> Ver
                          </button>
                          {!soloLectura && fila.estado === 'Borrador' && (
                            <>
                              <button
                                type="button"
                                onClick={() => editar(fila)}
                                className="inline-flex items-center gap-1 text-blue-300"
                              >
                                <Pencil size={13} /> Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => contabilizarComprobante(fila)}
                                className="inline-flex items-center gap-1 text-emerald-300"
                              >
                                <CheckCircle2 size={13} /> Contabilizar
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  eliminarRegistro(
                                    'comprobantes_contables',
                                    'id',
                                    fila.id,
                                    `el comprobante ${fila.numero || ''}`,
                                  )
                                }
                                className="inline-flex items-center gap-1 text-red-300"
                              >
                                <Trash2 size={13} /> Eliminar
                              </button>
                            </>
                          )}
                          {!soloLectura && fila.estado === 'Contabilizado' && (
                            <button
                              type="button"
                              onClick={() => anularComprobante(fila)}
                              className="inline-flex items-center gap-1 text-red-300"
                            >
                              <XCircle size={13} /> Anular
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {detalle === fila.id && (
                      <tr className="bg-slate-950/40">
                        <td colSpan={7} className="p-4">
                          <p className="mb-2 text-[11px] font-bold text-slate-300">
                            Asientos del comprobante
                          </p>
                          <table className="w-full min-w-[700px] text-left text-[11px]">
                            <thead className="text-slate-500">
                              <tr>
                                <th className="p-2">Cuenta</th>
                                <th className="p-2">Detalle</th>
                                <th className="p-2">Tercero</th>
                                <th className="p-2">Centro costo</th>
                                <th className="p-2">Débito</th>
                                <th className="p-2">Crédito</th>
                              </tr>
                            </thead>
                            <tbody>
                              {asientos.map((asiento) => {
                                const cuenta = cuentas.find(
                                  (item) => item.codigo === asiento.cuenta_codigo,
                                );
                                const terceroAsiento = terceros.find(
                                  (item) => item.id === asiento.tercero_id,
                                );
                                const centro = centros.find(
                                  (item) => item.id === asiento.centro_costo_id,
                                );
                                return (
                                  <tr key={asiento.id} className="border-t border-slate-800/70">
                                    <td className="p-2 font-mono text-blue-200">
                                      {asiento.cuenta_codigo} · {cuenta?.nombre || ''}
                                    </td>
                                    <td className="p-2">{asiento.detalle || '—'}</td>
                                    <td className="p-2">{terceroAsiento?.nombre || '—'}</td>
                                    <td className="p-2">{centro?.nombre || '—'}</td>
                                    <td className="p-2">{formatNumero(asiento.debito)}</td>
                                    <td className="p-2">{formatNumero(asiento.credito)}</td>
                                  </tr>
                                );
                              })}
                              {!asientos.length && (
                                <EstadoVacio colSpan={6}>Sin asientos.</EstadoVacio>
                              )}
                            </tbody>
                          </table>
                          {fila.motivo_anulacion && (
                            <p className="mt-2 text-[11px] text-red-300">
                              Motivo de anulación: {fila.motivo_anulacion}
                            </p>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!filtrados.length && (
                <EstadoVacio colSpan={7}>No hay comprobantes con ese filtro.</EstadoVacio>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function formatNumero(valor) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number(valor || 0));
}
