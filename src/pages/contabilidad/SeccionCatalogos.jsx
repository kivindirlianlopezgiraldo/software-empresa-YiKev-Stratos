import { useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';

import { BotonGuardar, Campo, EstadoVacio } from './UI';
import { INPUT, numero } from './comun';

const TIPOS_IMPUESTO = ['IVA', 'Retefuente', 'ReteICA', 'ReteIVA', 'ICA', 'Otro'];

function centroVacio() {
  return { codigo: '', nombre: '', activo: true };
}

function tarifaVacia() {
  return {
    nombre: '',
    tipo: 'IVA',
    tarifa: '19',
    cuenta_codigo: '',
    activo: true,
  };
}

export default function SeccionCatalogos({
  centros,
  tarifas,
  cuentas,
  guardarCentro,
  guardarTarifa,
  eliminarRegistro,
  mostrar,
  soloLectura = false,
}) {
  const [centro, setCentro] = useState(centroVacio);
  const [editandoCentro, setEditandoCentro] = useState(null);
  const [tarifa, setTarifa] = useState(tarifaVacia);
  const [editandoTarifa, setEditandoTarifa] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const cuentasImpuesto = useMemo(
    () => cuentas.filter((cuenta) => cuenta.activo),
    [cuentas],
  );

  const enviarCentro = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    try {
      if (!centro.codigo.trim()) throw new Error('Escribe el código del centro de costo.');
      if (!centro.nombre.trim()) throw new Error('Escribe el nombre del centro de costo.');
      await guardarCentro(
        {
          codigo: centro.codigo.trim().toUpperCase(),
          nombre: centro.nombre.trim(),
          activo: centro.activo,
        },
        editandoCentro,
      );
      setCentro(centroVacio());
      setEditandoCentro(null);
      mostrar('Centro de costo guardado', 'Quedó disponible para los asientos.', 'exito');
    } catch (error) {
      mostrar('No se pudo guardar el centro', error.message || 'Revisa los datos.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const enviarTarifa = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    try {
      if (!tarifa.nombre.trim()) throw new Error('Escribe el nombre de la tarifa.');
      if (numero(tarifa.tarifa) < 0) throw new Error('La tarifa no puede ser negativa.');
      await guardarTarifa(
        {
          nombre: tarifa.nombre.trim(),
          tipo: tarifa.tipo,
          tarifa: numero(tarifa.tarifa),
          cuenta_codigo: tarifa.cuenta_codigo || null,
          activo: tarifa.activo,
        },
        editandoTarifa,
      );
      setTarifa(tarifaVacia());
      setEditandoTarifa(null);
      mostrar('Tarifa guardada', 'Quedó disponible para los comprobantes.', 'exito');
    } catch (error) {
      mostrar('No se pudo guardar la tarifa', error.message || 'Revisa los datos.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="space-y-4">
          {!soloLectura && (
            <form
              onSubmit={enviarCentro}
              className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    {editandoCentro ? 'Editar centro de costo' : 'Nuevo centro de costo'}
                  </h2>
                  <p className="text-[10px] text-slate-500">
                    Sirve para separar administración, ventas, taller, instalación y bodega.
                  </p>
                </div>
                {editandoCentro && (
                  <button
                    type="button"
                    onClick={() => {
                      setCentro(centroVacio());
                      setEditandoCentro(null);
                    }}
                    className="rounded-xl bg-slate-800 px-3 py-2 text-xs text-slate-300"
                  >
                    Cancelar
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Campo etiqueta="Código">
                  <input
                    required
                    value={centro.codigo}
                    disabled={Boolean(editandoCentro)}
                    onChange={(evento) => setCentro({ ...centro, codigo: evento.target.value })}
                    placeholder="Ej. TALLER"
                    className={`${INPUT} font-mono disabled:opacity-60`}
                  />
                </Campo>
                <Campo etiqueta="Nombre">
                  <input
                    required
                    value={centro.nombre}
                    onChange={(evento) => setCentro({ ...centro, nombre: evento.target.value })}
                    className={INPUT}
                  />
                </Campo>
                <div className="flex items-end">
                  <BotonGuardar
                    guardando={guardando}
                    texto={editandoCentro ? 'Guardar cambios' : 'Crear centro'}
                  />
                </div>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
            <div className="border-b border-slate-800 p-4">
              <h2 className="text-sm font-bold text-white">Centros de costo</h2>
            </div>
            <table className="w-full min-w-[480px] text-left text-xs">
              <thead className="text-slate-400">
                <tr className="border-b border-slate-800">
                  <th className="p-3">Código</th>
                  <th className="p-3">Nombre</th>
                  <th className="p-3">Estado</th>
                  <th className="p-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {centros.map((fila) => (
                  <tr key={fila.id} className="border-b border-slate-800/70 text-slate-300">
                    <td className="p-3 font-mono text-blue-200">{fila.codigo}</td>
                    <td className="p-3">{fila.nombre}</td>
                    <td className="p-3">{fila.activo ? 'Activo' : 'Inactivo'}</td>
                    <td className="p-3">
                      {soloLectura ? (
                        <span className="text-slate-500">—</span>
                      ) : (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setCentro({
                                codigo: fila.codigo,
                                nombre: fila.nombre,
                                activo: fila.activo,
                              });
                              setEditandoCentro(fila.codigo);
                            }}
                            className="inline-flex items-center gap-1 text-blue-300"
                          >
                            <Pencil size={13} /> Editar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              eliminarRegistro(
                                'centros_costo',
                                'id',
                                fila.id,
                                `el centro ${fila.nombre}`,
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
                ))}
                {!centros.length && (
                  <EstadoVacio colSpan={4}>No hay centros de costo.</EstadoVacio>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4">
          {!soloLectura && (
            <form
              onSubmit={enviarTarifa}
              className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    {editandoTarifa ? 'Editar tarifa de impuesto' : 'Nueva tarifa de impuesto'}
                  </h2>
                  <p className="text-[10px] text-slate-500">
                    IVA, retenciones y autorretenciones con su cuenta contable.
                  </p>
                </div>
                {editandoTarifa && (
                  <button
                    type="button"
                    onClick={() => {
                      setTarifa(tarifaVacia());
                      setEditandoTarifa(null);
                    }}
                    className="rounded-xl bg-slate-800 px-3 py-2 text-xs text-slate-300"
                  >
                    Cancelar
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Nombre">
                  <input
                    required
                    value={tarifa.nombre}
                    onChange={(evento) => setTarifa({ ...tarifa, nombre: evento.target.value })}
                    placeholder="Ej. IVA 19%"
                    className={INPUT}
                  />
                </Campo>
                <Campo etiqueta="Tipo">
                  <select
                    value={tarifa.tipo}
                    onChange={(evento) => setTarifa({ ...tarifa, tipo: evento.target.value })}
                    className={INPUT}
                  >
                    {TIPOS_IMPUESTO.map((valor) => (
                      <option key={valor}>{valor}</option>
                    ))}
                  </select>
                </Campo>
                <Campo etiqueta="Tarifa %">
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.001"
                    value={tarifa.tarifa}
                    onChange={(evento) => setTarifa({ ...tarifa, tarifa: evento.target.value })}
                    className={INPUT}
                  />
                </Campo>
                <Campo etiqueta="Cuenta contable">
                  <select
                    value={tarifa.cuenta_codigo}
                    onChange={(evento) =>
                      setTarifa({ ...tarifa, cuenta_codigo: evento.target.value })
                    }
                    className={INPUT}
                  >
                    <option value="">Sin cuenta</option>
                    {cuentasImpuesto.map((cuenta) => (
                      <option key={cuenta.codigo} value={cuenta.codigo}>
                        {cuenta.codigo} · {cuenta.nombre}
                      </option>
                    ))}
                  </select>
                </Campo>
                <div className="flex items-end sm:col-span-2">
                  <BotonGuardar
                    guardando={guardando}
                    texto={editandoTarifa ? 'Guardar cambios' : 'Crear tarifa'}
                  />
                </div>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
            <div className="border-b border-slate-800 p-4">
              <h2 className="text-sm font-bold text-white">Tarifas de impuestos</h2>
            </div>
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="text-slate-400">
                <tr className="border-b border-slate-800">
                  <th className="p-3">Nombre</th>
                  <th className="p-3">Tipo</th>
                  <th className="p-3">Tarifa</th>
                  <th className="p-3">Cuenta</th>
                  <th className="p-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {tarifas.map((fila) => (
                  <tr key={fila.id} className="border-b border-slate-800/70 text-slate-300">
                    <td className="p-3">{fila.nombre}</td>
                    <td className="p-3">{fila.tipo}</td>
                    <td className="p-3">{Number(fila.tarifa || 0).toFixed(3)}%</td>
                    <td className="p-3 font-mono text-blue-200">
                      {fila.cuenta_codigo || '—'}
                    </td>
                    <td className="p-3">
                      {soloLectura ? (
                        <span className="text-slate-500">—</span>
                      ) : (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setTarifa({
                                nombre: fila.nombre,
                                tipo: fila.tipo,
                                tarifa: String(fila.tarifa ?? ''),
                                cuenta_codigo: fila.cuenta_codigo || '',
                                activo: fila.activo,
                              });
                              setEditandoTarifa(fila.id);
                            }}
                            className="inline-flex items-center gap-1 text-blue-300"
                          >
                            <Pencil size={13} /> Editar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              eliminarRegistro(
                                'tarifas_impuestos',
                                'id',
                                fila.id,
                                `la tarifa ${fila.nombre}`,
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
                ))}
                {!tarifas.length && (
                  <EstadoVacio colSpan={5}>No hay tarifas de impuestos.</EstadoVacio>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4 text-[11px] text-blue-100">
        <p className="font-bold">Centros de costo y tarifas</p>
        <p className="mt-1 text-blue-200/80">
          Los centros de costo permiten ver la utilidad por área (administración, ventas, taller,
          instalación y bodega). Las tarifas se usan como referencia al digitar comprobantes con
          IVA o retenciones; el asiento siempre se registra con la cuenta contable que elijas.
        </p>
      </div>
    </section>
  );
}
