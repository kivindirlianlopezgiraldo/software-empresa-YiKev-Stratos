import { useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';

import { BotonGuardar, Campo, EstadoVacio } from './UI';
import { INPUT, NATURALEZAS, TIPOS_CUENTA, cuentaVacia } from './comun';

export default function SeccionPlan({
  cuentas,
  guardar,
  eliminarRegistro,
  mostrar,
  soloLectura = false,
}) {
  const [form, setForm] = useState(cuentaVacia);
  const [editando, setEditando] = useState(null);
  const [filtro, setFiltro] = useState('');
  const [tipo, setTipo] = useState('Todos');
  const [guardando, setGuardando] = useState(false);

  const filtradas = useMemo(() => {
    const texto = filtro.trim().toLowerCase();
    return cuentas.filter((cuenta) => {
      const coincideTexto =
        !texto ||
        cuenta.codigo.includes(texto) ||
        cuenta.nombre.toLowerCase().includes(texto);
      const coincideTipo = tipo === 'Todos' || cuenta.tipo === tipo;
      return coincideTexto && coincideTipo;
    });
  }, [cuentas, filtro, tipo]);

  const auxiliares = useMemo(
    () => cuentas.filter((cuenta) => cuenta.es_auxiliar && cuenta.activo).length,
    [cuentas],
  );

  const enviar = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    try {
      if (!/^\d{1,10}$/.test(form.codigo.trim())) {
        throw new Error('El código debe tener solo números (máximo 10 dígitos).');
      }
      if (!form.nombre.trim()) throw new Error('Escribe el nombre de la cuenta.');
      await guardar(form, editando);
      setForm(cuentaVacia());
      setEditando(null);
      mostrar('Plan de cuentas actualizado', 'La cuenta quedó guardada.', 'exito');
    } catch (error) {
      mostrar('No se pudo guardar la cuenta', error.message || 'Revisa los datos.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const editar = (cuenta) => {
    setForm({
      ...cuenta,
      nivel: Number(cuenta.nivel || 1),
    });
    setEditando(cuenta.codigo);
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
              {editando ? `Editar cuenta ${editando}` : 'Nueva cuenta del PUC'}
            </h2>
            <p className="text-[10px] text-slate-500">
              {cuentas.length} cuentas · {auxiliares} auxiliares activas. Las cuentas
              auxiliares son las que reciben asientos.
            </p>
          </div>
          {editando && (
            <button
              type="button"
              onClick={() => {
                setForm(cuentaVacia());
                setEditando(null);
              }}
              className="rounded-xl bg-slate-800 px-3 py-2 text-xs text-slate-300"
            >
              Cancelar edición
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo etiqueta="Código">
            <input
              required
              value={form.codigo}
              disabled={Boolean(editando)}
              onChange={(evento) => setForm({ ...form, codigo: evento.target.value })}
              placeholder="Ej. 110505"
              className={`${INPUT} font-mono disabled:opacity-60`}
            />
          </Campo>
          <Campo etiqueta="Nombre">
            <input
              required
              value={form.nombre}
              onChange={(evento) => setForm({ ...form, nombre: evento.target.value })}
              placeholder="Ej. Caja general"
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Tipo">
            <select
              value={form.tipo}
              onChange={(evento) => setForm({ ...form, tipo: evento.target.value })}
              className={INPUT}
            >
              {TIPOS_CUENTA.map((valor) => (
                <option key={valor}>{valor}</option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Naturaleza">
            <select
              value={form.naturaleza}
              onChange={(evento) => setForm({ ...form, naturaleza: evento.target.value })}
              className={INPUT}
            >
              {NATURALEZAS.map(({ valor, etiqueta }) => (
                <option key={valor} value={valor}>
                  {etiqueta}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Nivel">
            <input
              type="number"
              min="1"
              max="8"
              value={form.nivel}
              onChange={(evento) => setForm({ ...form, nivel: evento.target.value })}
              className={INPUT}
            />
          </Campo>
          <label className="flex items-end gap-2 pb-3 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={form.es_auxiliar}
              onChange={(evento) => setForm({ ...form, es_auxiliar: evento.target.checked })}
              className="h-4 w-4 rounded border-slate-700 bg-slate-950"
            />
            Recibe asientos (auxiliar)
          </label>
          <label className="flex items-end gap-2 pb-3 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={form.requiere_tercero}
              onChange={(evento) =>
                setForm({ ...form, requiere_tercero: evento.target.checked })
              }
              className="h-4 w-4 rounded border-slate-700 bg-slate-950"
            />
            Exige tercero
          </label>
          <div className="flex items-end">
            <BotonGuardar
              guardando={guardando}
              texto={editando ? 'Guardar cambios' : 'Crear cuenta'}
            />
          </div>
        </div>
      </form>
      )}

      <div className="rounded-3xl border border-slate-800 bg-slate-900">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-800 p-4">
          <input
            value={filtro}
            onChange={(evento) => setFiltro(evento.target.value)}
            placeholder="Buscar por código o nombre..."
            className={`${INPUT} sm:max-w-xs`}
          />
          <select
            value={tipo}
            onChange={(evento) => setTipo(evento.target.value)}
            className={`${INPUT} sm:max-w-[190px]`}
          >
            <option>Todos</option>
            {TIPOS_CUENTA.map((valor) => (
              <option key={valor}>{valor}</option>
            ))}
          </select>
          <span className="text-[10px] text-slate-500">{filtradas.length} resultados</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="text-slate-400">
              <tr className="border-b border-slate-800">
                <th className="p-3">Código</th>
                <th className="p-3">Nombre</th>
                <th className="p-3">Tipo</th>
                <th className="p-3">Naturaleza</th>
                <th className="p-3">Nivel</th>
                <th className="p-3">Auxiliar</th>
                <th className="p-3">Tercero</th>
                <th className="p-3">Estado</th>
                <th className="p-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtradas.map((cuenta) => (
                <tr key={cuenta.codigo} className="border-b border-slate-800/70 text-slate-300">
                  <td className="p-3 font-mono text-blue-200">{cuenta.codigo}</td>
                  <td className="p-3">{cuenta.nombre}</td>
                  <td className="p-3">{cuenta.tipo}</td>
                  <td className="p-3">
                    {cuenta.naturaleza === 'Debito' ? 'Débito' : 'Crédito'}
                  </td>
                  <td className="p-3">{cuenta.nivel}</td>
                  <td className="p-3">{cuenta.es_auxiliar ? 'Sí' : 'No'}</td>
                  <td className="p-3">{cuenta.requiere_tercero ? 'Sí' : 'No'}</td>
                  <td className="p-3">{cuenta.activo ? 'Activa' : 'Inactiva'}</td>
                  <td className="p-3">
                    {soloLectura ? (
                      <span className="text-slate-500">—</span>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => editar(cuenta)}
                          className="inline-flex items-center gap-1 text-blue-300"
                        >
                          <Pencil size={13} /> Editar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            eliminarRegistro(
                              'plan_cuentas',
                              'codigo',
                              cuenta.codigo,
                              `la cuenta ${cuenta.codigo}`,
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
              {!filtradas.length && (
                <EstadoVacio colSpan={9}>No hay cuentas con ese filtro.</EstadoVacio>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4 text-[11px] text-blue-100">
        <p className="font-bold">Cómo usar el PUC</p>
        <p className="mt-1 text-blue-200/80">
          Crea una cuenta auxiliar por cada concepto que quieras controlar (por ejemplo
          110505 Caja general, 130505 Clientes nacionales, 220505 Proveedores nacionales).
          Los comprobantes solo aceptan cuentas auxiliares. El plan base ya trae las cuentas
          más usadas por una empresa colombiana.
        </p>
      </div>
    </section>
  );
}
