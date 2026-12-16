import { ROLES, permisosDe } from './constants';

const CASOS_ROL = [
  {
    rol: ROLES.SUPER_ADMIN,
    esperado: {
      esSuperAdmin: true,
      puedeAdministrar: true,
      puedeVerDashboard: true,
      puedeVerInventario: true,
      puedeCalcularDespiece: true,
      puedeEditarSistemas: true,
      puedeTerminarProduccion: true,
      puedeVerOrdenes: true,
      puedeAsignarMediciones: true,
      puedeGestionarProduccion: true,
      puedeDescargarOrdenProduccion: true,
      puedeGestionarMediciones: true,
      puedeCrearOrden: true,
    },
  },
  {
    rol: 'Super Administrador',
    esperado: {
      esSuperAdmin: true,
      esAdministrativo: false,
      puedeAdministrar: true,
      puedeGestionarPersonal: true,
    },
  },
  {
    rol: ROLES.JEFE_TALLER,
    esperado: {
      esSuperAdmin: false,
      puedeAdministrar: false,
      puedeVerDashboard: true,
      puedeVerInventario: true,
      puedeCalcularDespiece: true,
      puedeEditarSistemas: true,
      puedeTerminarProduccion: true,
      puedeVerOrdenes: true,
      puedeAsignarMediciones: true,
      puedeGestionarProduccion: true,
      puedeDescargarOrdenProduccion: true,
      puedeGestionarMediciones: true,
      puedeCrearOrden: true,
      puedeVerEmpleados: true,
      puedeVerClientes: true,
      puedeEditarClientes: true,
    },
  },
  {
    rol: ROLES.PRODUCCION,
    esperado: {
      esSuperAdmin: false,
      puedeAdministrar: false,
      puedeVerDashboard: false,
      puedeCalcularDespiece: true,
      puedeVerSistemas: true,
      puedeAceptarProduccion: true,
      puedeTerminarProduccion: true,
      puedeVerOrdenes: true,
      puedeGestionarProduccion: true,
      puedeDescargarOrdenProduccion: true,
      puedeAsignarMediciones: false,
      puedeCrearOrden: false,
    },
  },
  {
    rol: 'PRODUCCIÃ“N',
    esperado: {
      esProduccion: true,
      puedeVerHerramientas: true,
      puedeUsarChecklists: true,
    },
  },
  {
    rol: ROLES.INSTALADOR,
    esperado: {
      esSuperAdmin: false,
      puedeAdministrar: false,
      puedeVerDashboard: false,
      puedeCalcularDespiece: false,
      puedeVerSistemas: true,
      puedeMedir: true,
      puedeUsarChecklists: true,
      puedeVerOrdenes: true,
      puedeGestionarMediciones: true,
      puedeAsignarMediciones: false,
      puedeDescargarOrdenProduccion: false,
    },
  },
  {
    rol: ROLES.VIDRIERO,
    esperado: {
      esVidriero: true,
      esProduccion: true,
      esSuperAdmin: false,
      puedeAdministrar: false,
      puedeVerDashboard: false,
      puedeEnviarVidrios: true,
      puedeVerProduccion: true,
      puedeCalcularDespiece: true,
      puedeVerInventario: false,
    },
  },
  {
    rol: ROLES.BODEGUERO,
    esperado: {
      esSuperAdmin: false,
      puedeAdministrar: false,
      puedeVerDashboard: false,
      puedeVerInventario: true,
      puedeInventarioProduccion: true,
      puedeVerProduccion: true,
      puedeVerHerramientas: true,
      puedeVerOrdenes: true,
      puedeDescargarOrdenProduccion: false,
    },
  },
  {
    rol: ROLES.ADMINISTRADOR,
    esperado: {
      esAdmin: true,
      esSuperAdmin: false,
      puedeAdministrar: true,
      puedeGestionarPersonal: true,
      puedeVerDashboard: true,
    },
  },
  {
    rol: ROLES.ADMINISTRATIVO,
    esperado: {
      esAdministrativo: true,
      esAdmin: false,
      esSuperAdmin: false,
      puedeAdministrar: false,
      puedeGestionarPersonal: true,
      puedeVerDashboard: false,
      puedeVerClientes: true,
      puedeEditarClientes: true,
    },
  },
  {
    rol: ROLES.CONTADOR,
    esperado: {
      esContador: true,
      esAdmin: false,
      esAdministrativo: false,
      esSuperAdmin: false,
      puedeAdministrar: false,
      puedeGestionarPersonal: false,
      puedeVerContabilidad: true,
      puedeVerDashboard: false,
    },
  },
  {
    rol: ROLES.REPRESENTANTE_LEGAL,
    esperado: {
      esRepresentanteLegal: true,
      esAdmin: true,
      esSuperAdmin: false,
      // Conserva perfil administrativo, pero no ejecuta cambios operativos.
      puedeAdministrar: true,
      puedeGestionarPersonal: true,
      puedeCrearOrden: false,
      puedeAprobar: false,
      puedeGestionarProduccion: false,
      puedeEditarInventario: false,
      puedeAsignarHerramientas: false,
      puedeUsarChecklists: false,
      puedeMedir: false,
      puedeEnviarProduccion: false,
      puedeTerminarProduccion: false,
      puedeEnviarVidrios: false,
      puedeVerContabilidad: true,
      puedeVerDashboard: true,
      puedeVerOrdenes: true,
      puedeEditarSistemas: false,
      soloLectura: true,
      puedeEditarClientes: false,
    },
  },
  {
    rol: 'Jefe de Taller',
    esperado: {
      esSuperAdmin: false,
    },
  },
];

export function ejecutarPruebasPermisos() {
  return CASOS_ROL.flatMap(({ rol, esperado }) => {
    const permisos = permisosDe(rol);
    return Object.entries(esperado).map(([permiso, valorEsperado]) => {
      const obtenido = Boolean(permisos[permiso]);
      return {
        rol,
        permiso,
        esperado: valorEsperado,
        obtenido,
        correcto: obtenido === valorEsperado,
      };
    });
  });
}
