// Catálogos y estados compartidos por toda la aplicación.
// Una sola fuente de verdad evita los desajustes que había entre
// Dashboard, Órdenes y los desplegables de los formularios.

export const DOMINIO_INTERNO = 'yikevstratos.local';

export const ROLES = {
  SUPER_ADMIN: 'Super Admin',
  ADMINISTRADOR: 'Administrador',
  REPRESENTANTE_LEGAL: 'Representante Legal',
  ADMINISTRATIVO: 'Administrativo',
  CONTADOR: 'Contador',
  JEFE_TALLER: 'Jefe de Taller',
  PRODUCCION: 'Producción',
  INSTALADOR: 'Instalador',
  VIDRIERO: 'Vidriero',
  BODEGUERO: 'Bodeguero',
};

export const ROLES_LIST = Object.values(ROLES);

export const DEPARTAMENTOS = [
  'Producción e Instalación',
  'Corte y Ensamble Aluminio',
  'Vidrio y Templados',
  'Instalación en Obra',
  'Almacén y Bodega',
  'Administración',
];

export const TIPOS_CONTRATO = [
  'Indefinido',
  'Término fijo',
  'Obra o labor',
  'Prestación de servicios',
  'Aprendiz',
];

export const TALLAS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];

export const TALLAS_CALZADO = ['34', '35', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45'];

export const REGIMENES_TRIBUTARIOS = [
  'Responsable de IVA',
  'No responsable de IVA',
  'Régimen simple de tributación',
  'Persona natural',
  'Entidad sin ánimo de lucro',
];

export const TIPOS_CUENTA = ['Ahorros', 'Corriente'];

export const CATEGORIAS_INVENTARIO = [
  'Perfiles de Aluminio',
  'Vidrio y Cristales',
  'Acrílicos y PVC',
  'Accesorios y Herrajes',
  'Empaques y Sellantes',
];

export const UNIDADES_MEDIDA = [
  'Barra (6m)',
  'Metro lineal (m)',
  'Metro cuadrado (m²)',
  'Unidad',
  'Par',
  'Caja',
  'Rollos',
  'Kit',
];

export const LINEAS_SISTEMA = [
  'Línea 50/20',
  'Línea 3835',
  'Línea 5025',
  'Línea Tubulares',
  'División de Baño',
  'Sistema PVC',
  'Acrílico Especial',
];

export const TIPOS_TRABAJO = [
  'Ventana Proyectante',
  'Ventana Corrediza Línea 5020',
  'Puerta Vidrio Templado',
  'Fachada Flotante / Muro Cortina',
  'División de Baño',
  'Espejo / Acrílico a medida',
];

export const CATEGORIAS_PROYECTO = [
  'Aluminio',
  'Vidrio templado',
  'PVC',
  'Acrílico',
  'Mixto',
];

export const TIPOS_VIDRIO = [
  'Vidrio claro',
  'Vidrio bronce',
  'Vidrio gris',
  'Vidrio templado claro',
  'Vidrio templado bronce',
  'Vidrio laminado',
  'Vidrio esmerilado',
  'Espejo',
  'Acrílico',
  'Sin vidrio',
];

export const ESPESORES_VIDRIO = ['3 mm', '4 mm', '5 mm', '6 mm', '8 mm', '10 mm', '12 mm'];

export const COLORES_PERFIL = [
  'Blanco',
  'Negro',
  'Natural',
  'Bronce',
  'Gris',
  'Madera',
  'Champagne',
  'Sin definir',
];

// Flujo real de una orden. Los textos deben coincidir EXACTAMENTE
// con lo que se guarda en la columna `estado`.
export const ESTADOS = {
  PENDIENTE_ASIGNACION: 'Pendiente de Asignación',
  ASIGNADO_INSTALADOR: 'Asignado a Instalador',
  COTIZACION_PENDIENTE: 'Cotización Pendiente',
  PENDIENTE_PRODUCCION: 'Pendiente de Producción',
  EN_PRODUCCION: 'En Producción',
  FINALIZADO: 'Listo para Entrega / Finalizado',
  ENTREGADO: 'Entregado',
};

export const ESTADOS_LIST = Object.values(ESTADOS);

// Clases Tailwind por estado (una sola definición, usada en tabla y filtros)
export const ESTADO_ESTILO = {
  [ESTADOS.PENDIENTE_ASIGNACION]: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  [ESTADOS.ASIGNADO_INSTALADOR]: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  [ESTADOS.COTIZACION_PENDIENTE]: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  [ESTADOS.PENDIENTE_PRODUCCION]: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  [ESTADOS.EN_PRODUCCION]: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  [ESTADOS.FINALIZADO]: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  [ESTADOS.ENTREGADO]: 'bg-slate-500/10 text-slate-300 border-slate-500/20',
};

// Tipos de pieza que se pueden configurar en la receta de un sistema.
export const TIPOS_PIEZA = [
  { valor: 'perfil', etiqueta: 'Perfil / corte de aluminio' },
  { valor: 'vidrio', etiqueta: 'Vidrio / espejo' },
  { valor: 'accesorio', etiqueta: 'Accesorio / herraje' },
  { valor: 'empaque', etiqueta: 'Empaque / sellante' },
];

// Cómo se calcula el largo de corte de una pieza a partir de las medidas totales.
// Las fórmulas avanzadas de una línea se guardan en `formula_config`:
//   { base, restarCm, dividir, referencia, angulo, ladoAngulo }
// Ejemplos:
//   jamba 50/20     -> { base: 'alto',  restarCm: 1.3, angulo: 5, ladoAngulo: 'sillar' }
//   horizontal 50/20 -> { base: 'ancho', restarCm: 2.8, dividir: 2 }
//   barra toallera  -> { base: 'referencia', referencia: 'PV17 ancho', restarCm: 9 }
export const FORMULAS_CORTE = [
  { valor: 'fijo', etiqueta: 'Cantidad fija (sin corte)' },
  { valor: 'ancho', etiqueta: 'Ancho total' },
  { valor: 'alto', etiqueta: 'Alto total' },
  { valor: 'ancho_mitad', etiqueta: 'Ancho total ÷ 2 (una hoja)' },
  { valor: 'alto_mitad', etiqueta: 'Alto total ÷ 2' },
  { valor: 'perimetro', etiqueta: 'Perímetro (2 ancho total + 2 alto total)' },
  { valor: 'referencia', etiqueta: 'Medida de otra pieza (referencia)' },
];

// Colores que se pueden usar para identificar un retal en producción.
export const COLORES_RETAL = [...COLORES_PERFIL, 'Sin definir'];

export const TIPOS_SISTEMA = [
  'corrediza',
  'batiente',
  'fijo',
  'division',
  'espejo',
  'pvc',
  'acrilico',
  'proyecto_especial',
];

export const ESTADOS_HERRAMIENTA = [
  'Disponible',
  'Asignada',
  'En uso',
  'Mantenimiento',
  'Perdida',
  'Dañada',
];

export const CATEGORIAS_HERRAMIENTA = [
  'Herramienta de corte',
  'Herramienta de medición',
  'Herramienta eléctrica',
  'Herramienta de mano',
  'Equipo de seguridad',
  'Insumo / consumible',
];

export const CATEGORIAS_INVENTARIO_PRODUCCION = [
  'Insumos de producción',
  'Consumibles de taller',
  'Empaques y sellantes',
  'Accesorios de ensamble',
  'Vidrio y retales',
  'Herramienta menor',
  'Seguridad industrial',
];

const BYTE_WINDOWS_1252 = {
  '€': 0x80,
  '‚': 0x82,
  'ƒ': 0x83,
  '„': 0x84,
  '…': 0x85,
  '†': 0x86,
  '‡': 0x87,
  'ˆ': 0x88,
  '‰': 0x89,
  Š: 0x8a,
  '‹': 0x8b,
  Œ: 0x8c,
  Ž: 0x8e,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '•': 0x95,
  '–': 0x96,
  '—': 0x97,
  '˜': 0x98,
  '™': 0x99,
  š: 0x9a,
  '›': 0x9b,
  œ: 0x9c,
  ž: 0x9e,
  Ÿ: 0x9f,
};

export function rolLegible(rol) {
  return String(rol || '').replace(/Ã(.)/g, (secuencia, caracter) => {
    const byte = BYTE_WINDOWS_1252[caracter] ?? caracter.charCodeAt(0);
    if (byte < 0x80 || byte > 0xbf) return secuencia;
    return String.fromCodePoint(0xc0 + (byte & 0x3f));
  });
}

// Normaliza tildes, mayúsculas y roles que quedaron guardados con codificación incorrecta.
const normalizar = (rol) =>
  rolLegible(rol)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

// Permisos derivados del organigrama del taller.
export function permisosDe(rol) {
  const r = normalizar(rol);
  const esAdministrativo = r === normalizar(ROLES.ADMINISTRATIVO);
  const esContador = r === normalizar(ROLES.CONTADOR);
  const esRepresentanteLegal = r === normalizar(ROLES.REPRESENTANTE_LEGAL);
  const esAdmin =
    esRepresentanteLegal
    || (
      !esAdministrativo
      && !esContador
      && (r.includes('admin') || r.includes('gerencia') || r.includes('super'))
    );
  const rolSinSeparadores = r.replace(/[\s_-]/g, '');
  const esSuperAdmin = ['superadmin', 'superadministrador'].includes(rolSinSeparadores);
  const esJefe = r.includes('jefe');
  const esVidriero = r.includes('vidriero');
  // Vidriero tiene flujo propio (vidrio/medidas/despacho); no hereda producción completa.
  const esProduccion = r.includes('produccion') || r.includes('taller');
  const esInstalador = r.includes('instalador');
  const esBodega = r.includes('bodega') || r.includes('bodeguero') || r.includes('almacen');
  // Representante Legal: consulta y aprueba acciones/estadísticas; no edita maestros.
  const soloLecturaMaestros = esRepresentanteLegal;
  const soloLectura = false;

  return {
    rol,
    esAdmin,
    esAdministrativo,
    esContador,
    esRepresentanteLegal,
    esSuperAdmin,
    esJefe,
    esProduccion,
    esVidriero,
    esInstalador,
    esBodega,
    // Consulta amplia; las ediciones de maestros quedan bloqueadas abajo.
    soloLectura,
    soloLecturaMaestros,
    // Gestión de personal, salarios y borrado de registros
    puedeAdministrar: esAdmin && !soloLecturaMaestros,
    puedeGestionarPersonal: (esAdmin || esAdministrativo) && !soloLecturaMaestros,
    puedeVerEmpleados: esAdmin || esAdministrativo || esJefe,
    puedeVerContabilidad: esAdmin || esContador,
    // Acceso a órdenes: administración, jefatura, producción, vidriero, instalación, bodega y consulta administrativa
    puedeVerOrdenes: esAdmin || esJefe || esProduccion || esVidriero || esInstalador || esBodega || esAdministrativo,
    // Clientes: administración, jefatura y área administrativa
    puedeVerClientes: esAdmin || esJefe || esAdministrativo,
    puedeEditarClientes:
      ((esAdmin && !esRepresentanteLegal) || esJefe || esAdministrativo),
    // Asignación directa de visitas y aprobación de medición
    puedeAsignarMediciones: (esAdmin || esJefe),
    puedeGestionarMediciones: (esAdmin || esJefe || esInstalador),
    // Flujo de taller: aceptar, medir vidrios y terminar
    puedeGestionarProduccion: (esAdmin || esJefe || esProduccion),
    // Ver dashboard y métricas globales
    puedeVerDashboard: esAdmin || esJefe,
    // Ver inventario
    puedeVerInventario: esAdmin || esJefe || esBodega,
    // Crear / editar inventario y recetas
    puedeEditarInventario: (esAdmin || esJefe || esBodega) && !soloLecturaMaestros,
    // Ver y editar sistemas de trabajo
    puedeVerSistemas: esAdmin || esJefe || esProduccion || esInstalador || esVidriero,
    // Calcular cortes de una medida sin crear una orden
    puedeCalcularDespiece: esAdmin || esJefe || esProduccion,
    // Crear / modificar sistemas y sus recetas: solo super admin y jefe de taller
    puedeEditarSistemas: (esSuperAdmin || esJefe),
    // Aprobar cotizaciones / acciones
    puedeAprobar: (esAdmin || esJefe),
    // Marcar terminado en taller
    puedeProducir: (esAdmin || esJefe || esProduccion),
    // Tomar y medir órdenes
    puedeInstalar: esInstalador,
    // Crear órdenes nuevas
    puedeCrearOrden: (esAdmin || esJefe) && !soloLecturaMaestros,
    // Enviar medidas tomadas en terreno
    puedeMedir: (esAdmin || esJefe || esInstalador),
    // Enviar una orden a producción (aprobación del jefe)
    puedeEnviarProduccion: (esAdmin || esJefe),
    // Aceptar el trabajo y mover el estado dentro del taller
    puedeAceptarProduccion: (esAdmin || esJefe || esProduccion),
    puedeEnviarVidrios: (esAdmin || esJefe || esProduccion || esVidriero),
    // Vidriero: medidas de vidrio y despacho
    puedeGestionarVidrios: (esAdmin || esJefe || esProduccion || esVidriero),
    puedeTerminarProduccion: (esAdmin || esJefe || esProduccion),
    // Herramientas: el jefe/admin asigna; producción/instalación/bodega/vidriero consulta y firma checklists
    puedeVerHerramientas: esAdmin || esJefe || esProduccion || esInstalador || esBodega || esVidriero,
    puedeAsignarHerramientas: (esAdmin || esJefe) && !soloLecturaMaestros,
    puedeUsarChecklists: (esProduccion || esInstalador || esAdmin || esJefe || esVidriero) && !soloLecturaMaestros,
    // Inventario propio de producción (la bodega también lo consulta y ajusta)
    puedeVerProduccion: esAdmin || esJefe || esProduccion || esBodega,
    // Administración, jefatura y producción pueden descargar/imprimir la orden de producción
    puedeDescargarOrdenProduccion: esAdmin || esJefe || esProduccion || esVidriero,
    puedeInventarioProduccion: (esAdmin || esJefe || esProduccion || esBodega) && !soloLecturaMaestros,
    // Permisos de consulta para área administrativa (cartera/órdenes)
    puedeVerCartera: esAdmin || esAdministrativo || esContador,
  };
}

// Categoría de rol equivalente a la función SQL public.categoria_rol().
// Se usa para filtrar notificaciones por grupo.
export function categoriaRol(rol) {
  const r = normalizar(rol);
  if (r === normalizar(ROLES.ADMINISTRATIVO)) return 'administrativo';
  if (r === normalizar(ROLES.CONTADOR)) return 'contador';
  if (r === normalizar(ROLES.REPRESENTANTE_LEGAL)) return 'admin';
  if (r.includes('admin') || r.includes('gerencia') || r.includes('super')) return 'admin';
  if (r.includes('jefe')) return 'jefe';
  if (r.includes('vidriero')) return 'produccion';
  if (r.includes('produccion') || r.includes('taller')) return 'produccion';
  if (r.includes('instalador')) return 'instalador';
  if (r.includes('bodega') || r.includes('bodeguero') || r.includes('almacen')) return 'bodega';
  return 'otro';
}

// Vista inicial según el rol
export function vistaInicial(rol) {
  const p = permisosDe(rol);
  if (p.esAdministrativo) return 'ordenes';
  if (p.esContador) return 'conta-resumen';
  if (p.esBodega) return 'inventario';
  if (p.esVidriero && !p.esAdmin && !p.esJefe) return 'ordenes';
  if (p.esInstalador) return 'ordenes';
  if (p.esProduccion && !p.esAdmin) return 'ordenes';
  return 'dashboard';
}
