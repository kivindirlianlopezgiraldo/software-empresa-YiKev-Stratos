import { useEffect, useMemo, useState } from 'react';
import { HeartPulse, Shirt, Wallet } from 'lucide-react';

import { supabase } from '../lib/supabase';
import { formatCOP } from '../lib/format';
import { abrirComprobanteNomina } from '../lib/comprobanteNomina';
import Toast from '../components/Toast';
import useConfirm from '../hooks/useConfirm';
import useToast from '../hooks/useToast';
import { permisosDe } from '../lib/constants';

const NOMINA_VACIA = {
  usuario_id: '',
  salario_base: '',
  horas_extra: '0',
  valor_horas_extra: '0',
  bonificaciones: '0',
  descuento_salud: '0',
  descuento_pension: '0',
  otros_descuentos: '0',
  descuento_extra: '0',
  observaciones: '',
};

const INCAPACIDAD_VACIA = {
  usuario_id: '',
  fecha_inicio: '',
  fecha_fin: '',
  tipo: '',
  estado: 'Reportada',
  observaciones: '',
};

const DOTACION_VACIA = {
  usuario_id: '',
  elemento: '',
  talla: '',
  cantidad: '1',
  fecha_entrega: '',
  observaciones: '',
};

const CLASE_INPUT =
  'w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs text-white focus:border-blue-500 focus:outline-none';

function Campo({ etiqueta, children }) {
  return (
    <label className="block space-y-1 text-xs font-semibold text-slate-300">
      {etiqueta}
      {children}
    </label>
  );
}

function BotonGuardar({ guardando, editando }) {
  return (
    <button
      type="submit"
      disabled={guardando}
      className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
    >
      {guardando ? 'Guardando...' : editando ? 'Guardar cambios' : 'Registrar'}
    </button>
  );
}

function numero(valor, campo) {
  const convertido = Number(valor || 0);
  if (!Number.isFinite(convertido) || convertido < 0) {
    throw new Error(`El campo ${campo} debe ser un valor igual o mayor que cero.`);
  }
  return convertido;
}

function campoValor(valor) {
  return valor === null || valor === undefined ? '' : String(valor);
}

function mesActual() {
  const fecha = new Date();
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
}

function fechasQuincena(mes, quincena) {
  const [anio, numeroMes] = mes.split('-').map(Number);
  if (
    !Number.isInteger(anio)
    || anio < 1
    || !Number.isInteger(numeroMes)
    || numeroMes < 1
    || numeroMes > 12
  ) {
    return { inicio: '', fin: '' };
  }
  const ultimoDia = new Date(anio, numeroMes, 0).getDate();
  const diaInicio = quincena === 'primera' ? 1 : 16;
  const diaFin = quincena === 'primera' ? 15 : ultimoDia;
  const fecha = (dia) => `${mes}-${String(dia).padStart(2, '0')}`;

  return { inicio: fecha(diaInicio), fin: fecha(diaFin) };
}

function valorQuincenal(valorMensual, quincena) {
  const mensual = Number(valorMensual || 0);
  const primeraMitad = Math.floor(mensual / 2);
  return quincena === 'primera' ? primeraMitad : mensual - primeraMitad;
}

function calcularValorAPagar(nomina) {
  return (
    Number(nomina.salario_base || 0)
    + Number(nomina.valor_horas_extra || 0)
    + Number(nomina.bonificaciones || 0)
    - Number(nomina.descuento_salud || 0)
    - Number(nomina.descuento_pension || 0)
    - Number(nomina.otros_descuentos || 0)
    - Number(nomina.descuento_extra || 0)
  );
}

export default function AdministracionPersonal({ perfil }) {
  const _p = permisosDe(perfil?.rol);
  const soloLectura = _p.soloLectura || _p.soloLecturaMaestros || !_p.puedeGestionarPersonal;
  const [seccion, setSeccion] = useState('nomina');
  const [empleadoFiltroId, setEmpleadoFiltroId] = useState('todos');
  const [periodoMes, setPeriodoMes] = useState(mesActual);
  const [periodoQuincena, setPeriodoQuincena] = useState(
    () => new Date().getDate() <= 15 ? 'primera' : 'segunda',
  );
  const [empleados, setEmpleados] = useState([]);
  const [empresa, setEmpresa] = useState(null);
  const [empresaCargando, setEmpresaCargando] = useState(true);
  const [errorEmpresa, setErrorEmpresa] = useState('');
  const [nominas, setNominas] = useState([]);
  const [incapacidades, setIncapacidades] = useState([]);
  const [dotaciones, setDotaciones] = useState([]);
  const [nomina, setNomina] = useState(NOMINA_VACIA);
  const [incapacidad, setIncapacidad] = useState(INCAPACIDAD_VACIA);
  const [dotacion, setDotacion] = useState(DOTACION_VACIA);
  const [nominaEditando, setNominaEditando] = useState(null);
  const [incapacidadEditando, setIncapacidadEditando] = useState(null);
  const [dotacionEditando, setDotacionEditando] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);

  const { alerta, mostrar, cerrar } = useToast();
  const confirmar = useConfirm();
  const periodoPago = useMemo(
    () => fechasQuincena(periodoMes, periodoQuincena),
    [periodoMes, periodoQuincena],
  );
  const valorAPagar = useMemo(() => calcularValorAPagar(nomina), [nomina]);
  const empleadosPorId = useMemo(
    () => new Map(empleados.map((empleado) => [empleado.usuario_id, empleado])),
    [empleados],
  );
  const seleccionarEmpleadoNomina = (usuarioId) => {
    const empleado = empleadosPorId.get(usuarioId);
    setNomina((actual) => ({
      ...actual,
      usuario_id: usuarioId,
      salario_base: empleado
        ? String(valorQuincenal(empleado.salario, periodoQuincena))
        : '',
      descuento_salud: String(valorQuincenal(empleado?.descuento_salud_base, periodoQuincena)),
      descuento_pension: String(valorQuincenal(empleado?.descuento_pension_base, periodoQuincena)),
      otros_descuentos: String(valorQuincenal(empleado?.otros_descuentos_base, periodoQuincena)),
      ...(actual.usuario_id === usuarioId ? {} : {
        horas_extra: '0',
        valor_horas_extra: '0',
        bonificaciones: '0',
        descuento_extra: '0',
        observaciones: '',
      }),
    }));
  };
  const cambiarQuincena = (quincena) => {
    setPeriodoQuincena(quincena);
    if (nominaEditando) return;

    const empleado = empleadosPorId.get(nomina.usuario_id);
    if (!empleado) return;
    setNomina((actual) => ({
      ...actual,
      salario_base: String(valorQuincenal(empleado.salario, quincena)),
      descuento_salud: String(valorQuincenal(empleado.descuento_salud_base, quincena)),
      descuento_pension: String(valorQuincenal(empleado.descuento_pension_base, quincena)),
      otros_descuentos: String(valorQuincenal(empleado.otros_descuentos_base, quincena)),
    }));
  };
  const empleadosNomina = useMemo(
    () => empleados.filter(
      (empleado) => empleado.activo !== false || empleado.usuario_id === nomina.usuario_id,
    ),
    [empleados, nomina.usuario_id],
  );
  const nominasFiltradas = useMemo(
    () => empleadoFiltroId === 'todos'
      ? nominas
      : nominas.filter((registro) => registro.usuario_id === empleadoFiltroId),
    [empleadoFiltroId, nominas],
  );
  const incapacidadesFiltradas = useMemo(
    () => empleadoFiltroId === 'todos'
      ? incapacidades
      : incapacidades.filter((registro) => registro.usuario_id === empleadoFiltroId),
    [empleadoFiltroId, incapacidades],
  );
  const dotacionesFiltradas = useMemo(
    () => empleadoFiltroId === 'todos'
      ? dotaciones
      : dotaciones.filter((registro) => registro.usuario_id === empleadoFiltroId),
    [dotaciones, empleadoFiltroId],
  );

  useEffect(() => {
    let activo = true;

    (async () => {
      try {
        const [respuestaEmpleados, respuestaNominas, respuestaIncapacidades, respuestaDotaciones] =
          await Promise.all([
            supabase.rpc('listar_empleados_administracion'),
            supabase
              .from('registros_nomina')
              .select('*')
              .order('periodo_inicio', { ascending: false })
              .limit(200),
            supabase
              .from('incapacidades_personal')
              .select('*')
              .order('fecha_inicio', { ascending: false })
              .limit(200),
            supabase
              .from('dotaciones_personal')
              .select('*')
              .order('fecha_entrega', { ascending: false })
              .limit(200),
          ]);

        const respuestaConError = [
          respuestaEmpleados,
          respuestaNominas,
          respuestaIncapacidades,
          respuestaDotaciones,
        ].find((respuesta) => respuesta.error);
        if (respuestaConError) throw respuestaConError.error;
        if (!activo) return;

        setEmpleados(respuestaEmpleados.data || []);
        setNominas(respuestaNominas.data || []);
        setIncapacidades(respuestaIncapacidades.data || []);
        setDotaciones(respuestaDotaciones.data || []);
        setError('');
      } catch (errorCarga) {
        if (!activo) return;
        const mensaje = errorCarga.message || 'No se pudo cargar la información administrativa.';
        setError(
          /listar_empleados_administracion|registros_nomina|incapacidades_personal|dotaciones_personal/i.test(mensaje)
            ? `${mensaje} — Falta aplicar la migración 021_administracion_personal.sql en Supabase.`
            : mensaje,
        );
      } finally {
        if (activo) setCargando(false);
      }
    })();

    return () => {
      activo = false;
    };
  }, [recarga]);

  useEffect(() => {
    let activo = true;

    (async () => {
      try {
        const { data, error: errorConsulta } = await supabase
          .from('empresa_config')
          .select('nombre_comercial,razon_social,nit,digito_verificacion,direccion,ciudad,departamento_geografico,telefono,celular,email,sitio_web')
          .eq('id', 1)
          .maybeSingle();
        if (errorConsulta) throw errorConsulta;
        if (!data) throw new Error('No hay datos de empresa configurados.');
        if (!activo) return;
        setEmpresa(data);
        setErrorEmpresa('');
      } catch (errorCarga) {
        if (activo) setErrorEmpresa(errorCarga.message || 'No se pudieron cargar los datos de la empresa.');
      } finally {
        if (activo) setEmpresaCargando(false);
      }
    })();

    return () => {
      activo = false;
    };
  }, []);

  const verComprobanteNomina = async (registro) => {
    if (empresaCargando) {
      mostrar('Datos de empresa', 'Espera a que termine de cargar la información de la empresa.', 'error');
      return;
    }
    if (!empresa) {
      mostrar('No se pudo preparar el comprobante', errorEmpresa || 'No están disponibles los datos de la empresa.', 'error');
      return;
    }

    const empleado = empleadosPorId.get(registro.usuario_id);
    if (!empleado) {
      mostrar('No se pudo preparar el comprobante', 'No se encontró la información del trabajador.', 'error');
      return;
    }

    const ventana = window.open('', '_blank', 'width=900,height=760');
    if (!ventana) {
      mostrar('Ventana bloqueada', 'Permite las ventanas emergentes para ver o imprimir el comprobante.', 'error');
      return;
    }
    ventana.document.write('<!doctype html><html lang="es"><meta charset="utf-8"><title>Preparando comprobante</title><body>Preparando comprobante de nómina…</body></html>');

    try {
      const { data, error: errorEmpleado } = await supabase
        .from('perfiles_usuario')
        .select('documento_id,rol,departamento')
        .eq('id', registro.usuario_id)
        .maybeSingle();
      if (errorEmpleado) throw errorEmpleado;
      if (!data) throw new Error('No se encontraron los datos del trabajador.');

      const abierta = abrirComprobanteNomina({
        empresa,
        registro,
        empleado: { ...empleado, ...data },
        ventana,
      });
      if (!abierta) throw new Error('No se pudo abrir la vista previa del comprobante.');
    } catch (errorComprobante) {
      ventana.close();
      mostrar('No se pudo preparar el comprobante', errorComprobante.message || 'Intenta de nuevo.', 'error');
    }
  };

  const guardarNomina = async (evento) => {
    evento.preventDefault();
    if (soloLectura) {
      mostrar('Solo lectura', 'Tu rol puede consultar esta información, pero no modificarla.', 'aviso');
      return;
    }
    setGuardando(true);
    try {
      if (!nomina.usuario_id || !periodoMes) {
        throw new Error('Selecciona el empleado y el período de pago.');
      }
      if (numero(nomina.salario_base, 'salario base quincenal') <= 0) {
        throw new Error('El empleado debe tener un salario base mensual mayor que cero.');
      }

      const valorPagado = calcularValorAPagar(nomina);
      if (!Number.isFinite(valorPagado) || valorPagado < 0) {
        throw new Error('El valor a pagar no puede ser negativo; revisa los descuentos.');
      }

      const datos = {
        usuario_id: nomina.usuario_id,
        periodo_inicio: periodoPago.inicio,
        periodo_fin: periodoPago.fin,
        salario_base: numero(nomina.salario_base, 'salario base quincenal'),
        horas_extra: numero(nomina.horas_extra, 'horas extra'),
        valor_horas_extra: numero(nomina.valor_horas_extra, 'valor de horas extra'),
        bonificaciones: numero(nomina.bonificaciones, 'bonificaciones'),
        descuento_salud: numero(nomina.descuento_salud, 'descuento de salud'),
        descuento_pension: numero(nomina.descuento_pension, 'descuento de pensión'),
        otros_descuentos: numero(nomina.otros_descuentos, 'otros descuentos'),
        descuento_extra: numero(nomina.descuento_extra, 'descuentos extra'),
        valor_pagado: valorPagado,
        fecha_pago: periodoPago.fin,
        observaciones: nomina.observaciones.trim() || null,
      };
      if (nominaEditando) datos.id = nominaEditando;

      const { error: errorGuardado } = await supabase.from('registros_nomina').upsert(datos);
      if (errorGuardado) throw errorGuardado;

      setNomina(NOMINA_VACIA);
      setEmpleadoFiltroId('todos');
      setNominaEditando(null);
      setRecarga((valor) => valor + 1);
      mostrar(
        'Nómina registrada',
        `Valor a pagar: ${formatCOP(valorPagado)}. Puedes abrir la vista previa desde la tabla.`,
        'exito',
      );
    } catch (errorGuardar) {
      const mensaje = errorGuardar.message || 'Revisa los datos e intenta de nuevo.';
      mostrar(
        'No se pudo guardar',
        /bonificaciones|descuento_extra/i.test(mensaje)
          ? `${mensaje} Aplica la migración 025_nomina_quincenal_bonos_descuentos.sql en Supabase.`
          : mensaje,
        'error',
      );
    } finally {
      setGuardando(false);
    }
  };

  const guardarIncapacidad = async (evento) => {
    evento.preventDefault();
    if (soloLectura) {
      mostrar('Solo lectura', 'Tu rol puede consultar esta información, pero no modificarla.', 'aviso');
      return;
    }
    setGuardando(true);
    try {
      if (!incapacidad.usuario_id || !incapacidad.fecha_inicio || !incapacidad.fecha_fin || !incapacidad.tipo.trim()) {
        throw new Error('Completa empleado, fechas y tipo de incapacidad.');
      }
      if (incapacidad.fecha_fin < incapacidad.fecha_inicio) {
        throw new Error('La fecha final no puede ser anterior a la fecha inicial.');
      }

      const datos = {
        usuario_id: incapacidad.usuario_id,
        fecha_inicio: incapacidad.fecha_inicio,
        fecha_fin: incapacidad.fecha_fin,
        tipo: incapacidad.tipo.trim(),
        estado: incapacidad.estado,
        observaciones: incapacidad.observaciones.trim() || null,
      };
      if (incapacidadEditando) datos.id = incapacidadEditando;

      const { error: errorGuardado } = await supabase
        .from('incapacidades_personal')
        .upsert(datos);
      if (errorGuardado) throw errorGuardado;

      setIncapacidad(INCAPACIDAD_VACIA);
      setIncapacidadEditando(null);
      setRecarga((valor) => valor + 1);
      mostrar('Incapacidad registrada', 'El registro quedó guardado.', 'exito');
    } catch (errorGuardar) {
      mostrar('No se pudo guardar', errorGuardar.message || 'Revisa los datos e intenta de nuevo.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const guardarDotacion = async (evento) => {
    evento.preventDefault();
    if (soloLectura) {
      mostrar('Solo lectura', 'Tu rol puede consultar esta información, pero no modificarla.', 'aviso');
      return;
    }
    setGuardando(true);
    try {
      if (!dotacion.usuario_id || !dotacion.elemento.trim() || !dotacion.fecha_entrega) {
        throw new Error('Completa empleado, elemento y fecha de entrega.');
      }

      const cantidad = Number(dotacion.cantidad);
      if (!Number.isInteger(cantidad) || cantidad < 1) {
        throw new Error('La cantidad debe ser un número entero mayor que cero.');
      }

      const datos = {
        usuario_id: dotacion.usuario_id,
        elemento: dotacion.elemento.trim(),
        talla: dotacion.talla.trim() || null,
        cantidad,
        fecha_entrega: dotacion.fecha_entrega,
        observaciones: dotacion.observaciones.trim() || null,
      };
      if (dotacionEditando) datos.id = dotacionEditando;

      const { error: errorGuardado } = await supabase.from('dotaciones_personal').upsert(datos);
      if (errorGuardado) throw errorGuardado;

      setDotacion(DOTACION_VACIA);
      setDotacionEditando(null);
      setRecarga((valor) => valor + 1);
      mostrar('Dotación registrada', 'La entrega quedó guardada.', 'exito');
    } catch (errorGuardar) {
      mostrar('No se pudo guardar', errorGuardar.message || 'Revisa los datos e intenta de nuevo.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const eliminarRegistro = async (tabla, id, titulo, mensaje) => {
    const confirmado = await confirmar({
      titulo,
      mensaje,
      confirmarTexto: 'Eliminar registro',
    });
    if (!confirmado) return;

    const { error: errorBorrado } = await supabase.from(tabla).delete().eq('id', id);
    if (errorBorrado) {
      mostrar('No se pudo eliminar', errorBorrado.message, 'error');
      return;
    }
    setRecarga((valor) => valor + 1);
    mostrar('Registro eliminado', 'El registro fue eliminado correctamente.', 'exito');
  };

  const editarNomina = (registro) => {
    setSeccion('nomina');
    setNominaEditando(registro.id);
    setEmpleadoFiltroId(registro.usuario_id);
    setPeriodoMes(registro.periodo_inicio.slice(0, 7));
    setPeriodoQuincena(Number(registro.periodo_inicio.slice(8, 10)) <= 15 ? 'primera' : 'segunda');
    setNomina({
      usuario_id: registro.usuario_id,
      salario_base: campoValor(registro.salario_base),
      horas_extra: campoValor(registro.horas_extra),
      valor_horas_extra: campoValor(registro.valor_horas_extra),
      bonificaciones: campoValor(registro.bonificaciones ?? 0),
      descuento_salud: campoValor(registro.descuento_salud),
      descuento_pension: campoValor(registro.descuento_pension),
      otros_descuentos: campoValor(registro.otros_descuentos),
      descuento_extra: campoValor(registro.descuento_extra ?? 0),
      observaciones: registro.observaciones || '',
    });
  };

  const editarIncapacidad = (registro) => {
    setSeccion('incapacidades');
    setIncapacidadEditando(registro.id);
    setIncapacidad({
      usuario_id: registro.usuario_id,
      fecha_inicio: registro.fecha_inicio,
      fecha_fin: registro.fecha_fin,
      tipo: registro.tipo,
      estado: registro.estado,
      observaciones: registro.observaciones || '',
    });
  };

  const editarDotacion = (registro) => {
    setSeccion('dotacion');
    setDotacionEditando(registro.id);
    setDotacion({
      usuario_id: registro.usuario_id,
      elemento: registro.elemento,
      talla: registro.talla || '',
      cantidad: String(registro.cantidad),
      fecha_entrega: registro.fecha_entrega,
      observaciones: registro.observaciones || '',
    });
  };

  const cancelarEdicion = () => {
    setNomina(NOMINA_VACIA);
    setEmpleadoFiltroId('todos');
    setIncapacidad(INCAPACIDAD_VACIA);
    setDotacion(DOTACION_VACIA);
    setNominaEditando(null);
    setIncapacidadEditando(null);
    setDotacionEditando(null);
  };

  const nombreEmpleado = (id) => empleadosPorId.get(id)?.nombre_completo || 'Empleado';

  if (cargando) {
    return <div className="py-24 text-center text-sm text-slate-400">Cargando administración de personal...</div>;
  }

  const pestañas = [
    { id: 'nomina', etiqueta: 'Pagos y extras', icono: Wallet },
    { id: 'incapacidades', etiqueta: 'Incapacidades', icono: HeartPulse },
    { id: 'dotacion', etiqueta: 'Dotación', icono: Shirt },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <Toast alerta={alerta} onClose={cerrar} />

      <header className="rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <h1 className="text-xl font-black text-white">Administración de personal</h1>
        <p className="mt-1 text-xs text-slate-400">
          Registra pagos quincenales: el salario y los descuentos base se dividen automáticamente
          en dos; horas extra, bonos y descuentos adicionales se ingresan manualmente.
        </p>
        {perfil?.nombre_completo && (
          <p className="mt-3 text-xs text-slate-500">Sesión: {perfil.nombre_completo}</p>
        )}
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-200">
          {error}
        </div>
      )}
      {errorEmpresa && (
        <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          No se pueden generar comprobantes sin los datos de la empresa: {errorEmpresa}
        </div>
      )}

      <nav className="flex flex-wrap gap-2" aria-label="Secciones de administración de personal">
        {pestañas.map(({ id, etiqueta, icono: Icono }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSeccion(id)}
            aria-current={seccion === id ? 'page' : undefined}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold ${
              seccion === id
                ? 'bg-blue-600 text-white'
                : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
            }`}
          >
            <Icono size={15} /> {etiqueta}
          </button>
        ))}
      </nav>

      <label className="block max-w-md space-y-1 text-xs font-semibold text-slate-300">
        Trabajador (filtra registros y precarga el pago)
        <select
          value={empleadoFiltroId}
          onChange={(evento) => {
            const usuarioId = evento.target.value;
            setEmpleadoFiltroId(usuarioId);
            if (usuarioId !== 'todos') seleccionarEmpleadoNomina(usuarioId);
          }}
          className={CLASE_INPUT}
        >
          <option value="todos">Todos los trabajadores</option>
          {empleados.map((empleado) => (
            <option key={empleado.usuario_id} value={empleado.usuario_id}>
              {empleado.nombre_completo}
            </option>
          ))}
        </select>
      </label>

      {seccion === 'nomina' && (
        <section className="space-y-5">
          <form onSubmit={guardarNomina} className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-sm font-bold text-white">
              {nominaEditando ? 'Editar registro de pago' : 'Registrar pago del período'}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Campo etiqueta="Empleado">
                <select
                  required
                  value={nomina.usuario_id}
                  onChange={(evento) => {
                    const usuarioId = evento.target.value;
                    setEmpleadoFiltroId(usuarioId || 'todos');
                    seleccionarEmpleadoNomina(usuarioId);
                  }}
                  className={CLASE_INPUT}
                >
                  <option value="">Selecciona un empleado</option>
                  {empleadosNomina.map((empleado) => (
                    <option key={empleado.usuario_id} value={empleado.usuario_id}>
                      {empleado.nombre_completo}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Mes de pago">
                <input
                  required
                  type="month"
                  value={periodoMes}
                  onChange={(evento) => setPeriodoMes(evento.target.value)}
                  className={CLASE_INPUT}
                />
              </Campo>
              <Campo etiqueta="Quincena">
                <select
                  value={periodoQuincena}
                  onChange={(evento) => cambiarQuincena(evento.target.value)}
                  className={CLASE_INPUT}
                >
                  <option value="primera">Primera (1 al 15)</option>
                  <option value="segunda">Segunda (16 al fin de mes)</option>
                </select>
              </Campo>
              <Campo etiqueta="Período y fecha de pago">
                <input
                  readOnly
                  value={`${periodoPago.inicio} al ${periodoPago.fin}`}
                  className={CLASE_INPUT}
                />
              </Campo>
              <Campo etiqueta="Salario base quincenal (COP)">
                <input
                  readOnly
                  type="number"
                  value={nomina.salario_base}
                  className={CLASE_INPUT}
                />
              </Campo>
              <Campo etiqueta="Horas extra">
                <input
                  min="0"
                  step="0.01"
                  type="number"
                  value={nomina.horas_extra}
                  onChange={(evento) => setNomina({ ...nomina, horas_extra: evento.target.value })}
                  className={CLASE_INPUT}
                />
              </Campo>
              <Campo etiqueta="Valor horas extra (COP)">
                <input
                  min="0"
                  step="1"
                  type="number"
                  value={nomina.valor_horas_extra}
                  onChange={(evento) => setNomina({ ...nomina, valor_horas_extra: evento.target.value })}
                  className={CLASE_INPUT}
                />
              </Campo>
              <Campo etiqueta="Bonos (COP)">
                <input
                  min="0"
                  step="1"
                  type="number"
                  value={nomina.bonificaciones}
                  onChange={(evento) => setNomina({ ...nomina, bonificaciones: evento.target.value })}
                  className={CLASE_INPUT}
                />
              </Campo>
              <Campo etiqueta="Descuento base de salud (COP)">
                <input readOnly type="number" value={nomina.descuento_salud} className={CLASE_INPUT} />
              </Campo>
              <Campo etiqueta="Descuento base de pensión (COP)">
                <input readOnly type="number" value={nomina.descuento_pension} className={CLASE_INPUT} />
              </Campo>
              <Campo etiqueta="Otros descuentos base (COP)">
                <input readOnly type="number" value={nomina.otros_descuentos} className={CLASE_INPUT} />
              </Campo>
              <Campo etiqueta="Descuentos adicionales (COP)">
                <input
                  min="0"
                  step="1"
                  type="number"
                  value={nomina.descuento_extra}
                  onChange={(evento) => setNomina({ ...nomina, descuento_extra: evento.target.value })}
                  className={CLASE_INPUT}
                />
              </Campo>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 sm:col-span-2 lg:col-span-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Valor a pagar
                </p>
                <p className="mt-1 text-2xl font-black text-white">{formatCOP(valorAPagar)}</p>
                <p className="mt-1 text-[10px] text-slate-400">
                  Salario quincenal + horas extra + bonos − descuentos base − descuentos adicionales
                </p>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <Campo etiqueta="Observaciones">
                  <textarea
                    rows={2}
                    value={nomina.observaciones}
                    onChange={(evento) => setNomina({ ...nomina, observaciones: evento.target.value })}
                    className={`${CLASE_INPUT} resize-y`}
                  />
                </Campo>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <BotonGuardar guardando={guardando} editando={Boolean(nominaEditando)} />
              {nominaEditando && (
                <button type="button" onClick={cancelarEdicion} className="rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-300">
                  Cancelar
                </button>
              )}
            </div>
          </form>

          <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
            <table className="w-full min-w-[1180px] text-left text-xs">
              <thead className="text-slate-400">
                <tr className="border-b border-slate-800">
                  <th className="p-3">Empleado / período</th>
                  <th className="p-3">Salario base</th>
                  <th className="p-3">Extras (h / valor)</th>
                  <th className="p-3">Bonos</th>
                  <th className="p-3">Descuentos base</th>
                  <th className="p-3">Descuentos extra</th>
                  <th className="p-3">Valor a pagar / fecha</th>
                  <th className="p-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {nominasFiltradas.map((registro) => (
                  <tr key={registro.id} className="border-b border-slate-800/70 text-slate-300">
                    <td className="p-3">{nombreEmpleado(registro.usuario_id)}<br />{registro.periodo_inicio} – {registro.periodo_fin}</td>
                    <td className="p-3">{formatCOP(registro.salario_base)}</td>
                    <td className="p-3">{registro.horas_extra} h / {formatCOP(registro.valor_horas_extra)}</td>
                    <td className="p-3">{formatCOP(registro.bonificaciones || 0)}</td>
                    <td className="p-3">
                      Salud: {formatCOP(registro.descuento_salud)}<br />
                      Pensión: {formatCOP(registro.descuento_pension)}<br />
                      Otros: {formatCOP(registro.otros_descuentos)}
                    </td>
                    <td className="p-3">{formatCOP(registro.descuento_extra || 0)}</td>
                    <td className="p-3">{formatCOP(registro.valor_pagado)}<br />{registro.fecha_pago || 'Pendiente'}</td>
                    <td className="p-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={empresaCargando || !empresa}
                          onClick={() => verComprobanteNomina(registro)}
                          title="Ver comprobante, imprimir o guardar como PDF"
                          className="text-emerald-300 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Ver / imprimir
                        </button>
                        <button type="button" onClick={() => editarNomina(registro)} className="text-blue-300 hover:text-blue-200">Editar</button>
                        <button type="button" onClick={() => eliminarRegistro('registros_nomina', registro.id, 'Eliminar pago', '¿Eliminar este registro de pago?')} className="text-red-300 hover:text-red-200">Eliminar</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!nominasFiltradas.length && <tr><td colSpan={8} className="p-6 text-center text-slate-500">No hay pagos registrados para este filtro.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {seccion === 'incapacidades' && (
        <section className="space-y-5">
          <form onSubmit={guardarIncapacidad} className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-sm font-bold text-white">
              {incapacidadEditando ? 'Editar incapacidad' : 'Registrar incapacidad'}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Campo etiqueta="Empleado">
                <select required value={incapacidad.usuario_id} onChange={(evento) => setIncapacidad({ ...incapacidad, usuario_id: evento.target.value })} className={CLASE_INPUT}>
                  <option value="">Selecciona un empleado</option>
                  {empleados.map((empleado) => <option key={empleado.usuario_id} value={empleado.usuario_id}>{empleado.nombre_completo}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Fecha inicial">
                <input required type="date" value={incapacidad.fecha_inicio} onChange={(evento) => setIncapacidad({ ...incapacidad, fecha_inicio: evento.target.value })} className={CLASE_INPUT} />
              </Campo>
              <Campo etiqueta="Fecha final">
                <input required type="date" value={incapacidad.fecha_fin} onChange={(evento) => setIncapacidad({ ...incapacidad, fecha_fin: evento.target.value })} className={CLASE_INPUT} />
              </Campo>
              <Campo etiqueta="Tipo">
                <input required type="text" value={incapacidad.tipo} onChange={(evento) => setIncapacidad({ ...incapacidad, tipo: evento.target.value })} placeholder="Ej. Enfermedad general" className={CLASE_INPUT} />
              </Campo>
              <Campo etiqueta="Estado">
                <select value={incapacidad.estado} onChange={(evento) => setIncapacidad({ ...incapacidad, estado: evento.target.value })} className={CLASE_INPUT}>
                  {['Reportada', 'En revisión', 'Aprobada', 'Rechazada'].map((estado) => <option key={estado}>{estado}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Observaciones">
                <input type="text" value={incapacidad.observaciones} onChange={(evento) => setIncapacidad({ ...incapacidad, observaciones: evento.target.value })} className={CLASE_INPUT} />
              </Campo>
            </div>
            <div className="flex flex-wrap gap-2">
              <BotonGuardar guardando={guardando} editando={Boolean(incapacidadEditando)} />
              {incapacidadEditando && <button type="button" onClick={cancelarEdicion} className="rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-300">Cancelar</button>}
            </div>
          </form>

          <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
            <table className="w-full min-w-[800px] text-left text-xs">
              <thead className="text-slate-400"><tr className="border-b border-slate-800"><th className="p-3">Empleado</th><th className="p-3">Fechas</th><th className="p-3">Tipo / estado</th><th className="p-3">Observaciones</th><th className="p-3">Acciones</th></tr></thead>
              <tbody>
                {incapacidadesFiltradas.map((registro) => (
                  <tr key={registro.id} className="border-b border-slate-800/70 text-slate-300">
                    <td className="p-3">{nombreEmpleado(registro.usuario_id)}</td>
                    <td className="p-3">{registro.fecha_inicio} – {registro.fecha_fin}</td>
                    <td className="p-3">{registro.tipo}<br />{registro.estado}</td>
                    <td className="p-3">{registro.observaciones || '—'}</td>
                    <td className="p-3"><div className="flex gap-2"><button type="button" onClick={() => editarIncapacidad(registro)} className="text-blue-300">Editar</button><button type="button" onClick={() => eliminarRegistro('incapacidades_personal', registro.id, 'Eliminar incapacidad', '¿Eliminar este registro de incapacidad?')} className="text-red-300">Eliminar</button></div></td>
                  </tr>
                ))}
                {!incapacidadesFiltradas.length && <tr><td colSpan={5} className="p-6 text-center text-slate-500">No hay incapacidades registradas para este filtro.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {seccion === 'dotacion' && (
        <section className="space-y-5">
          <form onSubmit={guardarDotacion} className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-sm font-bold text-white">
              {dotacionEditando ? 'Editar entrega' : 'Registrar entrega de dotación'}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Campo etiqueta="Empleado">
                <select required value={dotacion.usuario_id} onChange={(evento) => setDotacion({ ...dotacion, usuario_id: evento.target.value })} className={CLASE_INPUT}>
                  <option value="">Selecciona un empleado</option>
                  {empleados.map((empleado) => <option key={empleado.usuario_id} value={empleado.usuario_id}>{empleado.nombre_completo}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Elemento entregado">
                <input required type="text" value={dotacion.elemento} onChange={(evento) => setDotacion({ ...dotacion, elemento: evento.target.value })} placeholder="Ej. Camisa, botas, casco" className={CLASE_INPUT} />
              </Campo>
              <Campo etiqueta="Talla (opcional)">
                <input type="text" value={dotacion.talla} onChange={(evento) => setDotacion({ ...dotacion, talla: evento.target.value })} className={CLASE_INPUT} />
              </Campo>
              <Campo etiqueta="Cantidad">
                <input required min="1" step="1" type="number" value={dotacion.cantidad} onChange={(evento) => setDotacion({ ...dotacion, cantidad: evento.target.value })} className={CLASE_INPUT} />
              </Campo>
              <Campo etiqueta="Fecha de entrega">
                <input required type="date" value={dotacion.fecha_entrega} onChange={(evento) => setDotacion({ ...dotacion, fecha_entrega: evento.target.value })} className={CLASE_INPUT} />
              </Campo>
              <Campo etiqueta="Observaciones">
                <input type="text" value={dotacion.observaciones} onChange={(evento) => setDotacion({ ...dotacion, observaciones: evento.target.value })} className={CLASE_INPUT} />
              </Campo>
            </div>
            <div className="flex flex-wrap gap-2">
              <BotonGuardar guardando={guardando} editando={Boolean(dotacionEditando)} />
              {dotacionEditando && <button type="button" onClick={cancelarEdicion} className="rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-300">Cancelar</button>}
            </div>
          </form>

          <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="text-slate-400"><tr className="border-b border-slate-800"><th className="p-3">Empleado</th><th className="p-3">Elemento / talla</th><th className="p-3">Cantidad</th><th className="p-3">Fecha</th><th className="p-3">Acciones</th></tr></thead>
              <tbody>
                {dotacionesFiltradas.map((registro) => (
                  <tr key={registro.id} className="border-b border-slate-800/70 text-slate-300">
                    <td className="p-3">{nombreEmpleado(registro.usuario_id)}</td>
                    <td className="p-3">{registro.elemento}<br />{registro.talla || 'Sin talla'}</td>
                    <td className="p-3">{registro.cantidad}</td>
                    <td className="p-3">{registro.fecha_entrega}</td>
                    <td className="p-3"><div className="flex gap-2"><button type="button" onClick={() => editarDotacion(registro)} className="text-blue-300">Editar</button><button type="button" onClick={() => eliminarRegistro('dotaciones_personal', registro.id, 'Eliminar dotación', '¿Eliminar este registro de entrega?')} className="text-red-300">Eliminar</button></div></td>
                  </tr>
                ))}
                {!dotacionesFiltradas.length && <tr><td colSpan={5} className="p-6 text-center text-slate-500">No hay entregas registradas para este filtro.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
