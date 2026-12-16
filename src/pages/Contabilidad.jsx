import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  FileSpreadsheet,
  FileText,
  Landmark,
  ReceiptText,
  Scale,
  Wallet,
} from 'lucide-react';

import { supabase } from '../lib/supabase';
import { formatCOP } from '../lib/format';
import Toast from '../components/Toast';
import useConfirm from '../hooks/useConfirm';
import useToast from '../hooks/useToast';

const INPUT =
  'w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs text-white focus:border-blue-500 focus:outline-none';
const TIPOS_PAGO = ['Efectivo', 'Transferencia', 'Tarjeta', 'Cheque', 'Otro'];

function hoyISO() {
  const fecha = new Date();
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

function fechaInicioMes() {
  return `${hoyISO().slice(0, 7)}-01`;
}

function movimientoVacio() {
  return {
    fecha: hoyISO(),
    tipo: 'Ingreso',
    categoria: '',
    concepto: '',
    tercero: '',
    numero_documento: '',
    medio_pago: 'Transferencia',
    monto: '',
    cuenta_bancaria_id: '',
    observaciones: '',
  };
}

function cuentaTerceroVacia() {
  return {
    tipo: 'Por cobrar',
    tercero: '',
    numero_documento: '',
    fecha_emision: hoyISO(),
    fecha_vencimiento: hoyISO(),
    monto_total: '',
    monto_pagado: '0',
    observaciones: '',
  };
}

function cuentaBancariaVacia() {
  return {
    nombre: '',
    banco: '',
    tipo_cuenta: 'Ahorros',
    ultimos_digitos: '',
    saldo_inicial: '0',
    fecha_saldo: hoyISO(),
    activo: true,
  };
}

function movimientoBancarioVacio() {
  return {
    cuenta_bancaria_id: '',
    fecha: hoyISO(),
    tipo: 'Ingreso',
    concepto: '',
    referencia: '',
    monto: '',
    movimiento_financiero_id: '',
  };
}

function obligacionVacia() {
  return {
    tipo_impuesto: '',
    periodo: '',
    fecha_vencimiento: hoyISO(),
    base_gravable: '0',
    valor: '',
    valor_pagado: '0',
    observaciones: '',
  };
}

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

function monto(valor) {
  const resultado = Number(valor || 0);
  if (!Number.isFinite(resultado) || resultado < 0) {
    throw new Error('Los valores monetarios deben ser iguales o mayores que cero.');
  }
  return resultado;
}

function saldoPendiente(total, pagado) {
  return Math.max(0, Number(total || 0) - Number(pagado || 0));
}

function estadoCuenta(total, pagado, vencimiento) {
  const saldo = saldoPendiente(total, pagado);
  if (saldo === 0) return 'Pagado';
  if (vencimiento < hoyISO()) return 'Vencido';
  return Number(pagado || 0) > 0 ? 'Parcial' : 'Pendiente';
}

function nombreSeguroArchivo(nombre) {
  return String(nombre || 'empresa')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'empresa';
}

function csv(valor) {
  const texto = String(valor ?? '');
  const seguro = typeof valor === 'string' && /^[=+\-@\t\r]/.test(texto)
    ? `'${texto}`
    : texto;
  return `"${seguro.replace(/"/g, '""')}"`;
}

function descargarCSV(nombre, filas) {
  const contenido = `\uFEFF${filas.map((fila) => fila.map(csv).join(';')).join('\r\n')}`;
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

const TABLAS = [
  { id: 'resumen', etiqueta: 'Resumen', Icono: Scale },
  { id: 'movimientos', etiqueta: 'Ingresos y gastos', Icono: Banknote },
  { id: 'cartera', etiqueta: 'Facturas y cartera', Icono: FileText },
  { id: 'bancos', etiqueta: 'Bancos', Icono: Landmark },
  { id: 'impuestos', etiqueta: 'Impuestos', Icono: ReceiptText },
  { id: 'nomina', etiqueta: 'Nómina (consulta)', Icono: Wallet },
];

export default function Contabilidad({ perfil, seccionInicial = 'resumen', ocultarMenu = false, soloLectura = false }) {
  const [seccion, setSeccion] = useState(seccionInicial);
  const [desde, setDesde] = useState(fechaInicioMes);
  const [hasta, setHasta] = useState(hoyISO);
  const [empresa, setEmpresa] = useState(null);
  const [empleados, setEmpleados] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [cuentasTerceros, setCuentasTerceros] = useState([]);
  const [cuentasBancarias, setCuentasBancarias] = useState([]);
  const [movimientosBancarios, setMovimientosBancarios] = useState([]);
  const [obligaciones, setObligaciones] = useState([]);
  const [nominas, setNominas] = useState([]);
  const [movimiento, setMovimiento] = useState(movimientoVacio);
  const [cuentaTercero, setCuentaTercero] = useState(cuentaTerceroVacia);
  const [cuentaBancaria, setCuentaBancaria] = useState(cuentaBancariaVacia);
  const [movimientoBancario, setMovimientoBancario] = useState(movimientoBancarioVacio);
  const [obligacion, setObligacion] = useState(obligacionVacia);
  const [editandoMovimiento, setEditandoMovimiento] = useState(null);
  const [editandoCuentaTercero, setEditandoCuentaTercero] = useState(null);
  const [editandoCuentaBancaria, setEditandoCuentaBancaria] = useState(null);
  const [editandoMovimientoBancario, setEditandoMovimientoBancario] = useState(null);
  const [editandoObligacion, setEditandoObligacion] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [exportandoExcel, setExportandoExcel] = useState(false);
  const [error, setError] = useState('');
  const [errorEmpresa, setErrorEmpresa] = useState('');
  const [recarga, setRecarga] = useState(0);

  const { alerta, mostrar, cerrar } = useToast();
  const confirmar = useConfirm();
  const empleadosPorId = useMemo(
    () => new Map(empleados.map((empleado) => [empleado.usuario_id, empleado])),
    [empleados],
  );
  const movimientosDelPeriodo = useMemo(
    () => movimientos.filter((fila) => fila.fecha >= desde && fila.fecha <= hasta),
    [desde, hasta, movimientos],
  );
  const nominasDelPeriodo = useMemo(
    () => nominas.filter((fila) => fila.periodo_inicio >= desde && fila.periodo_inicio <= hasta),
    [desde, hasta, nominas],
  );
  const totalIngresos = movimientosDelPeriodo
    .filter((fila) => fila.tipo === 'Ingreso')
    .reduce((total, fila) => total + Number(fila.monto || 0), 0);
  const totalGastos = movimientosDelPeriodo
    .filter((fila) => fila.tipo === 'Gasto')
    .reduce((total, fila) => total + Number(fila.monto || 0), 0);
  const saldoPorCobrar = cuentasTerceros
    .filter((fila) => fila.tipo === 'Por cobrar')
    .reduce((total, fila) => total + saldoPendiente(fila.monto_total, fila.monto_pagado), 0);
  const saldoPorPagar = cuentasTerceros
    .filter((fila) => fila.tipo === 'Por pagar')
    .reduce((total, fila) => total + saldoPendiente(fila.monto_total, fila.monto_pagado), 0);
  const impuestosPendientes = obligaciones
    .reduce((total, fila) => total + saldoPendiente(fila.valor, fila.valor_pagado), 0);
  const saldoBancos = cuentasBancarias.reduce((total, cuenta) => {
    const movimientosCuenta = movimientosBancarios.filter(
      (fila) => fila.cuenta_bancaria_id === cuenta.id && fila.fecha >= cuenta.fecha_saldo,
    );
    const saldo = movimientosCuenta.reduce(
      (actual, fila) => actual + (fila.tipo === 'Ingreso' ? 1 : -1) * Number(fila.monto || 0),
      Number(cuenta.saldo_inicial || 0),
    );
    return total + saldo;
  }, 0);
  const resumenPorCategoria = useMemo(() => {
    const agrupado = new Map();
    movimientosDelPeriodo.forEach((fila) => {
      const actual = agrupado.get(fila.categoria) || { ingresos: 0, gastos: 0 };
      if (fila.tipo === 'Ingreso') actual.ingresos += Number(fila.monto || 0);
      else actual.gastos += Number(fila.monto || 0);
      agrupado.set(fila.categoria, actual);
    });
    return [...agrupado.entries()].sort(([a], [b]) => a.localeCompare(b, 'es'));
  }, [movimientosDelPeriodo]);

  useEffect(() => {
    let activo = true;

    (async () => {
      try {
        const [
          respuestaEmpleados,
          respuestaNomina,
          respuestaMovimientos,
          respuestaCartera,
          respuestaCuentas,
          respuestaBanco,
          respuestaImpuestos,
          respuestaEmpresa,
        ] = await Promise.all([
          supabase.rpc('listar_empleados_contabilidad'),
          supabase.from('registros_nomina').select('*').order('periodo_inicio', { ascending: false }).limit(500),
          supabase.from('movimientos_financieros').select('*').order('fecha', { ascending: false }).limit(1000),
          supabase.from('cuentas_terceros').select('*').order('fecha_vencimiento', { ascending: true }).limit(1000),
          supabase.from('cuentas_bancarias').select('*').order('nombre', { ascending: true }).limit(200),
          supabase.from('movimientos_bancarios').select('*').order('fecha', { ascending: false }).limit(1000),
          supabase.from('obligaciones_tributarias').select('*').order('fecha_vencimiento', { ascending: true }).limit(500),
          supabase
            .from('empresa_config')
            .select('nombre_comercial,nit,digito_verificacion,razon_social')
            .eq('id', 1)
            .maybeSingle(),
        ]);
        const respuestaConError = [
          respuestaEmpleados,
          respuestaNomina,
          respuestaMovimientos,
          respuestaCartera,
          respuestaCuentas,
          respuestaBanco,
          respuestaImpuestos,
        ].find((respuesta) => respuesta.error);
        if (respuestaConError) throw respuestaConError.error;
        if (!activo) return;

        setEmpleados(respuestaEmpleados.data || []);
        setNominas(respuestaNomina.data || []);
        setMovimientos(respuestaMovimientos.data || []);
        setCuentasTerceros(respuestaCartera.data || []);
        setCuentasBancarias(respuestaCuentas.data || []);
        setMovimientosBancarios(respuestaBanco.data || []);
        setObligaciones(respuestaImpuestos.data || []);
        if (respuestaEmpresa.error) {
          setEmpresa(null);
          setErrorEmpresa(respuestaEmpresa.error.message);
        } else if (!respuestaEmpresa.data) {
          setEmpresa(null);
          setErrorEmpresa('No hay datos de empresa configurados.');
        } else {
          setEmpresa(respuestaEmpresa.data);
          setErrorEmpresa('');
        }
        setError('');
      } catch (errorCarga) {
        if (!activo) return;
        const mensaje = errorCarga.message || 'No se pudo cargar la información contable.';
        setError(
          /listar_empleados_contabilidad|movimientos_financieros|cuentas_terceros|cuentas_bancarias|movimientos_bancarios|obligaciones_tributarias/i.test(mensaje)
            ? `${mensaje} — Falta aplicar la migración 026_modulo_contabilidad.sql en Supabase.`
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

  const guardarTabla = async (tabla, datos, id) => {
    const consulta = id
      ? supabase.from(tabla).update(datos).eq('id', id)
      : supabase.from(tabla).insert(datos);
    const { error: errorGuardar } = await consulta;
    if (errorGuardar) throw errorGuardar;
    setRecarga((valor) => valor + 1);
  };

  const guardarMovimiento = async (evento) => {
    evento.preventDefault();
    if (soloLectura) {
      setError('Tu rol tiene acceso de solo lectura en contabilidad.');
      return;
    }
    setGuardando(true);
    try {
      if (!movimiento.categoria.trim() || !movimiento.concepto.trim()) {
        throw new Error('Completa la categoría y el concepto.');
      }
      const datos = {
        fecha: movimiento.fecha,
        tipo: movimiento.tipo,
        categoria: movimiento.categoria.trim(),
        concepto: movimiento.concepto.trim(),
        tercero: movimiento.tercero.trim() || null,
        numero_documento: movimiento.numero_documento.trim() || null,
        medio_pago: movimiento.medio_pago,
        monto: monto(movimiento.monto),
        cuenta_bancaria_id: movimiento.cuenta_bancaria_id || null,
        observaciones: movimiento.observaciones.trim() || null,
      };
      if (datos.monto <= 0) throw new Error('El monto debe ser mayor que cero.');
      await guardarTabla('movimientos_financieros', datos, editandoMovimiento);
      setMovimiento(movimientoVacio());
      setEditandoMovimiento(null);
      mostrar('Movimiento guardado', 'El registro financiero quedó guardado.', 'exito');
    } catch (errorGuardar) {
      mostrar('No se pudo guardar', errorGuardar.message || 'Revisa los datos.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const guardarCuentaTercero = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    try {
      if (!cuentaTercero.tercero.trim() || !cuentaTercero.numero_documento.trim()) {
        throw new Error('Completa el cliente/proveedor y el número de documento.');
      }
      const total = monto(cuentaTercero.monto_total);
      const pagado = monto(cuentaTercero.monto_pagado);
      if (total <= 0 || pagado > total) {
        throw new Error('El total debe ser mayor que cero y el monto pagado no puede superarlo.');
      }
      if (cuentaTercero.fecha_vencimiento < cuentaTercero.fecha_emision) {
        throw new Error('El vencimiento no puede ser anterior a la fecha de emisión.');
      }
      const datos = {
        tipo: cuentaTercero.tipo,
        tercero: cuentaTercero.tercero.trim(),
        numero_documento: cuentaTercero.numero_documento.trim(),
        fecha_emision: cuentaTercero.fecha_emision,
        fecha_vencimiento: cuentaTercero.fecha_vencimiento,
        monto_total: total,
        monto_pagado: pagado,
        observaciones: cuentaTercero.observaciones.trim() || null,
      };
      await guardarTabla('cuentas_terceros', datos, editandoCuentaTercero);
      setCuentaTercero(cuentaTerceroVacia());
      setEditandoCuentaTercero(null);
      mostrar('Documento guardado', 'La cuenta por cobrar/pagar quedó registrada.', 'exito');
    } catch (errorGuardar) {
      mostrar('No se pudo guardar', errorGuardar.message || 'Revisa los datos.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const guardarCuentaBancaria = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    try {
      if (!cuentaBancaria.nombre.trim() || !cuentaBancaria.banco.trim()) {
        throw new Error('Completa el nombre de la cuenta y el banco.');
      }
      const datos = {
        tipo_cuenta: cuentaBancaria.tipo_cuenta,
        nombre: cuentaBancaria.nombre.trim(),
        banco: cuentaBancaria.banco.trim(),
        ultimos_digitos: cuentaBancaria.ultimos_digitos.trim() || null,
        saldo_inicial: monto(cuentaBancaria.saldo_inicial),
        fecha_saldo: cuentaBancaria.fecha_saldo,
        activo: cuentaBancaria.activo,
      };
      await guardarTabla('cuentas_bancarias', datos, editandoCuentaBancaria);
      setCuentaBancaria(cuentaBancariaVacia());
      setEditandoCuentaBancaria(null);
      mostrar('Cuenta guardada', 'La cuenta bancaria quedó guardada.', 'exito');
    } catch (errorGuardar) {
      mostrar('No se pudo guardar', errorGuardar.message || 'Revisa los datos.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const movimientosConciliables = useMemo(() => {
    const yaConciliados = new Set(
      movimientosBancarios
        .filter((fila) => fila.id !== editandoMovimientoBancario && fila.movimiento_financiero_id)
        .map((fila) => fila.movimiento_financiero_id),
    );
    return movimientos.filter((fila) => (
      !yaConciliados.has(fila.id)
      && fila.tipo === movimientoBancario.tipo
      && Number(fila.monto) === Number(movimientoBancario.monto)
      && (!fila.cuenta_bancaria_id || fila.cuenta_bancaria_id === movimientoBancario.cuenta_bancaria_id)
    ));
  }, [editandoMovimientoBancario, movimientoBancario.cuenta_bancaria_id, movimientoBancario.monto, movimientoBancario.tipo, movimientos, movimientosBancarios]);

  const guardarMovimientoBancario = async (evento) => {
    evento.preventDefault();
    if (soloLectura) {
      setError('Tu rol tiene acceso de solo lectura en contabilidad.');
      return;
    }
    setGuardando(true);
    try {
      if (!movimientoBancario.cuenta_bancaria_id || !movimientoBancario.concepto.trim()) {
        throw new Error('Selecciona una cuenta y escribe el concepto del movimiento.');
      }
      const valor = monto(movimientoBancario.monto);
      if (valor <= 0) throw new Error('El monto debe ser mayor que cero.');
      if (movimientoBancario.movimiento_financiero_id && !movimientosConciliables.some(
        (fila) => fila.id === movimientoBancario.movimiento_financiero_id,
      )) {
        throw new Error('El movimiento financiero debe coincidir en tipo, cuenta y monto para conciliar.');
      }
      const datos = {
        cuenta_bancaria_id: movimientoBancario.cuenta_bancaria_id,
        fecha: movimientoBancario.fecha,
        tipo: movimientoBancario.tipo,
        concepto: movimientoBancario.concepto.trim(),
        referencia: movimientoBancario.referencia.trim() || null,
        monto: valor,
        movimiento_financiero_id: movimientoBancario.movimiento_financiero_id || null,
      };
      await guardarTabla('movimientos_bancarios', datos, editandoMovimientoBancario);
      setMovimientoBancario(movimientoBancarioVacio());
      setEditandoMovimientoBancario(null);
      mostrar('Movimiento bancario guardado', 'El movimiento quedó registrado.', 'exito');
    } catch (errorGuardar) {
      mostrar('No se pudo guardar', errorGuardar.message || 'Revisa los datos.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const guardarObligacion = async (evento) => {
    evento.preventDefault();
    if (soloLectura) {
      setError('Tu rol tiene acceso de solo lectura en contabilidad.');
      return;
    }
    setGuardando(true);
    try {
      if (!obligacion.tipo_impuesto.trim() || !obligacion.periodo.trim()) {
        throw new Error('Escribe el impuesto y su período.');
      }
      const valor = monto(obligacion.valor);
      const pagado = monto(obligacion.valor_pagado);
      if (pagado > valor) throw new Error('El valor pagado no puede superar el valor registrado.');
      const datos = {
        tipo_impuesto: obligacion.tipo_impuesto.trim(),
        periodo: obligacion.periodo.trim(),
        fecha_vencimiento: obligacion.fecha_vencimiento,
        base_gravable: monto(obligacion.base_gravable),
        valor,
        valor_pagado: pagado,
        observaciones: obligacion.observaciones.trim() || null,
      };
      await guardarTabla('obligaciones_tributarias', datos, editandoObligacion);
      setObligacion(obligacionVacia());
      setEditandoObligacion(null);
      mostrar('Obligación registrada', 'El valor manual quedó guardado; no se calcularon tarifas.', 'exito');
    } catch (errorGuardar) {
      mostrar('No se pudo guardar', errorGuardar.message || 'Revisa los datos.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = async (tabla, id, etiqueta) => {
    const confirmado = await confirmar({
      titulo: `Eliminar ${etiqueta}`,
      mensaje: `¿Quieres eliminar este registro de ${etiqueta}?`,
      confirmarTexto: 'Eliminar',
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

  const editarMovimiento = (fila) => {
    setMovimiento({
      ...fila,
      monto: String(fila.monto),
      cuenta_bancaria_id: fila.cuenta_bancaria_id || '',
      tercero: fila.tercero || '',
      numero_documento: fila.numero_documento || '',
      observaciones: fila.observaciones || '',
    });
    setEditandoMovimiento(fila.id);
  };

  const editarCuentaTercero = (fila) => {
    setCuentaTercero({
      ...fila,
      monto_total: String(fila.monto_total),
      monto_pagado: String(fila.monto_pagado),
      observaciones: fila.observaciones || '',
    });
    setEditandoCuentaTercero(fila.id);
  };

  const editarCuentaBancaria = (fila) => {
    setCuentaBancaria({
      ...fila,
      saldo_inicial: String(fila.saldo_inicial),
      ultimos_digitos: fila.ultimos_digitos || '',
    });
    setEditandoCuentaBancaria(fila.id);
  };

  const editarMovimientoBancario = (fila) => {
    setMovimientoBancario({
      ...fila,
      referencia: fila.referencia || '',
      monto: String(fila.monto),
      movimiento_financiero_id: fila.movimiento_financiero_id || '',
    });
    setEditandoMovimientoBancario(fila.id);
  };

  const editarObligacion = (fila) => {
    setObligacion({
      ...fila,
      base_gravable: String(fila.base_gravable),
      valor: String(fila.valor),
      valor_pagado: String(fila.valor_pagado),
      observaciones: fila.observaciones || '',
    });
    setEditandoObligacion(fila.id);
  };

  const cambiarEstadoCuenta = async (fila) => {
    const { error: errorCambio } = await supabase
      .from('cuentas_bancarias')
      .update({ activo: !fila.activo })
      .eq('id', fila.id);
    if (errorCambio) {
      mostrar('No se pudo actualizar la cuenta', errorCambio.message, 'error');
      return;
    }
    setRecarga((valor) => valor + 1);
  };

  const exportarInforme = () => {
    const saldoCartera = (tipo) => cuentasTerceros
      .filter((fila) => fila.tipo === tipo)
      .reduce((total, fila) => total + saldoPendiente(fila.monto_total, fila.monto_pagado), 0);
    const nominaTotal = nominasDelPeriodo.reduce(
      (total, fila) => total + Number(fila.valor_pagado || 0),
      0,
    );
    const nombreEmpresa = empresa?.nombre_comercial || 'Empresa';
    const nombreArchivo = nombreSeguroArchivo(nombreEmpresa);
    const nombreLegal = empresa?.razon_social || nombreEmpresa;
    const nit = empresa?.nit
      ? `${empresa.nit}${empresa.digito_verificacion ? `-${empresa.digito_verificacion}` : ''}`
      : '';
    const generadoEn = new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date());

    const filas = [
      ['INFORME CONTABLE DE GESTIÓN'],
      ['Empresa', nombreLegal],
      ['Nombre comercial', nombreEmpresa],
      ['NIT', nit],
      ['Período analizado', `${desde} a ${hasta}`],
      ['Generado', generadoEn],
      ['Corte de cartera, bancos e impuestos', generadoEn],
      ['Generado por', perfil?.nombre_completo || 'Usuario del sistema'],
      ['Moneda', 'COP'],
      ['Alcance', 'Ingresos, gastos y nómina corresponden al período seleccionado. Cartera, bancos e impuestos incluyen los registros existentes al corte de generación.'],
      [],
      ['RESUMEN EJECUTIVO'],
      ['Indicador', 'Valor COP'],
      ['Ingresos del período', totalIngresos],
      ['Gastos del período', totalGastos],
      ['Resultado neto del período', totalIngresos - totalGastos],
      ['Saldo por cobrar', saldoCartera('Por cobrar')],
      ['Saldo por pagar', saldoCartera('Por pagar')],
      ['Impuestos pendientes', impuestosPendientes],
      ['Saldo según cuentas bancarias', saldoBancos],
      ['Nómina pagada en el período', nominaTotal],
      [],
      ['01. INGRESOS Y GASTOS DEL PERÍODO'],
      ['Fecha', 'Tipo', 'Categoría', 'Concepto', 'Cliente / proveedor', 'Documento', 'Medio de pago', 'Cuenta bancaria', 'Monto COP'],
      ...movimientosDelPeriodo.map((fila) => [
        fila.fecha,
        fila.tipo,
        fila.categoria,
        fila.concepto,
        fila.tercero,
        fila.numero_documento,
        fila.medio_pago,
        cuentasBancarias.find((cuenta) => cuenta.id === fila.cuenta_bancaria_id)?.nombre || '',
        fila.monto,
      ]),
      ['TOTAL INGRESOS', '', '', '', '', '', '', '', totalIngresos],
      ['TOTAL GASTOS', '', '', '', '', '', '', '', totalGastos],
      ['RESULTADO NETO', '', '', '', '', '', '', '', totalIngresos - totalGastos],
      [],
      ['02. RESULTADO POR CATEGORÍA'],
      ['Categoría', 'Ingresos COP', 'Gastos COP', 'Resultado COP'],
      ...resumenPorCategoria.map(([categoria, valores]) => [
        categoria,
        valores.ingresos,
        valores.gastos,
        valores.ingresos - valores.gastos,
      ]),
      [],
      ['03. CUENTAS POR COBRAR Y PAGAR (SALDOS AL CORTE)'],
      ['Tipo', 'Cliente / proveedor', 'Documento', 'Fecha de emisión', 'Vencimiento', 'Total COP', 'Pagado COP', 'Saldo COP', 'Estado'],
      ...cuentasTerceros.map((fila) => [
        fila.tipo,
        fila.tercero,
        fila.numero_documento,
        fila.fecha_emision,
        fila.fecha_vencimiento,
        fila.monto_total,
        fila.monto_pagado,
        saldoPendiente(fila.monto_total, fila.monto_pagado),
        estadoCuenta(fila.monto_total, fila.monto_pagado, fila.fecha_vencimiento),
      ]),
      ['TOTAL POR COBRAR', '', '', '', '', '', '', saldoCartera('Por cobrar'), ''],
      ['TOTAL POR PAGAR', '', '', '', '', '', '', saldoCartera('Por pagar'), ''],
      [],
      ['04. CUENTAS BANCARIAS Y CONCILIACIÓN (SALDOS AL CORTE)'],
      ['Cuenta', 'Banco', 'Tipo', 'Últimos dígitos', 'Fecha saldo inicial', 'Saldo inicial COP', 'Ingresos COP', 'Gastos COP', 'Saldo calculado COP', 'Estado'],
      ...cuentasBancarias.map((cuenta) => {
        const filasCuenta = movimientosBancarios.filter(
          (fila) => fila.cuenta_bancaria_id === cuenta.id && fila.fecha >= cuenta.fecha_saldo,
        );
        const ingresos = filasCuenta
          .filter((fila) => fila.tipo === 'Ingreso')
          .reduce((total, fila) => total + Number(fila.monto || 0), 0);
        const gastos = filasCuenta
          .filter((fila) => fila.tipo === 'Gasto')
          .reduce((total, fila) => total + Number(fila.monto || 0), 0);
        return [
          cuenta.nombre,
          cuenta.banco,
          cuenta.tipo_cuenta,
          cuenta.ultimos_digitos || '',
          cuenta.fecha_saldo,
          Number(cuenta.saldo_inicial || 0),
          ingresos,
          gastos,
          Number(cuenta.saldo_inicial || 0) + ingresos - gastos,
          cuenta.activo ? 'Activa' : 'Inactiva',
        ];
      }),
      [],
      ['RESUMEN DE CONCILIACIÓN'],
      ['Estado', 'Cantidad de movimientos'],
      ['Conciliados', movimientosBancarios.filter((fila) => fila.movimiento_financiero_id).length],
      ['Pendientes', movimientosBancarios.filter((fila) => !fila.movimiento_financiero_id).length],
      [],
      ['05. OBLIGACIONES TRIBUTARIAS AL CORTE (VALORES REGISTRADOS MANUALMENTE)'],
      ['Impuesto', 'Período', 'Vencimiento', 'Base gravable COP', 'Valor COP', 'Pagado COP', 'Saldo COP', 'Estado', 'Observaciones'],
      ...obligaciones.map((fila) => [
        fila.tipo_impuesto,
        fila.periodo,
        fila.fecha_vencimiento,
        fila.base_gravable,
        fila.valor,
        fila.valor_pagado,
        saldoPendiente(fila.valor, fila.valor_pagado),
        estadoCuenta(fila.valor, fila.valor_pagado, fila.fecha_vencimiento),
        fila.observaciones || '',
      ]),
      ['TOTAL OBLIGACIONES', '', '', '', obligaciones.reduce((total, fila) => total + Number(fila.valor || 0), 0), obligaciones.reduce((total, fila) => total + Number(fila.valor_pagado || 0), 0), impuestosPendientes, '', ''],
      [],
      ['06. NÓMINA (CONSULTA)'],
      ['Período', 'Trabajador', 'Salario base COP', 'Horas extra', 'Valor horas extra COP', 'Bonificaciones COP', 'Salud COP', 'Pensión COP', 'Otros descuentos COP', 'Descuento extra COP', 'Fecha de pago', 'Total pagado COP', 'Observaciones'],
      ...nominasDelPeriodo.map((fila) => [
        `${fila.periodo_inicio} a ${fila.periodo_fin}`,
        empleadosPorId.get(fila.usuario_id)?.nombre_completo || 'Empleado',
        Number(fila.salario_base || 0),
        Number(fila.horas_extra || 0),
        Number(fila.valor_horas_extra || 0),
        Number(fila.bonificaciones || 0),
        Number(fila.descuento_salud || 0),
        Number(fila.descuento_pension || 0),
        Number(fila.otros_descuentos || 0),
        Number(fila.descuento_extra || 0),
        fila.fecha_pago || '',
        fila.valor_pagado,
        fila.observaciones || '',
      ]),
      ['TOTAL NÓMINA PAGADA', '', '', '', '', '', '', '', '', '', '', nominaTotal, ''],
      [],
      ['Nota', 'Reporte informativo de gestión. Los valores tributarios son manuales y requieren validación profesional antes de usarse como soporte oficial.'],
    ];
    descargarCSV(`informe-contable-${nombreArchivo}-${desde}-${hasta}.csv`, filas);
  };

  const exportarExcel = async () => {
    setExportandoExcel(true);
    try {
      const nombreEmpresa = empresa?.nombre_comercial || 'Empresa';
      const fechaGeneracion = new Date();
      const generadoEn = new Intl.DateTimeFormat('es-CO', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(fechaGeneracion);
      const sumatoriaImpuestos = obligaciones.reduce(
        (total, fila) => total + Number(fila.valor || 0),
        0,
      );
      const sumatoriaImpuestosPagados = obligaciones.reduce(
        (total, fila) => total + Number(fila.valor_pagado || 0),
        0,
      );
      const totalNomina = nominasDelPeriodo.reduce(
        (total, fila) => total + Number(fila.valor_pagado || 0),
        0,
      );
      const datosInforme = {
        nombreLegal: empresa?.razon_social || nombreEmpresa,
        nombreComercial: nombreEmpresa,
        nit: empresa?.nit
          ? `${empresa.nit}${empresa.digito_verificacion ? `-${empresa.digito_verificacion}` : ''}`
          : '',
        desde,
        hasta,
        generadoEn,
        generadoPor: perfil?.nombre_completo || 'Usuario del sistema',
        nombreArchivo: `informe-contable-${nombreSeguroArchivo(nombreEmpresa)}-${desde}-${hasta}.xlsx`,
        totalIngresos,
        totalGastos,
        resultadoNeto: totalIngresos - totalGastos,
        saldoPorCobrar,
        saldoPorPagar,
        saldoBancos,
        impuestosTotal: sumatoriaImpuestos,
        impuestosPagados: sumatoriaImpuestosPagados,
        impuestosPendientes,
        nominaTotal: totalNomina,
        indicadores: [
          { etiqueta: 'Ingresos del período', valor: totalIngresos },
          { etiqueta: 'Gastos del período', valor: totalGastos },
          { etiqueta: 'Resultado neto del período', valor: totalIngresos - totalGastos },
          { etiqueta: 'Saldo por cobrar al corte', valor: saldoPorCobrar },
          { etiqueta: 'Saldo por pagar al corte', valor: saldoPorPagar },
          { etiqueta: 'Impuestos pendientes al corte', valor: impuestosPendientes },
          { etiqueta: 'Saldo calculado de bancos', valor: saldoBancos },
          { etiqueta: 'Nómina pagada en el período', valor: totalNomina },
        ],
        categorias: resumenPorCategoria.map(([categoria, valores]) => ({
          categoria,
          ingresos: valores.ingresos,
          gastos: valores.gastos,
          resultado: valores.ingresos - valores.gastos,
        })),
        movimientos: movimientosDelPeriodo.map((fila) => ({
          fecha: fila.fecha,
          tipo: fila.tipo,
          categoria: fila.categoria,
          concepto: fila.concepto,
          tercero: fila.tercero || '',
          documento: fila.numero_documento || '',
          medioPago: fila.medio_pago,
          cuenta: cuentasBancarias.find((cuenta) => cuenta.id === fila.cuenta_bancaria_id)?.nombre || '',
          monto: Number(fila.monto || 0),
        })),
        cartera: cuentasTerceros.map((fila) => ({
          tipo: fila.tipo,
          tercero: fila.tercero,
          documento: fila.numero_documento,
          fechaEmision: fila.fecha_emision,
          fechaVencimiento: fila.fecha_vencimiento,
          total: Number(fila.monto_total || 0),
          pagado: Number(fila.monto_pagado || 0),
          saldo: saldoPendiente(fila.monto_total, fila.monto_pagado),
          estado: estadoCuenta(fila.monto_total, fila.monto_pagado, fila.fecha_vencimiento),
        })),
        bancos: cuentasBancarias.map((cuenta) => {
          const filasCuenta = movimientosBancarios.filter(
            (fila) => fila.cuenta_bancaria_id === cuenta.id && fila.fecha >= cuenta.fecha_saldo,
          );
          const ingresos = filasCuenta
            .filter((fila) => fila.tipo === 'Ingreso')
            .reduce((total, fila) => total + Number(fila.monto || 0), 0);
          const gastos = filasCuenta
            .filter((fila) => fila.tipo === 'Gasto')
            .reduce((total, fila) => total + Number(fila.monto || 0), 0);
          const saldoInicial = Number(cuenta.saldo_inicial || 0);
          return {
            cuenta: cuenta.nombre,
            banco: cuenta.banco,
            tipo: cuenta.tipo_cuenta,
            ultimosDigitos: cuenta.ultimos_digitos || '',
            fechaSaldo: cuenta.fecha_saldo,
            saldoInicial,
            ingresos,
            gastos,
            saldo: saldoInicial + ingresos - gastos,
            estado: cuenta.activo ? 'Activa' : 'Inactiva',
          };
        }),
        conciliacion: movimientosBancarios.map((fila) => {
          const movimientoAsociado = movimientos.find(
            (movimientoFila) => movimientoFila.id === fila.movimiento_financiero_id,
          );
          return {
            fecha: fila.fecha,
            cuenta: cuentasBancarias.find((cuenta) => cuenta.id === fila.cuenta_bancaria_id)?.nombre || '',
            tipo: fila.tipo,
            concepto: fila.concepto,
            referencia: fila.referencia || '',
            monto: Number(fila.monto || 0),
            estado: fila.movimiento_financiero_id ? 'Conciliado' : 'Pendiente',
            movimientoAsociado: movimientoAsociado
              ? `${movimientoAsociado.fecha} · ${movimientoAsociado.tipo} · ${movimientoAsociado.concepto}`
              : '',
          };
        }),
        impuestos: obligaciones.map((fila) => ({
          impuesto: fila.tipo_impuesto,
          periodo: fila.periodo,
          vencimiento: fila.fecha_vencimiento,
          base: Number(fila.base_gravable || 0),
          valor: Number(fila.valor || 0),
          pagado: Number(fila.valor_pagado || 0),
          saldo: saldoPendiente(fila.valor, fila.valor_pagado),
          estado: estadoCuenta(fila.valor, fila.valor_pagado, fila.fecha_vencimiento),
          observaciones: fila.observaciones || '',
        })),
        nomina: nominasDelPeriodo.map((fila) => ({
          periodo: `${fila.periodo_inicio} a ${fila.periodo_fin}`,
          trabajador: empleadosPorId.get(fila.usuario_id)?.nombre_completo || 'Empleado',
          salarioBase: Number(fila.salario_base || 0),
          horasExtra: Number(fila.horas_extra || 0),
          valorHorasExtra: Number(fila.valor_horas_extra || 0),
          bonificaciones: Number(fila.bonificaciones || 0),
          salud: Number(fila.descuento_salud || 0),
          pension: Number(fila.descuento_pension || 0),
          otrosDescuentos: Number(fila.otros_descuentos || 0),
          descuentoExtra: Number(fila.descuento_extra || 0),
          fechaPago: fila.fecha_pago || '',
          totalPagado: Number(fila.valor_pagado || 0),
          observaciones: fila.observaciones || '',
        })),
      };

      const { descargarInformeContableExcel } = await import('../lib/informeContableExcel');
      await descargarInformeContableExcel(datosInforme);
      mostrar('Informe Excel descargado', 'El archivo incluye hojas separadas y formato listo para revisar o imprimir.', 'exito');
    } catch (errorExportacion) {
      mostrar(
        'No se pudo generar el Excel',
        errorExportacion.message || 'Intenta nuevamente o descarga el CSV.',
        'error',
      );
    } finally {
      setExportandoExcel(false);
    }
  };

  if (cargando) {
    return <div className="py-24 text-center text-sm text-slate-400">Cargando contabilidad...</div>;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-12">
      <Toast alerta={alerta} onClose={cerrar} />

      <header className="rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-black text-white">Contabilidad</h1>
            <p className="mt-1 text-xs text-slate-400">
              {empresa?.nombre_comercial || 'Registros financieros, cartera, bancos, impuestos e informes.'}
              {empresa?.nit ? ` · NIT ${empresa.nit}${empresa.digito_verificacion ? `-${empresa.digito_verificacion}` : ''}` : ''}
            </p>
            <p className="mt-2 text-[10px] text-slate-500">
              Los valores tributarios se registran manualmente. Este módulo no calcula impuestos ni reemplaza la revisión del contador responsable.
            </p>
          </div>
          {perfil?.nombre_completo && <p className="text-xs text-slate-500">Sesión: {perfil.nombre_completo}</p>}
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-200">
          {error}
        </div>
      )}
      {errorEmpresa && (
        <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          No se pudieron cargar los datos de empresa: {errorEmpresa}
        </div>
      )}

      {!ocultarMenu && (
        <nav className="flex flex-wrap gap-2" aria-label="Secciones de contabilidad">
          {TABLAS.map(({ id, etiqueta, Icono }) => (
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
      )}

      {seccion === 'resumen' && (
        <section className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Campo etiqueta="Desde">
              <input type="date" value={desde} onChange={(evento) => setDesde(evento.target.value)} className={INPUT} />
            </Campo>
            <Campo etiqueta="Hasta">
              <input type="date" value={hasta} onChange={(evento) => setHasta(evento.target.value)} className={INPUT} />
            </Campo>
            <div className="flex items-end sm:col-span-2">
              <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={exportarExcel}
                  disabled={exportandoExcel}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-500 disabled:cursor-wait disabled:opacity-60 sm:w-auto"
                >
                  <FileSpreadsheet size={15} />
                  {exportandoExcel ? 'Preparando Excel...' : 'Descargar informe Excel'}
                </button>
                <button
                  type="button"
                  onClick={exportarInforme}
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white sm:w-auto"
                >
                  Descargar CSV sin formato
                </button>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <TarjetaResumen etiqueta="Ingresos registrados" valor={formatCOP(totalIngresos)} />
            <TarjetaResumen etiqueta="Gastos registrados" valor={formatCOP(totalGastos)} />
            <TarjetaResumen etiqueta="Resultado del período" valor={formatCOP(totalIngresos - totalGastos)} />
            <TarjetaResumen etiqueta="Por cobrar" valor={formatCOP(saldoPorCobrar)} />
            <TarjetaResumen etiqueta="Por pagar a terceros" valor={formatCOP(saldoPorPagar)} />
            <TarjetaResumen etiqueta="Impuestos pendientes (valores manuales)" valor={formatCOP(impuestosPendientes)} />
            <TarjetaResumen etiqueta="Saldo según cuentas bancarias" valor={formatCOP(saldoBancos)} />
            <TarjetaResumen etiqueta="Pagos de nómina registrados" valor={formatCOP(nominasDelPeriodo.reduce((total, fila) => total + Number(fila.valor_pagado || 0), 0))} />
          </div>

          <section className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="mb-3 text-sm font-bold text-white">Estado de ingresos y gastos por categoría</h2>
            <p className="mb-3 text-[10px] text-slate-500">
              Resumen de gestión basado en los movimientos registrados; no es un estado financiero certificado.
            </p>
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="text-slate-400">
                <tr className="border-b border-slate-800">
                  <th className="p-3">Categoría</th>
                  <th className="p-3">Ingresos</th>
                  <th className="p-3">Gastos</th>
                  <th className="p-3">Resultado</th>
                </tr>
              </thead>
              <tbody>
                {resumenPorCategoria.map(([categoria, valores]) => (
                  <tr key={categoria} className="border-b border-slate-800/70 text-slate-300">
                    <td className="p-3">{categoria}</td>
                    <td className="p-3">{formatCOP(valores.ingresos)}</td>
                    <td className="p-3">{formatCOP(valores.gastos)}</td>
                    <td className="p-3">{formatCOP(valores.ingresos - valores.gastos)}</td>
                  </tr>
                ))}
                {!resumenPorCategoria.length && (
                  <tr><td colSpan={4} className="p-6 text-center text-slate-500">No hay movimientos en este período.</td></tr>
                )}
              </tbody>
            </table>
          </section>
        </section>
      )}

      {seccion === 'movimientos' && (
        <section className="space-y-5">
          <form onSubmit={guardarMovimiento} className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-sm font-bold text-white">{editandoMovimiento ? 'Editar movimiento' : 'Registrar ingreso o gasto'}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Campo etiqueta="Tipo">
                <select value={movimiento.tipo} onChange={(evento) => setMovimiento({ ...movimiento, tipo: evento.target.value })} className={INPUT}>
                  <option>Ingreso</option><option>Gasto</option>
                </select>
              </Campo>
              <Campo etiqueta="Fecha">
                <input required type="date" value={movimiento.fecha} onChange={(evento) => setMovimiento({ ...movimiento, fecha: evento.target.value })} className={INPUT} />
              </Campo>
              <Campo etiqueta="Categoría">
                <input required value={movimiento.categoria} onChange={(evento) => setMovimiento({ ...movimiento, categoria: evento.target.value })} placeholder="Ej. Venta, arriendo, servicios" className={INPUT} />
              </Campo>
              <Campo etiqueta="Concepto">
                <input required value={movimiento.concepto} onChange={(evento) => setMovimiento({ ...movimiento, concepto: evento.target.value })} className={INPUT} />
              </Campo>
              <Campo etiqueta="Cliente / proveedor">
                <input value={movimiento.tercero} onChange={(evento) => setMovimiento({ ...movimiento, tercero: evento.target.value })} className={INPUT} />
              </Campo>
              <Campo etiqueta="Factura / referencia">
                <input value={movimiento.numero_documento} onChange={(evento) => setMovimiento({ ...movimiento, numero_documento: evento.target.value })} className={INPUT} />
              </Campo>
              <Campo etiqueta="Medio de pago">
                <select value={movimiento.medio_pago} onChange={(evento) => setMovimiento({ ...movimiento, medio_pago: evento.target.value })} className={INPUT}>
                  {TIPOS_PAGO.map((tipo) => <option key={tipo}>{tipo}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Monto (COP)">
                <input required min="1" step="1" type="number" value={movimiento.monto} onChange={(evento) => setMovimiento({ ...movimiento, monto: evento.target.value })} className={INPUT} />
              </Campo>
              <Campo etiqueta="Cuenta bancaria (opcional)">
                <select value={movimiento.cuenta_bancaria_id} onChange={(evento) => setMovimiento({ ...movimiento, cuenta_bancaria_id: evento.target.value })} className={INPUT}>
                  <option value="">Sin asociar</option>
                  {cuentasBancarias.filter((fila) => fila.activo).map((fila) => <option key={fila.id} value={fila.id}>{fila.nombre} · {fila.banco}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Observaciones">
                <input value={movimiento.observaciones} onChange={(evento) => setMovimiento({ ...movimiento, observaciones: evento.target.value })} className={INPUT} />
              </Campo>
            </div>
            <div className="flex gap-2">
              <BotonGuardar guardando={guardando} editando={Boolean(editandoMovimiento)} />
              {editandoMovimiento && <button type="button" onClick={() => { setMovimiento(movimientoVacio()); setEditandoMovimiento(null); }} className="rounded-xl bg-slate-800 px-4 py-2.5 text-xs text-slate-300">Cancelar</button>}
            </div>
          </form>

          <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
            <table className="w-full min-w-[1000px] text-left text-xs">
              <thead className="text-slate-400"><tr className="border-b border-slate-800"><th className="p-3">Fecha</th><th className="p-3">Tipo / categoría</th><th className="p-3">Concepto / tercero</th><th className="p-3">Documento / pago</th><th className="p-3">Cuenta</th><th className="p-3">Monto</th><th className="p-3">Acciones</th></tr></thead>
              <tbody>
                {movimientos.map((fila) => (
                  <tr key={fila.id} className="border-b border-slate-800/70 text-slate-300">
                    <td className="p-3">{fila.fecha}</td><td className="p-3">{fila.tipo}<br />{fila.categoria}</td>
                    <td className="p-3">{fila.concepto}<br />{fila.tercero || '—'}</td>
                    <td className="p-3">{fila.numero_documento || '—'}<br />{fila.medio_pago}</td>
                    <td className="p-3">{cuentasBancarias.find((cuenta) => cuenta.id === fila.cuenta_bancaria_id)?.nombre || '—'}</td>
                    <td className="p-3">{formatCOP(fila.monto)}</td>
                    <td className="p-3"><div className="flex gap-2"><button type="button" onClick={() => editarMovimiento(fila)} className="text-blue-300">Editar</button><button type="button" onClick={() => eliminar('movimientos_financieros', fila.id, 'movimiento')} className="text-red-300">Eliminar</button></div></td>
                  </tr>
                ))}
                {!movimientos.length && <tr><td colSpan={7} className="p-6 text-center text-slate-500">No hay movimientos registrados.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {seccion === 'cartera' && (
        <section className="space-y-5">
          <form onSubmit={guardarCuentaTercero} className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-sm font-bold text-white">{editandoCuentaTercero ? 'Editar factura o cuenta' : 'Registrar cuenta por cobrar o pagar'}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Campo etiqueta="Tipo de cuenta"><select value={cuentaTercero.tipo} onChange={(evento) => setCuentaTercero({ ...cuentaTercero, tipo: evento.target.value })} className={INPUT}><option>Por cobrar</option><option>Por pagar</option></select></Campo>
              <Campo etiqueta="Cliente / proveedor"><input required value={cuentaTercero.tercero} onChange={(evento) => setCuentaTercero({ ...cuentaTercero, tercero: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Número de factura"><input required value={cuentaTercero.numero_documento} onChange={(evento) => setCuentaTercero({ ...cuentaTercero, numero_documento: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Fecha de emisión"><input required type="date" value={cuentaTercero.fecha_emision} onChange={(evento) => setCuentaTercero({ ...cuentaTercero, fecha_emision: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Fecha de vencimiento"><input required type="date" value={cuentaTercero.fecha_vencimiento} onChange={(evento) => setCuentaTercero({ ...cuentaTercero, fecha_vencimiento: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Valor total (COP)"><input required min="1" step="1" type="number" value={cuentaTercero.monto_total} onChange={(evento) => setCuentaTercero({ ...cuentaTercero, monto_total: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Valor pagado (COP)"><input min="0" step="1" type="number" value={cuentaTercero.monto_pagado} onChange={(evento) => setCuentaTercero({ ...cuentaTercero, monto_pagado: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Observaciones"><input value={cuentaTercero.observaciones} onChange={(evento) => setCuentaTercero({ ...cuentaTercero, observaciones: evento.target.value })} className={INPUT} /></Campo>
            </div>
            <div className="flex gap-2"><BotonGuardar guardando={guardando} editando={Boolean(editandoCuentaTercero)} />{editandoCuentaTercero && <button type="button" onClick={() => { setCuentaTercero(cuentaTerceroVacia()); setEditandoCuentaTercero(null); }} className="rounded-xl bg-slate-800 px-4 py-2.5 text-xs text-slate-300">Cancelar</button>}</div>
          </form>

          <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
            <table className="w-full min-w-[950px] text-left text-xs">
              <thead className="text-slate-400"><tr className="border-b border-slate-800"><th className="p-3">Tipo / tercero</th><th className="p-3">Factura / emisión</th><th className="p-3">Vence</th><th className="p-3">Total</th><th className="p-3">Pagado</th><th className="p-3">Saldo / estado</th><th className="p-3">Acciones</th></tr></thead>
              <tbody>
                {cuentasTerceros.map((fila) => (
                  <tr key={fila.id} className="border-b border-slate-800/70 text-slate-300">
                    <td className="p-3">{fila.tipo}<br />{fila.tercero}</td><td className="p-3">{fila.numero_documento}<br />{fila.fecha_emision}</td>
                    <td className="p-3">{fila.fecha_vencimiento}</td><td className="p-3">{formatCOP(fila.monto_total)}</td><td className="p-3">{formatCOP(fila.monto_pagado)}</td>
                    <td className="p-3">{formatCOP(saldoPendiente(fila.monto_total, fila.monto_pagado))}<br />{estadoCuenta(fila.monto_total, fila.monto_pagado, fila.fecha_vencimiento)}</td>
                    <td className="p-3"><div className="flex gap-2"><button type="button" onClick={() => editarCuentaTercero(fila)} className="text-blue-300">Editar</button><button type="button" onClick={() => eliminar('cuentas_terceros', fila.id, 'cuenta')} className="text-red-300">Eliminar</button></div></td>
                  </tr>
                ))}
                {!cuentasTerceros.length && <tr><td colSpan={7} className="p-6 text-center text-slate-500">No hay cuentas por cobrar o pagar.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {seccion === 'bancos' && (
        <section className="space-y-5">
          <form onSubmit={guardarCuentaBancaria} className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-sm font-bold text-white">{editandoCuentaBancaria ? 'Editar cuenta bancaria' : 'Registrar cuenta o caja'}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Campo etiqueta="Nombre de la cuenta"><input required value={cuentaBancaria.nombre} onChange={(evento) => setCuentaBancaria({ ...cuentaBancaria, nombre: evento.target.value })} placeholder="Cuenta principal" className={INPUT} /></Campo>
              <Campo etiqueta="Banco"><input required value={cuentaBancaria.banco} onChange={(evento) => setCuentaBancaria({ ...cuentaBancaria, banco: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Tipo"><select value={cuentaBancaria.tipo_cuenta} onChange={(evento) => setCuentaBancaria({ ...cuentaBancaria, tipo_cuenta: evento.target.value })} className={INPUT}><option>Ahorros</option><option>Corriente</option><option>Efectivo</option><option>Otra</option></select></Campo>
              <Campo etiqueta="Últimos 4 dígitos (opcional)"><input maxLength={4} value={cuentaBancaria.ultimos_digitos} onChange={(evento) => setCuentaBancaria({ ...cuentaBancaria, ultimos_digitos: evento.target.value.replace(/\D/g, '') })} className={INPUT} /></Campo>
              <Campo etiqueta="Saldo inicial"><input min="0" step="1" type="number" value={cuentaBancaria.saldo_inicial} onChange={(evento) => setCuentaBancaria({ ...cuentaBancaria, saldo_inicial: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Fecha del saldo inicial"><input required type="date" value={cuentaBancaria.fecha_saldo} onChange={(evento) => setCuentaBancaria({ ...cuentaBancaria, fecha_saldo: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Estado"><select value={cuentaBancaria.activo ? 'activa' : 'inactiva'} onChange={(evento) => setCuentaBancaria({ ...cuentaBancaria, activo: evento.target.value === 'activa' })} className={INPUT}><option value="activa">Activa</option><option value="inactiva">Inactiva</option></select></Campo>
            </div>
            <div className="flex gap-2"><BotonGuardar guardando={guardando} editando={Boolean(editandoCuentaBancaria)} />{editandoCuentaBancaria && <button type="button" onClick={() => { setCuentaBancaria(cuentaBancariaVacia()); setEditandoCuentaBancaria(null); }} className="rounded-xl bg-slate-800 px-4 py-2.5 text-xs text-slate-300">Cancelar</button>}</div>
          </form>

          <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
            <table className="w-full min-w-[750px] text-left text-xs">
              <thead className="text-slate-400"><tr className="border-b border-slate-800"><th className="p-3">Cuenta</th><th className="p-3">Banco / tipo</th><th className="p-3">Saldo inicial</th><th className="p-3">Saldo calculado</th><th className="p-3">Estado</th><th className="p-3">Acciones</th></tr></thead>
              <tbody>
                {cuentasBancarias.map((cuenta) => {
                  const movimientosCuenta = movimientosBancarios.filter((fila) => fila.cuenta_bancaria_id === cuenta.id && fila.fecha >= cuenta.fecha_saldo);
                  const saldo = movimientosCuenta.reduce((actual, fila) => actual + (fila.tipo === 'Ingreso' ? 1 : -1) * Number(fila.monto || 0), Number(cuenta.saldo_inicial || 0));
                  return (
                    <tr key={cuenta.id} className="border-b border-slate-800/70 text-slate-300">
                      <td className="p-3">{cuenta.nombre}<br />{cuenta.ultimos_digitos ? `•••• ${cuenta.ultimos_digitos}` : ''}</td>
                      <td className="p-3">{cuenta.banco}<br />{cuenta.tipo_cuenta}</td><td className="p-3">{formatCOP(cuenta.saldo_inicial)}</td><td className="p-3">{formatCOP(saldo)}</td><td className="p-3">{cuenta.activo ? 'Activa' : 'Inactiva'}</td>
                      <td className="p-3"><div className="flex gap-2"><button type="button" onClick={() => editarCuentaBancaria(cuenta)} className="text-blue-300">Editar</button><button type="button" onClick={() => cambiarEstadoCuenta(cuenta)} className="text-amber-300">{cuenta.activo ? 'Desactivar' : 'Activar'}</button></div></td>
                    </tr>
                  );
                })}
                {!cuentasBancarias.length && <tr><td colSpan={6} className="p-6 text-center text-slate-500">Registra una cuenta bancaria o caja para comenzar.</td></tr>}
              </tbody>
            </table>
          </div>

          <form onSubmit={guardarMovimientoBancario} className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-sm font-bold text-white">{editandoMovimientoBancario ? 'Editar movimiento de extracto' : 'Registrar movimiento del extracto'}</h2>
            <p className="text-[10px] text-slate-500">Registra los movimientos del extracto y enlázalos con un ingreso o gasto de igual tipo y monto para conciliarlos.</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Campo etiqueta="Cuenta"><select required value={movimientoBancario.cuenta_bancaria_id} onChange={(evento) => setMovimientoBancario({ ...movimientoBancario, cuenta_bancaria_id: evento.target.value })} className={INPUT}><option value="">Selecciona cuenta</option>{cuentasBancarias.filter((fila) => fila.activo).map((fila) => <option key={fila.id} value={fila.id}>{fila.nombre} · {fila.banco}</option>)}</select></Campo>
              <Campo etiqueta="Fecha"><input required type="date" value={movimientoBancario.fecha} onChange={(evento) => setMovimientoBancario({ ...movimientoBancario, fecha: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Tipo"><select value={movimientoBancario.tipo} onChange={(evento) => setMovimientoBancario({ ...movimientoBancario, tipo: evento.target.value, movimiento_financiero_id: '' })} className={INPUT}><option>Ingreso</option><option>Gasto</option></select></Campo>
              <Campo etiqueta="Concepto"><input required value={movimientoBancario.concepto} onChange={(evento) => setMovimientoBancario({ ...movimientoBancario, concepto: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Referencia"><input value={movimientoBancario.referencia} onChange={(evento) => setMovimientoBancario({ ...movimientoBancario, referencia: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Monto (COP)"><input required min="1" step="1" type="number" value={movimientoBancario.monto} onChange={(evento) => setMovimientoBancario({ ...movimientoBancario, monto: evento.target.value, movimiento_financiero_id: '' })} className={INPUT} /></Campo>
              <Campo etiqueta="Conciliar con movimiento">
                <select value={movimientoBancario.movimiento_financiero_id} onChange={(evento) => setMovimientoBancario({ ...movimientoBancario, movimiento_financiero_id: evento.target.value })} className={INPUT}>
                  <option value="">Dejar pendiente</option>
                  {movimientosConciliables.map((fila) => <option key={fila.id} value={fila.id}>{fila.fecha} · {fila.categoria} · {formatCOP(fila.monto)}</option>)}
                </select>
              </Campo>
            </div>
            <div className="flex gap-2"><BotonGuardar guardando={guardando} editando={Boolean(editandoMovimientoBancario)} />{editandoMovimientoBancario && <button type="button" onClick={() => { setMovimientoBancario(movimientoBancarioVacio()); setEditandoMovimientoBancario(null); }} className="rounded-xl bg-slate-800 px-4 py-2.5 text-xs text-slate-300">Cancelar</button>}</div>
          </form>

          <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="text-slate-400"><tr className="border-b border-slate-800"><th className="p-3">Fecha / cuenta</th><th className="p-3">Tipo / concepto</th><th className="p-3">Referencia</th><th className="p-3">Monto</th><th className="p-3">Conciliación</th><th className="p-3">Acciones</th></tr></thead>
              <tbody>
                {movimientosBancarios.map((fila) => (
                  <tr key={fila.id} className="border-b border-slate-800/70 text-slate-300">
                    <td className="p-3">{fila.fecha}<br />{cuentasBancarias.find((cuenta) => cuenta.id === fila.cuenta_bancaria_id)?.nombre || 'Cuenta'}</td><td className="p-3">{fila.tipo}<br />{fila.concepto}</td><td className="p-3">{fila.referencia || '—'}</td><td className="p-3">{formatCOP(fila.monto)}</td><td className="p-3">{fila.movimiento_financiero_id ? 'Conciliado' : 'Pendiente'}</td>
                    <td className="p-3"><div className="flex gap-2"><button type="button" onClick={() => editarMovimientoBancario(fila)} className="text-blue-300">Editar</button><button type="button" onClick={() => eliminar('movimientos_bancarios', fila.id, 'movimiento bancario')} className="text-red-300">Eliminar</button></div></td>
                  </tr>
                ))}
                {!movimientosBancarios.length && <tr><td colSpan={6} className="p-6 text-center text-slate-500">No hay movimientos de extracto registrados.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {seccion === 'impuestos' && (
        <section className="space-y-5">
          <form onSubmit={guardarObligacion} className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-sm font-bold text-white">{editandoObligacion ? 'Editar obligación tributaria' : 'Registrar obligación tributaria'}</h2>
            <p className="text-[10px] text-amber-200">Ingresa manualmente la base y el valor definidos por el contador. No se estiman tarifas, fechas legales ni impuestos automáticamente.</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Campo etiqueta="Impuesto"><input required value={obligacion.tipo_impuesto} onChange={(evento) => setObligacion({ ...obligacion, tipo_impuesto: evento.target.value })} placeholder="IVA, Renta, ICA..." className={INPUT} /></Campo>
              <Campo etiqueta="Período"><input required value={obligacion.periodo} onChange={(evento) => setObligacion({ ...obligacion, periodo: evento.target.value })} placeholder="Ej. 2026-01 o bimestre 1" className={INPUT} /></Campo>
              <Campo etiqueta="Fecha de vencimiento"><input required type="date" value={obligacion.fecha_vencimiento} onChange={(evento) => setObligacion({ ...obligacion, fecha_vencimiento: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Base gravable manual (COP)"><input min="0" step="1" type="number" value={obligacion.base_gravable} onChange={(evento) => setObligacion({ ...obligacion, base_gravable: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Valor del impuesto manual (COP)"><input required min="0" step="1" type="number" value={obligacion.valor} onChange={(evento) => setObligacion({ ...obligacion, valor: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Valor pagado (COP)"><input min="0" step="1" type="number" value={obligacion.valor_pagado} onChange={(evento) => setObligacion({ ...obligacion, valor_pagado: evento.target.value })} className={INPUT} /></Campo>
              <Campo etiqueta="Observaciones"><input value={obligacion.observaciones} onChange={(evento) => setObligacion({ ...obligacion, observaciones: evento.target.value })} className={INPUT} /></Campo>
            </div>
            <div className="flex gap-2"><BotonGuardar guardando={guardando} editando={Boolean(editandoObligacion)} />{editandoObligacion && <button type="button" onClick={() => { setObligacion(obligacionVacia()); setEditandoObligacion(null); }} className="rounded-xl bg-slate-800 px-4 py-2.5 text-xs text-slate-300">Cancelar</button>}</div>
          </form>

          <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
            <table className="w-full min-w-[1000px] text-left text-xs">
              <thead className="text-slate-400"><tr className="border-b border-slate-800"><th className="p-3">Impuesto / período</th><th className="p-3">Vence</th><th className="p-3">Base manual</th><th className="p-3">Valor</th><th className="p-3">Pagado</th><th className="p-3">Saldo / estado</th><th className="p-3">Acciones</th></tr></thead>
              <tbody>
                {obligaciones.map((fila) => (
                  <tr key={fila.id} className="border-b border-slate-800/70 text-slate-300">
                    <td className="p-3">{fila.tipo_impuesto}<br />{fila.periodo}</td><td className="p-3">{fila.fecha_vencimiento}</td><td className="p-3">{formatCOP(fila.base_gravable)}</td><td className="p-3">{formatCOP(fila.valor)}</td><td className="p-3">{formatCOP(fila.valor_pagado)}</td>
                    <td className="p-3">{formatCOP(saldoPendiente(fila.valor, fila.valor_pagado))}<br />{estadoCuenta(fila.valor, fila.valor_pagado, fila.fecha_vencimiento)}</td>
                    <td className="p-3"><div className="flex gap-2"><button type="button" onClick={() => editarObligacion(fila)} className="text-blue-300">Editar</button><button type="button" onClick={() => eliminar('obligaciones_tributarias', fila.id, 'obligación')} className="text-red-300">Eliminar</button></div></td>
                  </tr>
                ))}
                {!obligaciones.length && <tr><td colSpan={7} className="p-6 text-center text-slate-500">No hay obligaciones tributarias registradas.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {seccion === 'nomina' && (
        <section className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900">
          <p className="p-4 text-xs text-slate-400">Consulta de solo lectura. Los cambios de nómina se realizan en Administración de personal.</p>
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="text-slate-400"><tr className="border-b border-slate-800"><th className="p-3">Trabajador</th><th className="p-3">Período</th><th className="p-3">Salario base</th><th className="p-3">Horas extra / valor</th><th className="p-3">Bonos</th><th className="p-3">Total pagado</th></tr></thead>
            <tbody>
              {nominas.map((fila) => (
                <tr key={fila.id} className="border-b border-slate-800/70 text-slate-300">
                  <td className="p-3">{empleadosPorId.get(fila.usuario_id)?.nombre_completo || 'Trabajador'}</td><td className="p-3">{fila.periodo_inicio} – {fila.periodo_fin}<br />Pago: {fila.fecha_pago || 'Pendiente'}</td><td className="p-3">{formatCOP(fila.salario_base)}</td><td className="p-3">{fila.horas_extra} h / {formatCOP(fila.valor_horas_extra)}</td><td className="p-3">{formatCOP(fila.bonificaciones || 0)}</td><td className="p-3">{formatCOP(fila.valor_pagado)}</td>
                </tr>
              ))}
              {!nominas.length && <tr><td colSpan={6} className="p-6 text-center text-slate-500">No hay pagos de nómina registrados.</td></tr>}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

function TarjetaResumen({ etiqueta, valor }) {
  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{etiqueta}</p>
      <p className="mt-2 text-lg font-black text-white">{valor}</p>
    </article>
  );
}
