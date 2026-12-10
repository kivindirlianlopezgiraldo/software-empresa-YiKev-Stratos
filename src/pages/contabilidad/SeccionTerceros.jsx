import { useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';

import { BotonGuardar, Campo, EstadoVacio } from './UI';
import { INPUT, TIPOS_TERCERO, terceroVacio } from './comun';

function aFormulario(tercero) {
  return {
    ...tercero,
    numero_documento: tercero.numero_documento || '',
    digito_verificacion: tercero.digito_verificacion || '',
    regimen: tercero.regimen || '',
    responsabilidades: (tercero.responsabilidad_fiscal || []).join(', '),
    email: tercero.email || '',
    telefono: tercero.telefono || '',
    direccion: tercero.direccion || '',
    ciudad: tercero.ciudad || '',
  };
}

export default function SeccionTerceros({
  terceros,
  guardar,
  eliminarRegistro,
  mostrar,
  soloLectura = false,
}) {
  const [form, setForm] = useState(terceroVacio);
  const [editando, setEditando] = useState(null);
  const [filtro, setFiltro] = useState('');
  const [tipo, setTipo] = useState('Todos');
  const [guardando, setGuardando] = useState(false);

  const filtrados = useMemo(() => {
    const texto = filtro.trim().toLowerCase();
    return terceros.filter((tercero) => {
      const coincideTexto =
        !texto ||
        tercero.nombre.toLowerCase().includes(texto) ||
        String(tercero.numero_documento || '').includes(texto);
      const coincideTipo = tipo === 'Todos' || tercero.tipo === tipo;
      return coincideTexto && coincideTipo;
    });
  }, [filtro, terceros, tipo]);

  const enviar = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    try {
      if (!form.nombre.trim()) throw new Error('Escribe el nombre del tercero.');
      await guardar(
        {
          ...form,
          responsabilidad_fiscal: form.responsabilidades
            .split(',')
            .map((valor) => valor.trim())
            .filter(Boolean),
        },
        editando,
      );
      setForm(terceroVacio());
      setEditando(null);
      mostrar('Tercero guardado', 'El cliente, proveedor o empleado quedó registrado.', 'exito');
    } catch (error) {
      mostrar('No se pudo guardar el tercero', error.message || 'Revisa los datos.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const editar = (tercero) => {
    setForm(aFormulario(tercero));
    setEditando(tercero.id);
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
              {editando ? 'Editar tercero' : 'Nuevo cliente, proveedor o empleado'}
            </h2>
            <p className="text-[10px] text-slate-500">
              Los terceros se enlazan a los asientos para controlar cartera, retenciones y
              obligaciones por documento.
            </p>
          </div>
          {editando && (
            <button
              type="button"
              onClick={() => {
                setForm(terceroVacio());
                setEditando(null);
              }}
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
              {TIPOS_TERCERO.map((valor) => (
                <option key={valor}>{valor}</option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Nombre o razón social">
            <input
              required
              value={form.nombre}
              onChange={(evento) => setForm({ ...form, nombre: evento.target.value })}
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="NIT / documento">
            <input
              value={form.numero_documento}
              onChange={(evento) =>
                setForm({ ...form, numero_documento: evento.target.value })
              }
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Dígito de verificación">
            <input
              value={form.digito_verificacion}
              onChange={(evento) =>
                setForm({ ...form, digito_verificacion: evento.target.value })
              }
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Régimen">
            <input
              value={form.regimen}
              onChange={(evento) => setForm({ ...form, regimen: evento.target.value })}
              placeholder="Común, simple, no responsable..."
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Responsabilidad fiscal">
            <input
              value={form.responsabilidades}
              onChange={(evento) =>
                setForm({ ...form, responsabilidades: evento.target.value })
              }
              placeholder="IVA, retefuente, autorretenedor..."
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Correo">
            <input
              type="email"
              value={form.email}
              onChange={(evento) => setForm({ ...form, email: evento.target.value })}
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Teléfono">
            <input
              value={form.telefono}
              onChange={(evento) => setForm({ ...form, telefono: evento.target.value })}
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Dirección">
            <input
              value={form.direccion}
              onChange={(evento) => setForm({ ...form, direccion: evento.target.value })}
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Ciudad">
            <input
              value={form.ciudad}
              onChange={(evento) => setForm({ ...form, ciudad: evento.target.value })}
              className={INPUT}
            />
          </Campo>
          <label className="flex items-end gap-2 pb-3 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={form.es_retenedor}
              onChange={(evento) => setForm({ ...form, es_retenedor: evento.target.checked })}
              className="h-4 w-4 rounded border-slate-700 bg-slate-950"
            />
            Es agente retenedor
          </label>
          <label className="flex items-end gap-2 pb-3 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={form.es_autorretenedor}
              onChange={(evento) =>
                setForm({ ...form, es_autorretenedor: evento.target.checked })
              }
              className="h-4 w-4 rounded border-slate-700 bg-slate-950"
            />
            Autorretenedor
          </label>
          <div className="flex items-end">
            <BotonGuardar
              guardando={guardando}
              texto={editando ? 'Guardar cambios' : 'Crear tercero'}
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
            placeholder="Buscar por nombre o documento..."
            className={`${INPUT} sm:max-w-xs`}
          />
          <select
            value={tipo}
            onChange={(evento) => setTipo(evento.target.value)}
            className={`${INPUT} sm:max-w-[190px]`}
          >
            <option>Todos</option>
            {TIPOS_TERCERO.map((valor) => (
              <option key={valor}>{valor}</option>
            ))}
          </select>
          <span className="text-[10px] text-slate-500">{filtrados.length} resultados</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="text-slate-400">
              <tr className="border-b border-slate-800">
                <th className="p-3">Tipo</th>
                <th className="p-3">Nombre</th>
                <th className="p-3">Documento</th>
                <th className="p-3">Régimen / responsabilidad</th>
                <th className="p-3">Contacto</th>
                <th className="p-3">Retenedor</th>
                <th className="p-3">Estado</th>
                <th className="p-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((tercero) => (
                <tr key={tercero.id} className="border-b border-slate-800/70 text-slate-300">
                  <td className="p-3">{tercero.tipo}</td>
                  <td className="p-3 font-semibold text-white">{tercero.nombre}</td>
                  <td className="p-3 font-mono">
                    {tercero.numero_documento || '—'}
                    {tercero.digito_verificacion ? `-${tercero.digito_verificacion}` : ''}
                  </td>
                  <td className="p-3">
                    {tercero.regimen || '—'}
                    {(tercero.responsabilidad_fiscal || []).length > 0 && (
                      <span className="block text-[10px] text-slate-500">
                        {tercero.responsabilidad_fiscal.join(', ')}
                      </span>
                    )}
                  </td>
                  <td className="p-3">
                    {tercero.telefono || '—'}
                    {tercero.email && (
                      <span className="block text-[10px] text-slate-500">{tercero.email}</span>
                    )}
                  </td>
                  <td className="p-3">
                    {tercero.es_retenedor ? 'Retenedor' : 'No'}
                    {tercero.es_autorretenedor ? ' · Autorretenedor' : ''}
                  </td>
                  <td className="p-3">{tercero.activo ? 'Activo' : 'Inactivo'}</td>
                  <td className="p-3">
                    {soloLectura ? (
                      <span className="text-slate-500">—</span>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => editar(tercero)}
                          className="inline-flex items-center gap-1 text-blue-300"
                        >
                          <Pencil size={13} /> Editar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            eliminarRegistro(
                              'terceros_contables',
                              'id',
                              tercero.id,
                              `el tercero ${tercero.nombre}`,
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
              {!filtrados.length && (
                <EstadoVacio colSpan={8}>No hay terceros con ese filtro.</EstadoVacio>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
