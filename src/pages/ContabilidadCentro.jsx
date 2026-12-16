import { useState } from 'react';
import { Landmark, BookOpen } from 'lucide-react';
import Contabilidad from './Contabilidad';
import ContabilidadGeneral from './ContabilidadGeneral';

const TABS = [
  { id: 'caja', etiqueta: 'Caja, cartera, bancos e impuestos', Icono: Landmark },
  { id: 'general', etiqueta: 'Contabilidad general (PUC y libros)', Icono: BookOpen },
];

export default function ContabilidadCentro({ perfil, permisos }) {
  const [tab, setTab] = useState('caja');

  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap gap-2" aria-label="Módulos contables">
        {TABS.map(({ id, etiqueta, Icono }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-current={tab === id ? 'page' : undefined}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold ${
              tab === id
                ? 'bg-blue-600 text-white'
                : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
            }`}
          >
            <Icono size={15} /> {etiqueta}
          </button>
        ))}
      </nav>

      {tab === 'caja' && <Contabilidad perfil={perfil} permisos={permisos} soloLectura={permisos?.soloLecturaMaestros || permisos?.soloLectura} />}
      {tab === 'general' && <ContabilidadGeneral permisos={permisos} />}
    </div>
  );
}
