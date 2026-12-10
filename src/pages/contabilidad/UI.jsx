// Componentes visuales reutilizables del módulo contable.

export function Campo({ etiqueta, children }) {
  return (
    <label className="block space-y-1 text-xs font-semibold text-slate-300">
      {etiqueta}
      {children}
    </label>
  );
}

export function TarjetaResumen({ etiqueta, valor, detalle }) {
  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
        {etiqueta}
      </p>
      <p className="mt-2 text-lg font-black text-white">{valor}</p>
      {detalle && <p className="mt-1 text-[10px] text-slate-500">{detalle}</p>}
    </article>
  );
}

export function BotonGuardar({ guardando, texto = 'Guardar' }) {
  return (
    <button
      type="submit"
      disabled={guardando}
      className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
    >
      {guardando ? 'Guardando...' : texto}
    </button>
  );
}

export function EstadoVacio({ colSpan, children }) {
  return (
    <tr>
      <td colSpan={colSpan} className="p-6 text-center text-slate-500">
        {children}
      </td>
    </tr>
  );
}
