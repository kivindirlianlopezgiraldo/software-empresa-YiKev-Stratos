import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';

import { Campo, EstadoVacio } from './UI';
import { INPUT, descargarCSV, hoyISO, inicioMesISO, nombreSeguroArchivo } from './comun';
import { supabase } from '../../lib/supabase';

function dinero(valor) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 2,
  }).format(Number(valor || 0));
}

const MODOS = [
  { id: 'diario', etiqueta: 'Libro diario' },
  { id: 'mayor', etiqueta: 'Libro mayor' },
  { id: 'auxiliar', etiqueta: 'Auxiliar por tercero' },
  { id: 'balance', etiqueta: 'Balance de prueba' },
];

export default function SeccionLibros({ cuentas, terceros = [], mostrar }) {
  const [modo, setModo] = useState('diario');
  const [desde, setDesde] = useState(inicioMesISO);
  const [hasta, setHasta] = useState(hoyISO);
  const [cuenta, setCuenta] = useState('');
  const [terceroId, setTerceroId] = useState('');
  const [filas, setFilas] = useState([]);
  const [consultado, setConsultado] = useState(false);
  const [cargando, setCargando] = useState(false);

  const auxiliares = useMemo(
    () => cuentas.filter((item) => item.es_auxiliar && item.activo),
    [cuentas],
  );

  const totales = useMemo(() => {
    if (modo === 'balance') {
      return {
        debito: filas.reduce((total, fila) => total + Number(fila.debito || 0), 0),
        credito: filas.reduce((total, fila) => total + Number(fila.credito || 0), 0),
      };
    }
    return {
      debito: filas.reduce((total, fila) => total + Number(fila.debito || 0), 0),
      credito: filas.reduce((total, fila) => total + Number(fila.credito || 0), 0),
    };
  }, [filas, modo]);

  const cambiarModo = (nuevo) => {
    setModo(nuevo);
    setFilas([]);
    setConsultado(false);
  };

  const consultar = async () => {
    setCargando(true);
    try {
      let respuesta;
      if (modo === 'diario') {
        respuesta = await supabase.rpc('contabilidad_libro_diario', {
          p_desde: desde,
          p_hasta: hasta,
        });
      } else if (modo === 'mayor') {
        if (!cuenta) throw new Error('Selecciona la cuenta para el libro mayor.');
        respuesta = await supabase.rpc('contabilidad_libro_mayor', {
          p_cuenta: cuenta,
          p_desde: desde,
          p_hasta: hasta,
        });
      } else if (modo === 'auxiliar') {
        if (!terceroId) throw new Error('Selecciona el tercero para el auxiliar.');
        respuesta = await supabase.rpc('contabilidad_auxiliar_tercero', {
          p_tercero: terceroId,
          p_desde: desde,
          p_hasta: hasta,
        });
      } else {
        respuesta = await supabase.rpc('contabilidad_balance_prueba', {
          p_desde: desde,
          p_hasta: hasta,
        });
      }
      if (respuesta.error) throw respuesta.error;
      setFilas(respuesta.data || []);
      setConsultado(true);
    } catch (error) {
      mostrar('No se pudo consultar el libro', error.message || 'Revisa el rango.', 'error');
    } finally {
      setCargando(false);
    }
  };

  const exportar = () => {
    if (!filas.length) return;
    if (modo === 'diario') {
      descargarCSV(`libro-diario-${desde}-${hasta}.csv`, [
        ['Fecha', 'Tipo', 'Número', 'Cuenta', 'Nombre cuenta', 'Tercero', 'Detalle', 'Débito', 'Crédito'],
        ...filas.map((fila) => [
          fila.fecha,
          fila.tipo,
          fila.numero,
          fila.cuenta_codigo,
          fila.cuenta_nombre,
          fila.tercero,
          fila.detalle,
          fila.debito,
          fila.credito,
        ]),
      ]);
    } else if (modo === 'mayor') {
      descargarCSV(`libro-mayor-${cuenta}-${desde}-${hasta}.csv`, [
        ['Fecha', 'Tipo', 'Número', 'Tercero', 'Detalle', 'Débito', 'Crédito', 'Saldo'],
        ...filas.map((fila) => [
          fila.fecha,
          fila.tipo,
          fila.numero,
          fila.tercero,
          fila.detalle,
          fila.debito,
          fila.credito,
          fila.saldo,
        ]),
      ]);
    } else if (modo === 'auxiliar') {
      const nombre = terceros.find((item) => item.id === terceroId)?.nombre || 'tercero';
      descargarCSV(`auxiliar-tercero-${nombreSeguroArchivo(nombre)}-${desde}-${hasta}.csv`, [
        ['Fecha', 'Tipo', 'Número', 'Cuenta', 'Nombre cuenta', 'Detalle', 'Débito', 'Crédito', 'Saldo'],
        ...filas.map((fila) => [
          fila.fecha,
          fila.tipo,
          fila.numero,
          fila.cuenta_codigo,
          fila.cuenta_nombre,
          fila.detalle,
          fila.debito,
          fila.credito,
          fila.saldo,
        ]),
      ]);
    } else {
      descargarCSV(`balance-prueba-${desde}-${hasta}.csv`, [
        ['Código', 'Cuenta', 'Tipo', 'Débito', 'Crédito', 'Saldo'],
        ...filas.map((fila) => [
          fila.codigo,
          fila.nombre,
          fila.tipo,
          fila.debito,
          fila.credito,
          fila.saldo,
        ]),
      ]);
    }
  };

  return (
    <section className="space-y-5">
      <div className="rounded-3xl border border-slate-800 bg-slate-900 p-5">
        <div className="flex flex-wrap items-center gap-2">
          {MODOS.map(({ id, etiqueta }) => (
            <button
              key={id}
              type="button"
              onClick={() => cambiarModo(id)}
              className={`rounded-xl px-3 py-2 text-xs font-bold ${
                modo === id
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
              }`}
            >
              {etiqueta}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Campo etiqueta="Desde">
            <input
              type="date"
              value={desde}
              onChange={(evento) => setDesde(evento.target.value)}
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Hasta">
            <input
              type="date"
              value={hasta}
              onChange={(evento) => setHasta(evento.target.value)}
              className={INPUT}
            />
          </Campo>
          {modo === 'mayor' && (
            <Campo etiqueta="Cuenta">
              <select
                value={cuenta}
                onChange={(evento) => setCuenta(evento.target.value)}
                className={INPUT}
              >
                <option value="">Selecciona una cuenta</option>
                {auxiliares.map((item) => (
                  <option key={item.codigo} value={item.codigo}>
                    {item.codigo} · {item.nombre}
                  </option>
                ))}
              </select>
            </Campo>
          )}
          {modo === 'auxiliar' && (
            <Campo etiqueta="Tercero">
              <select
                value={terceroId}
                onChange={(evento) => setTerceroId(evento.target.value)}
                className={INPUT}
              >
                <option value="">Selecciona un tercero</option>
                {terceros
                  .filter((item) => item.activo !== false)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nombre}
                      {item.numero_documento ? ` · ${item.numero_documento}` : ''}
                    </option>
                  ))}
              </select>
            </Campo>
          )}
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={consultar}
              disabled={cargando}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Search size={14} /> {cargando ? 'Consultando...' : 'Consultar'}
            </button>
            <button
              type="button"
              onClick={exportar}
              disabled={!filas.length}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-bold text-slate-300 disabled:opacity-40"
            >
              <Download size={14} /> CSV
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
        {modo === 'diario' && (
          <table className="w-full min-w-[1000px] text-left text-xs">
            <thead className="text-slate-400">
              <tr className="border-b border-slate-800">
                <th className="p-3">Fecha</th>
                <th className="p-3">Comprobante</th>
                <th className="p-3">Cuenta</th>
                <th className="p-3">Tercero</th>
                <th className="p-3">Detalle</th>
                <th className="p-3">Débito</th>
                <th className="p-3">Crédito</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((fila) => (
                <tr key={`${fila.comprobante_id}-${fila.cuenta_codigo}-${fila.debito}-${fila.credito}`} className="border-b border-slate-800/70 text-slate-300">
                  <td className="p-3">{fila.fecha}</td>
                  <td className="p-3">
                    {fila.tipo}
                    <span className="block font-mono text-[10px] text-slate-500">
                      N.° {fila.numero}
                    </span>
                  </td>
                  <td className="p-3 font-mono text-blue-200">
                    {fila.cuenta_codigo}
                    <span className="block font-sans text-[10px] text-slate-400">
                      {fila.cuenta_nombre}
                    </span>
                  </td>
                  <td className="p-3">{fila.tercero || '—'}</td>
                  <td className="p-3">{fila.detalle}</td>
                  <td className="p-3">{dinero(fila.debito)}</td>
                  <td className="p-3">{dinero(fila.credito)}</td>
                </tr>
              ))}
              {!filas.length && (
                <EstadoVacio colSpan={7}>
                  {consultado ? 'No hay movimientos en el rango.' : 'Consulta el libro para ver los movimientos.'}
                </EstadoVacio>
              )}
            </tbody>
            {filas.length > 0 && (
              <tfoot className="bg-slate-950/60 font-bold text-white">
                <tr>
                  <td className="p-3" colSpan={5}>
                    Totales
                  </td>
                  <td className="p-3">{dinero(totales.debito)}</td>
                  <td className="p-3">{dinero(totales.credito)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        )}

        {modo === 'mayor' && (
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="text-slate-400">
              <tr className="border-b border-slate-800">
                <th className="p-3">Fecha</th>
                <th className="p-3">Comprobante</th>
                <th className="p-3">Tercero</th>
                <th className="p-3">Detalle</th>
                <th className="p-3">Débito</th>
                <th className="p-3">Crédito</th>
                <th className="p-3">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((fila) => (
                <tr
                  key={`${fila.fecha}-${fila.numero}-${fila.debito}-${fila.credito}`}
                  className={`border-b border-slate-800/70 ${
                    fila.tipo === 'Saldo' ? 'bg-slate-950/50 font-bold text-white' : 'text-slate-300'
                  }`}
                >
                  <td className="p-3">{fila.fecha}</td>
                  <td className="p-3">
                    {fila.tipo}
                    {fila.numero ? ` N.° ${fila.numero}` : ''}
                  </td>
                  <td className="p-3">{fila.tercero || '—'}</td>
                  <td className="p-3">{fila.detalle}</td>
                  <td className="p-3">{dinero(fila.debito)}</td>
                  <td className="p-3">{dinero(fila.credito)}</td>
                  <td className="p-3 font-bold text-white">{dinero(fila.saldo)}</td>
                </tr>
              ))}
              {!filas.length && (
                <EstadoVacio colSpan={7}>
                  {consultado ? 'La cuenta no tiene movimientos.' : 'Selecciona una cuenta y consulta.'}
                </EstadoVacio>
              )}
            </tbody>
          </table>
        )}

        {modo === 'auxiliar' && (
          <table className="w-full min-w-[1000px] text-left text-xs">
            <thead className="text-slate-400">
              <tr className="border-b border-slate-800">
                <th className="p-3">Fecha</th>
                <th className="p-3">Comprobante</th>
                <th className="p-3">Cuenta</th>
                <th className="p-3">Detalle</th>
                <th className="p-3">Débito</th>
                <th className="p-3">Crédito</th>
                <th className="p-3">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((fila) => (
                <tr
                  key={`${fila.fecha}-${fila.numero}-${fila.cuenta_codigo}-${fila.debito}-${fila.credito}`}
                  className={`border-b border-slate-800/70 ${
                    fila.tipo === 'Saldo' ? 'bg-slate-950/50 font-bold text-white' : 'text-slate-300'
                  }`}
                >
                  <td className="p-3">{fila.fecha}</td>
                  <td className="p-3">
                    {fila.tipo}
                    {fila.numero ? ` N.° ${fila.numero}` : ''}
                  </td>
                  <td className="p-3 font-mono text-blue-200">
                    {fila.cuenta_codigo || '—'}
                    {fila.cuenta_nombre && (
                      <span className="block font-sans text-[10px] text-slate-400">
                        {fila.cuenta_nombre}
                      </span>
                    )}
                  </td>
                  <td className="p-3">{fila.detalle}</td>
                  <td className="p-3">{dinero(fila.debito)}</td>
                  <td className="p-3">{dinero(fila.credito)}</td>
                  <td className="p-3 font-bold text-white">{dinero(fila.saldo)}</td>
                </tr>
              ))}
              {!filas.length && (
                <EstadoVacio colSpan={7}>
                  {consultado ? 'El tercero no tiene movimientos.' : 'Selecciona un tercero y consulta.'}
                </EstadoVacio>
              )}
            </tbody>
          </table>
        )}

        {modo === 'balance' && (
          <table className="w-full min-w-[850px] text-left text-xs">
            <thead className="text-slate-400">
              <tr className="border-b border-slate-800">
                <th className="p-3">Código</th>
                <th className="p-3">Cuenta</th>
                <th className="p-3">Tipo</th>
                <th className="p-3">Débito</th>
                <th className="p-3">Crédito</th>
                <th className="p-3">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((fila) => (
                <tr key={fila.codigo} className="border-b border-slate-800/70 text-slate-300">
                  <td className="p-3 font-mono text-blue-200">{fila.codigo}</td>
                  <td className="p-3">{fila.nombre}</td>
                  <td className="p-3">{fila.tipo}</td>
                  <td className="p-3">{dinero(fila.debito)}</td>
                  <td className="p-3">{dinero(fila.credito)}</td>
                  <td className="p-3 font-bold text-white">{dinero(fila.saldo)}</td>
                </tr>
              ))}
              {!filas.length && (
                <EstadoVacio colSpan={6}>
                  {consultado ? 'No hay movimientos en el rango.' : 'Consulta el balance para ver los saldos.'}
                </EstadoVacio>
              )}
            </tbody>
            {filas.length > 0 && (
              <tfoot className="bg-slate-950/60 font-bold text-white">
                <tr>
                  <td className="p-3" colSpan={3}>
                    Totales
                  </td>
                  <td className="p-3">{dinero(totales.debito)}</td>
                  <td className="p-3">{dinero(totales.credito)}</td>
                  <td className="p-3">
                    {dinero(totales.debito - totales.credito)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        )}
      </div>

      <p className="text-[10px] text-slate-500">
        Los libros incluyen únicamente comprobantes en estado Contabilizado. Los borradores y
        anulados no afectan los saldos.
      </p>
    </section>
  );
}
