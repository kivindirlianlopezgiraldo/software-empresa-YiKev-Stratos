import { useState } from 'react';
import { Download, Search } from 'lucide-react';

import { Campo, EstadoVacio, TarjetaResumen } from './UI';
import {
  INPUT,
  descargarCSV,
  hoyISO,
  inicioAnioISO,
} from './comun';
import { supabase } from '../../lib/supabase';

function dinero(valor) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number(valor || 0));
}

const suma = (filas, grupo) =>
  filas
    .filter((fila) => !grupo || fila.grupo === grupo)
    .reduce((total, fila) => total + Number(fila.valor || 0), 0);

export default function SeccionEstados({ mostrar }) {
  const [desde, setDesde] = useState(inicioAnioISO);
  const [hasta, setHasta] = useState(hoyISO);
  const [resultados, setResultados] = useState([]);
  const [balance, setBalance] = useState([]);
  const [acumulado, setAcumulado] = useState([]);
  const [consultado, setConsultado] = useState(false);
  const [cargando, setCargando] = useState(false);

  const ingresos = suma(resultados, 'Ingreso');
  const costos = suma(resultados, 'Costo');
  const gastos = suma(resultados, 'Gasto');
  const utilidad = ingresos - costos - gastos;

  const activos = suma(balance, 'Activo');
  const pasivos = suma(balance, 'Pasivo');
  // Incluye la cuenta 36 (resultados del ejercicio) para no perder las
  // utilidades cuando ya se hicieron asientos de cierre.
  const patrimonio = suma(balance, 'Patrimonio');
  const resultadoAcumulado = acumulado.reduce(
    (total, fila) => total + (fila.grupo === 'Ingreso' ? Number(fila.valor || 0) : -Number(fila.valor || 0)),
    0,
  );
  const totalPatrimonio = patrimonio + resultadoAcumulado;
  const totalPasivoPatrimonio = pasivos + totalPatrimonio;
  const diferencia = activos - totalPasivoPatrimonio;

  const consultar = async () => {
    setCargando(true);
    try {
      const [respuestaResultados, respuestaBalance, respuestaAcumulado] = await Promise.all([
        supabase.rpc('contabilidad_estado_resultados', { p_desde: desde, p_hasta: hasta }),
        supabase.rpc('contabilidad_balance_general', { p_hasta: hasta }),
        supabase.rpc('contabilidad_estado_resultados', {
          p_desde: '1900-01-01',
          p_hasta: hasta,
        }),
      ]);
      const error =
        respuestaResultados.error || respuestaBalance.error || respuestaAcumulado.error;
      if (error) throw error;
      setResultados(respuestaResultados.data || []);
      setBalance(respuestaBalance.data || []);
      setAcumulado(respuestaAcumulado.data || []);
      setConsultado(true);
    } catch (error) {
      mostrar(
        'No se pudieron generar los estados',
        error.message || 'Revisa el rango de fechas.',
        'error',
      );
    } finally {
      setCargando(false);
    }
  };

  const exportar = () => {
    if (!consultado) return;
    const filas = [
      ['ESTADOS FINANCIEROS'],
      ['Del', desde, 'al', hasta],
      [],
      ['ESTADO DE RESULTADOS'],
      ['Código', 'Cuenta', 'Grupo', 'Valor'],
      ...resultados.map((fila) => [fila.codigo, fila.nombre, fila.grupo, fila.valor]),
      ['', 'Total ingresos', 'Ingreso', ingresos],
      ['', 'Total costos', 'Costo', costos],
      ['', 'Total gastos', 'Gasto', gastos],
      ['', 'Utilidad del período', '', utilidad],
      [],
      ['BALANCE GENERAL'],
      ['Código', 'Cuenta', 'Grupo', 'Saldo'],
      ...balance.map((fila) => [fila.codigo, fila.nombre, fila.grupo, fila.saldo]),
      ['', 'Total activo', 'Activo', activos],
      ['', 'Total pasivo', 'Pasivo', pasivos],
      ['', 'Total patrimonio', 'Patrimonio', totalPatrimonio],
      ['', 'Resultado acumulado', 'Patrimonio', resultadoAcumulado],
      ['', 'Total pasivo + patrimonio', '', totalPasivoPatrimonio],
      ['', 'Diferencia (debe ser cero)', '', diferencia],
    ];
    descargarCSV(`estados-financieros-${hasta}.csv`, filas);
  };

  return (
    <section className="space-y-5">
      <div className="rounded-3xl border border-slate-800 bg-slate-900 p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={consultar}
              disabled={cargando}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Search size={14} /> {cargando ? 'Generando...' : 'Generar estados'}
            </button>
            <button
              type="button"
              onClick={exportar}
              disabled={!consultado}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-bold text-slate-300 disabled:opacity-40"
            >
              <Download size={14} /> CSV
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <TarjetaResumen
          etiqueta="Ingresos del período"
          valor={dinero(ingresos)}
          detalle="Cuentas clase 4"
        />
        <TarjetaResumen
          etiqueta="Costos y gastos"
          valor={dinero(costos + gastos)}
          detalle={`Costos ${dinero(costos)} · Gastos ${dinero(gastos)}`}
        />
        <TarjetaResumen
          etiqueta="Utilidad del período"
          valor={dinero(utilidad)}
          detalle="Ingresos menos costos y gastos"
        />
        <TarjetaResumen
          etiqueta="Total activo"
          valor={dinero(activos)}
          detalle="Saldo acumulado hasta la fecha"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <div className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-900">
          <div className="border-b border-slate-800 p-4">
            <h2 className="text-sm font-bold text-white">Estado de resultados</h2>
            <p className="text-[10px] text-slate-500">
              Del {desde} al {hasta} · solo comprobantes contabilizados
            </p>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400">
              <tr className="border-b border-slate-800">
                <th className="p-3">Cuenta</th>
                <th className="p-3">Grupo</th>
                <th className="p-3 text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {resultados.map((fila) => (
                <tr key={fila.codigo} className="border-b border-slate-800/70 text-slate-300">
                  <td className="p-3">
                    <span className="font-mono text-blue-200">{fila.codigo}</span>
                    <span className="block text-[10px] text-slate-500">{fila.nombre}</span>
                  </td>
                  <td className="p-3">{fila.grupo}</td>
                  <td className="p-3 text-right">{dinero(fila.valor)}</td>
                </tr>
              ))}
              {!resultados.length && (
                <EstadoVacio colSpan={3}>
                  {consultado ? 'No hay ingresos, costos o gastos en el período.' : 'Genera los estados para ver el resultado.'}
                </EstadoVacio>
              )}
            </tbody>
            {consultado && (
              <tfoot className="bg-slate-950/60 text-white">
                <tr>
                  <td className="p-3" colSpan={2}>
                    Total ingresos
                  </td>
                  <td className="p-3 text-right">{dinero(ingresos)}</td>
                </tr>
                <tr>
                  <td className="p-3" colSpan={2}>
                    Total costos
                  </td>
                  <td className="p-3 text-right">{dinero(costos)}</td>
                </tr>
                <tr>
                  <td className="p-3" colSpan={2}>
                    Total gastos
                  </td>
                  <td className="p-3 text-right">{dinero(gastos)}</td>
                </tr>
                <tr className="border-t border-slate-700 font-black">
                  <td className="p-3" colSpan={2}>
                    Utilidad del período
                  </td>
                  <td className="p-3 text-right">{dinero(utilidad)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <div className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-900">
          <div className="border-b border-slate-800 p-4">
            <h2 className="text-sm font-bold text-white">Balance general</h2>
            <p className="text-[10px] text-slate-500">
              Saldos acumulados al {hasta} · activo = pasivo + patrimonio
            </p>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400">
              <tr className="border-b border-slate-800">
                <th className="p-3">Cuenta</th>
                <th className="p-3">Grupo</th>
                <th className="p-3 text-right">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {balance.map((fila) => (
                <tr key={fila.codigo} className="border-b border-slate-800/70 text-slate-300">
                  <td className="p-3">
                    <span className="font-mono text-blue-200">{fila.codigo}</span>
                    <span className="block text-[10px] text-slate-500">{fila.nombre}</span>
                  </td>
                  <td className="p-3">{fila.grupo}</td>
                  <td className="p-3 text-right">{dinero(fila.saldo)}</td>
                </tr>
              ))}
              {!balance.length && (
                <EstadoVacio colSpan={3}>
                  {consultado ? 'No hay saldos de activo, pasivo o patrimonio.' : 'Genera los estados para ver el balance.'}
                </EstadoVacio>
              )}
            </tbody>
            {consultado && (
              <tfoot className="bg-slate-950/60 text-white">
                <tr>
                  <td className="p-3" colSpan={2}>
                    Total activo
                  </td>
                  <td className="p-3 text-right">{dinero(activos)}</td>
                </tr>
                <tr>
                  <td className="p-3" colSpan={2}>
                    Total pasivo
                  </td>
                  <td className="p-3 text-right">{dinero(pasivos)}</td>
                </tr>
                <tr>
                  <td className="p-3" colSpan={2}>
                    Patrimonio contable
                  </td>
                  <td className="p-3 text-right">{dinero(patrimonio)}</td>
                </tr>
                <tr>
                  <td className="p-3" colSpan={2}>
                    Resultado acumulado
                  </td>
                  <td className="p-3 text-right">{dinero(resultadoAcumulado)}</td>
                </tr>
                <tr className="border-t border-slate-700 font-black">
                  <td className="p-3" colSpan={2}>
                    Total pasivo + patrimonio
                  </td>
                  <td className="p-3 text-right">{dinero(totalPasivoPatrimonio)}</td>
                </tr>
                <tr className={diferencia === 0 ? 'text-emerald-300' : 'text-red-300'}>
                  <td className="p-3" colSpan={2}>
                    Diferencia
                  </td>
                  <td className="p-3 text-right">{dinero(diferencia)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      <p className="text-[10px] text-slate-500">
        Los estados se calculan con los comprobantes contabilizados. Si la diferencia no es
        cero, revisa comprobantes descuadrados o asientos creados por fuera del ERP.
      </p>
    </section>
  );
}
