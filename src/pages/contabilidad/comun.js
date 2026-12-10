// Utilidades compartidas por el módulo de contabilidad general.

export const INPUT =
  'w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs text-white focus:border-blue-500 focus:outline-none';

export const TIPOS_COMPROBANTE = [
  { valor: 'Diario', etiqueta: 'Diario' },
  { valor: 'Ingreso', etiqueta: 'Ingreso / venta' },
  { valor: 'Egreso', etiqueta: 'Egreso / compra' },
  { valor: 'Ajuste', etiqueta: 'Ajuste' },
  { valor: 'Nomina', etiqueta: 'Nómina' },
  { valor: 'Depreciacion', etiqueta: 'Depreciación' },
  { valor: 'Cierre', etiqueta: 'Cierre' },
];

export const TIPOS_CUENTA = ['Activo', 'Pasivo', 'Patrimonio', 'Ingreso', 'Gasto', 'Costo'];

export const NATURALEZAS = [
  { valor: 'Debito', etiqueta: 'Débito' },
  { valor: 'Credito', etiqueta: 'Crédito' },
];

export const TIPOS_TERCERO = ['Cliente', 'Proveedor', 'Empleado', 'Entidad', 'Otro'];

export const hoyISO = () => new Date().toISOString().slice(0, 10);
export const inicioMesISO = () => `${hoyISO().slice(0, 7)}-01`;
export const inicioAnioISO = () => `${hoyISO().slice(0, 4)}-01-01`;
export const mesActualISO = () => hoyISO().slice(0, 7);

export function etiquetaComprobante(valor) {
  return TIPOS_COMPROBANTE.find((tipo) => tipo.valor === valor)?.etiqueta || valor;
}

export function etiquetaFecha(valor) {
  if (!valor) return '—';
  return String(valor).slice(0, 10);
}

export function numero(valor) {
  const resultado = Number(valor || 0);
  return Number.isFinite(resultado) ? resultado : 0;
}

export function fechaFinMes(periodo) {
  const [anio, mes] = String(periodo).split('-').map(Number);
  if (!anio || !mes) return hoyISO();
  const ultimo = new Date(anio, mes, 0).getDate();
  return `${anio}-${String(mes).padStart(2, '0')}-${String(ultimo).padStart(2, '0')}`;
}

export function cuentaVacia() {
  return {
    codigo: '',
    nombre: '',
    tipo: 'Activo',
    naturaleza: 'Debito',
    nivel: 4,
    es_auxiliar: true,
    requiere_tercero: false,
    activo: true,
  };
}

export function terceroVacio() {
  return {
    tipo: 'Cliente',
    nombre: '',
    numero_documento: '',
    digito_verificacion: '',
    regimen: '',
    responsabilidades: '',
    email: '',
    telefono: '',
    direccion: '',
    ciudad: '',
    es_retenedor: false,
    es_autorretenedor: false,
    activo: true,
  };
}

export function lineaVacia() {
  return {
    cuenta_codigo: '',
    tercero_id: '',
    centro_costo_id: '',
    detalle: '',
    debito: '',
    credito: '',
    base_gravable: '',
    tarifa_impuesto: '',
  };
}

export function comprobanteVacio() {
  return {
    id: null,
    numero: null,
    tipo: 'Diario',
    fecha: hoyISO(),
    descripcion: '',
    tercero_id: '',
    centro_costo_id: '',
    estado: 'Borrador',
    lineas: [lineaVacia(), lineaVacia()],
  };
}

export function activoVacio() {
  return {
    id: null,
    nombre: '',
    categoria: 'Equipo',
    fecha_compra: hoyISO(),
    valor_adquisicion: '',
    valor_residual: '0',
    vida_util_meses: '60',
    depreciacion_acumulada: '0',
    cuenta_activo: '1524',
    cuenta_depreciacion: '1592',
    cuenta_gasto: '5160',
    centro_costo_id: '',
    tercero_id: '',
    estado: 'Activo',
    observaciones: '',
  };
}

export function presupuestoVacio() {
  return {
    id: null,
    anio: new Date().getFullYear(),
    cuenta_codigo: '',
    centro_costo_id: '',
    valor_anual: '',
    observaciones: '',
  };
}

function celdaCSV(valor) {
  const texto = String(valor ?? '');
  const seguro =
    typeof valor === 'string' && /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replace(/"/g, '""')}"`;
}

export function descargarCSV(nombre, filas) {
  const contenido = `\uFEFF${filas.map((fila) => fila.map(celdaCSV).join(';')).join('\r\n')}`;
  const archivo = new Blob([contenido], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function nombreSeguroArchivo(nombre) {
  return (
    String(nombre || 'empresa')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'empresa'
  );
}
