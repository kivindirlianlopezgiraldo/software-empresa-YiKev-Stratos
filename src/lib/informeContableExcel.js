const COLORES = {
  azulOscuro: 'FF10243A',
  azul: 'FF1D4ED8',
  azulClaro: 'FFEAF2FF',
  verdeClaro: 'FFDCFCE7',
  verde: 'FF166534',
  rojoClaro: 'FFFEE2E2',
  rojo: 'FF991B1B',
  ambarClaro: 'FFFEF3C7',
  ambar: 'FF92400E',
  texto: 'FF1E293B',
  textoSuave: 'FF64748B',
  blanco: 'FFFFFFFF',
  borde: 'FFE2E8F0',
  filaAlterna: 'FFF8FAFC',
};

const FORMATO_MONEDA = '"$" #,##0;[Red]-"$" #,##0';
const FORMATO_NUMERO = '#,##0.00';
const FORMATO_FECHA = 'dd/mm/yyyy';

function valorCelda(valor, tipo) {
  if (tipo !== 'date' || !valor) return valor ?? '';
  if (valor instanceof Date) return valor;

  const [anio, mes, dia] = String(valor).slice(0, 10).split('-').map(Number);
  if (!anio || !mes || !dia) return valor;
  return new Date(anio, mes - 1, dia);
}

function aplicarMarco(celda) {
  celda.border = {
    bottom: { style: 'thin', color: { argb: COLORES.borde } },
  };
}

function prepararPagina(hoja, orientacion = 'landscape') {
  hoja.pageSetup = {
    paperSize: 9,
    orientation: orientacion,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.3, right: 0.3, top: 0.55, bottom: 0.55, header: 0.2, footer: 0.2 },
  };
  hoja.headerFooter.oddFooter = '&LYiKev Stratos&C Página &P de &N&RConfidencial';
}

function aplicarTitulo(hoja, columnas, informe, titulo, descripcion) {
  const ancho = columnas.length;
  hoja.mergeCells(1, 1, 1, ancho);
  hoja.mergeCells(2, 1, 2, ancho);
  hoja.mergeCells(3, 1, 3, ancho);
  hoja.mergeCells(4, 1, 4, ancho);

  const tituloCelda = hoja.getCell(1, 1);
  tituloCelda.value = titulo.toUpperCase();
  tituloCelda.font = { name: 'Aptos Display', size: 16, bold: true, color: { argb: COLORES.blanco } };
  tituloCelda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.azulOscuro } };
  tituloCelda.alignment = { vertical: 'middle', horizontal: 'left' };
  hoja.getRow(1).height = 34;

  const empresaCelda = hoja.getCell(2, 1);
  empresaCelda.value = `${informe.nombreLegal}  |  ${informe.nombreComercial}${informe.nit ? `  |  NIT ${informe.nit}` : ''}`;
  empresaCelda.font = { name: 'Aptos', size: 10, bold: true, color: { argb: COLORES.texto } };
  empresaCelda.alignment = { vertical: 'middle' };
  hoja.getRow(2).height = 23;

  const periodoCelda = hoja.getCell(3, 1);
  periodoCelda.value = `Período: ${informe.desde} a ${informe.hasta}  |  Corte: ${informe.generadoEn}`;
  periodoCelda.font = { name: 'Aptos', size: 9, color: { argb: COLORES.textoSuave } };
  periodoCelda.alignment = { vertical: 'middle' };
  hoja.getRow(3).height = 20;

  const descripcionCelda = hoja.getCell(4, 1);
  descripcionCelda.value = descripcion;
  descripcionCelda.font = { name: 'Aptos', size: 9, italic: true, color: { argb: COLORES.textoSuave } };
  descripcionCelda.alignment = { vertical: 'middle', wrapText: true };
  hoja.getRow(4).height = 30;
  hoja.getRow(5).height = 8;
}

function crearHojaTabla(libro, informe, configuracion) {
  const {
    nombre,
    titulo,
    descripcion,
    columnas,
    filas,
    totales = [],
    mensajeVacio = 'No hay registros para mostrar.',
  } = configuracion;
  const hoja = libro.addWorksheet(nombre, { views: [{ state: 'frozen', ySplit: 5 }] });
  hoja.columns = columnas.map(({ clave, ancho }) => ({ key: clave, width: ancho }));
  prepararPagina(hoja);
  aplicarTitulo(hoja, columnas, informe, titulo, descripcion);

  const encabezado = hoja.getRow(5);
  columnas.forEach((columna, indice) => {
    const celda = encabezado.getCell(indice + 1);
    celda.value = columna.titulo;
    celda.font = { name: 'Aptos', size: 10, bold: true, color: { argb: COLORES.blanco } };
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.azul } };
    celda.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    aplicarMarco(celda);
  });
  encabezado.height = 32;

  const filasDatos = filas.length ? filas : [{ [columnas[0].clave]: mensajeVacio }];
  filasDatos.forEach((fila, indiceFila) => {
    const filaHoja = hoja.addRow(columnas.map((columna) => valorCelda(fila[columna.clave], columna.tipo)));
    filaHoja.height = 22;
    filaHoja.eachCell({ includeEmpty: true }, (celda, indiceColumna) => {
      const columna = columnas[indiceColumna - 1];
      celda.font = { name: 'Aptos', size: 10, color: { argb: COLORES.texto } };
      celda.alignment = {
        vertical: 'middle',
        horizontal: columna.tipo === 'currency' || columna.tipo === 'number' ? 'right' : 'left',
        wrapText: true,
      };
      if (indiceFila % 2 === 1) {
        celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.filaAlterna } };
      }
      if (columna.tipo === 'currency') celda.numFmt = FORMATO_MONEDA;
      if (columna.tipo === 'number') celda.numFmt = FORMATO_NUMERO;
      if (columna.tipo === 'date') celda.numFmt = FORMATO_FECHA;
      aplicarMarco(celda);
    });

    const estado = fila.estado;
    const indiceEstado = columnas.findIndex((columna) => columna.clave === 'estado');
    if (indiceEstado >= 0 && estado) {
      const celdaEstado = filaHoja.getCell(indiceEstado + 1);
      if (estado === 'Pagado' || estado === 'Conciliado' || estado === 'Activa') {
        celdaEstado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.verdeClaro } };
        celdaEstado.font = { name: 'Aptos', size: 10, bold: true, color: { argb: COLORES.verde } };
      } else if (estado === 'Vencido') {
        celdaEstado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.rojoClaro } };
        celdaEstado.font = { name: 'Aptos', size: 10, bold: true, color: { argb: COLORES.rojo } };
      } else if (estado === 'Pendiente' || estado === 'Inactiva') {
        celdaEstado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.ambarClaro } };
        celdaEstado.font = { name: 'Aptos', size: 10, bold: true, color: { argb: COLORES.ambar } };
      }
    }
  });

  if (filas.length) {
    hoja.autoFilter = {
      from: { row: 5, column: 1 },
      to: { row: 5 + filas.length, column: columnas.length },
    };
  } else {
    const celdaVacia = hoja.getCell(6, 1);
    celdaVacia.font = { name: 'Aptos', size: 10, italic: true, color: { argb: COLORES.textoSuave } };
  }

  totales.forEach((total) => {
    const filaTotal = hoja.addRow(columnas.map((columna) => valorCelda(total[columna.clave], columna.tipo)));
    filaTotal.height = 24;
    filaTotal.eachCell({ includeEmpty: true }, (celda, indiceColumna) => {
      const columna = columnas[indiceColumna - 1];
      celda.font = { name: 'Aptos', size: 10, bold: true, color: { argb: COLORES.azulOscuro } };
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.azulClaro } };
      celda.alignment = {
        vertical: 'middle',
        horizontal: columna.tipo === 'currency' || columna.tipo === 'number' ? 'right' : 'left',
      };
      if (columna.tipo === 'currency') celda.numFmt = FORMATO_MONEDA;
      if (columna.tipo === 'number') celda.numFmt = FORMATO_NUMERO;
      aplicarMarco(celda);
    });
  });

  return hoja;
}

function crearHojaResumen(libro, informe) {
  const hoja = libro.addWorksheet('Resumen', { views: [{ state: 'frozen', ySplit: 7 }] });
  hoja.columns = [
    { width: 42 },
    { width: 24 },
    { width: 24 },
    { width: 24 },
  ];
  prepararPagina(hoja, 'portrait');

  hoja.mergeCells('A1:D1');
  hoja.getCell('A1').value = informe.nombreComercial.toUpperCase();
  hoja.getCell('A1').font = { name: 'Aptos Display', size: 20, bold: true, color: { argb: COLORES.blanco } };
  hoja.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.azulOscuro } };
  hoja.getCell('A1').alignment = { vertical: 'middle' };
  hoja.getRow(1).height = 40;

  hoja.mergeCells('A2:D2');
  hoja.getCell('A2').value = 'INFORME CONTABLE DE GESTIÓN';
  hoja.getCell('A2').font = { name: 'Aptos', size: 13, bold: true, color: { argb: COLORES.azul } };
  hoja.getRow(2).height = 25;

  hoja.mergeCells('A3:D3');
  hoja.getCell('A3').value = `${informe.nombreLegal}${informe.nit ? `  |  NIT ${informe.nit}` : ''}`;
  hoja.getCell('A3').font = { name: 'Aptos', size: 10, color: { argb: COLORES.texto } };
  hoja.mergeCells('A4:D4');
  hoja.getCell('A4').value = `Período: ${informe.desde} a ${informe.hasta}  |  Generado: ${informe.generadoEn}  |  Preparado por: ${informe.generadoPor}`;
  hoja.getCell('A4').font = { name: 'Aptos', size: 9, color: { argb: COLORES.textoSuave } };
  hoja.getCell('A4').alignment = { wrapText: true };
  hoja.getRow(4).height = 28;

  hoja.mergeCells('A6:B6');
  hoja.getCell('A6').value = 'RESUMEN EJECUTIVO · COP';
  hoja.getCell('A6').font = { name: 'Aptos', size: 11, bold: true, color: { argb: COLORES.blanco } };
  hoja.getCell('A6').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.azul } };
  hoja.getRow(6).height = 24;
  hoja.getRow(7).values = ['Indicador', 'Valor'];

  const filaEncabezado = hoja.getRow(7);
  filaEncabezado.eachCell((celda) => {
    celda.font = { name: 'Aptos', size: 10, bold: true, color: { argb: COLORES.texto } };
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.azulClaro } };
    aplicarMarco(celda);
  });

  informe.indicadores.forEach((indicador, indice) => {
    const fila = hoja.getRow(8 + indice);
    fila.values = [indicador.etiqueta, indicador.valor];
    fila.getCell(2).numFmt = FORMATO_MONEDA;
    fila.height = 22;
    fila.eachCell((celda) => {
      celda.font = { name: 'Aptos', size: 10, color: { argb: COLORES.texto } };
      if (indice % 2 === 1) {
        celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.filaAlterna } };
      }
      aplicarMarco(celda);
    });
    if (indicador.etiqueta.includes('Resultado') && indicador.valor < 0) {
      fila.getCell(2).font = { name: 'Aptos', size: 10, bold: true, color: { argb: COLORES.rojo } };
    }
  });

  const inicioCategorias = 9 + informe.indicadores.length;
  hoja.mergeCells(inicioCategorias, 1, inicioCategorias, 4);
  const tituloCategorias = hoja.getCell(inicioCategorias, 1);
  tituloCategorias.value = 'RESULTADO POR CATEGORÍA';
  tituloCategorias.font = { name: 'Aptos', size: 11, bold: true, color: { argb: COLORES.blanco } };
  tituloCategorias.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.azul } };
  hoja.getRow(inicioCategorias).height = 24;

  const filaCategoriasHeader = hoja.getRow(inicioCategorias + 1);
  filaCategoriasHeader.values = ['Categoría', 'Ingresos', 'Gastos', 'Resultado'];
  filaCategoriasHeader.eachCell((celda) => {
    celda.font = { name: 'Aptos', size: 10, bold: true, color: { argb: COLORES.texto } };
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.azulClaro } };
    aplicarMarco(celda);
  });

  const categorias = informe.categorias.length
    ? informe.categorias
    : [{ categoria: 'Sin movimientos registrados', ingresos: null, gastos: null, resultado: null }];
  categorias.forEach((categoria, indice) => {
    const fila = hoja.getRow(inicioCategorias + 2 + indice);
    fila.values = [categoria.categoria, categoria.ingresos, categoria.gastos, categoria.resultado];
    fila.eachCell((celda, columna) => {
      celda.font = { name: 'Aptos', size: 10, color: { argb: COLORES.texto } };
      if (indice % 2 === 1) {
        celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORES.filaAlterna } };
      }
      if (columna > 1) celda.numFmt = FORMATO_MONEDA;
      aplicarMarco(celda);
    });
  });

  const notaFila = inicioCategorias + 3 + categorias.length;
  hoja.mergeCells(notaFila, 1, notaFila, 4);
  hoja.getCell(notaFila, 1).value = 'Reporte informativo de gestión. Los valores tributarios son manuales y requieren validación profesional antes de usarse como soporte oficial.';
  hoja.getCell(notaFila, 1).font = { name: 'Aptos', size: 9, italic: true, color: { argb: COLORES.textoSuave } };
  hoja.getCell(notaFila, 1).alignment = { wrapText: true, vertical: 'middle' };
  hoja.getRow(notaFila).height = 32;

  prepararPagina(hoja, 'portrait');
  return hoja;
}

export async function descargarInformeContableExcel(informe) {
  const moduloExcel = await import('exceljs');
  const ExcelJS = moduloExcel.default || moduloExcel;
  const libro = new ExcelJS.Workbook();
  libro.creator = informe.generadoPor;
  libro.lastModifiedBy = informe.generadoPor;
  libro.created = new Date();
  libro.modified = new Date();
  libro.subject = `Informe contable ${informe.desde} a ${informe.hasta}`;
  libro.title = `Informe contable - ${informe.nombreComercial}`;
  libro.company = informe.nombreLegal;

  crearHojaResumen(libro, informe);

  crearHojaTabla(libro, informe, {
    nombre: 'Movimientos',
    titulo: 'Ingresos y gastos',
    descripcion: 'Movimientos financieros registrados dentro del período seleccionado. Importes en pesos colombianos.',
    columnas: [
      { clave: 'fecha', titulo: 'Fecha', ancho: 14, tipo: 'date' },
      { clave: 'tipo', titulo: 'Tipo', ancho: 13 },
      { clave: 'categoria', titulo: 'Categoría', ancho: 22 },
      { clave: 'concepto', titulo: 'Concepto', ancho: 34 },
      { clave: 'tercero', titulo: 'Cliente / proveedor', ancho: 26 },
      { clave: 'documento', titulo: 'Documento', ancho: 20 },
      { clave: 'medioPago', titulo: 'Medio de pago', ancho: 18 },
      { clave: 'cuenta', titulo: 'Cuenta bancaria', ancho: 24 },
      { clave: 'monto', titulo: 'Monto COP', ancho: 18, tipo: 'currency' },
    ],
    filas: informe.movimientos,
    totales: [
      { concepto: 'TOTAL INGRESOS', monto: informe.totalIngresos },
      { concepto: 'TOTAL GASTOS', monto: informe.totalGastos },
      { concepto: 'RESULTADO NETO', monto: informe.resultadoNeto },
    ],
    mensajeVacio: 'Sin movimientos en el período seleccionado.',
  });

  crearHojaTabla(libro, informe, {
    nombre: 'Cartera',
    titulo: 'Cuentas por cobrar y pagar',
    descripcion: 'Saldos de todas las cuentas registradas al momento de generar este informe.',
    columnas: [
      { clave: 'tipo', titulo: 'Tipo', ancho: 17 },
      { clave: 'tercero', titulo: 'Cliente / proveedor', ancho: 28 },
      { clave: 'documento', titulo: 'Documento', ancho: 20 },
      { clave: 'fechaEmision', titulo: 'Fecha emisión', ancho: 16, tipo: 'date' },
      { clave: 'fechaVencimiento', titulo: 'Vencimiento', ancho: 16, tipo: 'date' },
      { clave: 'total', titulo: 'Total COP', ancho: 18, tipo: 'currency' },
      { clave: 'pagado', titulo: 'Pagado COP', ancho: 18, tipo: 'currency' },
      { clave: 'saldo', titulo: 'Saldo COP', ancho: 18, tipo: 'currency' },
      { clave: 'estado', titulo: 'Estado', ancho: 16 },
    ],
    filas: informe.cartera,
    totales: [
      { tipo: 'TOTAL POR COBRAR', saldo: informe.saldoPorCobrar },
      { tipo: 'TOTAL POR PAGAR', saldo: informe.saldoPorPagar },
    ],
    mensajeVacio: 'No hay cuentas por cobrar o pagar registradas.',
  });

  crearHojaTabla(libro, informe, {
    nombre: 'Bancos',
    titulo: 'Cuentas bancarias',
    descripcion: 'Saldo calculado desde el saldo inicial y los movimientos registrados desde la fecha de apertura.',
    columnas: [
      { clave: 'cuenta', titulo: 'Cuenta', ancho: 24 },
      { clave: 'banco', titulo: 'Banco', ancho: 22 },
      { clave: 'tipo', titulo: 'Tipo', ancho: 16 },
      { clave: 'ultimosDigitos', titulo: 'Últimos dígitos', ancho: 17 },
      { clave: 'fechaSaldo', titulo: 'Fecha saldo inicial', ancho: 20, tipo: 'date' },
      { clave: 'saldoInicial', titulo: 'Saldo inicial COP', ancho: 20, tipo: 'currency' },
      { clave: 'ingresos', titulo: 'Ingresos COP', ancho: 18, tipo: 'currency' },
      { clave: 'gastos', titulo: 'Gastos COP', ancho: 18, tipo: 'currency' },
      { clave: 'saldo', titulo: 'Saldo calculado COP', ancho: 22, tipo: 'currency' },
      { clave: 'estado', titulo: 'Estado', ancho: 14 },
    ],
    filas: informe.bancos,
    totales: [{ cuenta: 'SALDO TOTAL', saldo: informe.saldoBancos }],
    mensajeVacio: 'No hay cuentas bancarias registradas.',
  });

  crearHojaTabla(libro, informe, {
    nombre: 'Conciliación',
    titulo: 'Movimientos y conciliación bancaria',
    descripcion: 'Movimientos de extracto con su estado y, si aplica, el movimiento financiero asociado.',
    columnas: [
      { clave: 'fecha', titulo: 'Fecha', ancho: 14, tipo: 'date' },
      { clave: 'cuenta', titulo: 'Cuenta', ancho: 24 },
      { clave: 'tipo', titulo: 'Tipo', ancho: 13 },
      { clave: 'concepto', titulo: 'Concepto', ancho: 34 },
      { clave: 'referencia', titulo: 'Referencia', ancho: 20 },
      { clave: 'monto', titulo: 'Monto COP', ancho: 18, tipo: 'currency' },
      { clave: 'estado', titulo: 'Estado', ancho: 18 },
      { clave: 'movimientoAsociado', titulo: 'Movimiento asociado', ancho: 36 },
    ],
    filas: informe.conciliacion,
    mensajeVacio: 'No hay movimientos de extracto registrados.',
  });

  crearHojaTabla(libro, informe, {
    nombre: 'Impuestos',
    titulo: 'Obligaciones tributarias',
    descripcion: 'Valores ingresados manualmente. Verifique vencimientos y montos con el contador responsable.',
    columnas: [
      { clave: 'impuesto', titulo: 'Impuesto', ancho: 22 },
      { clave: 'periodo', titulo: 'Período', ancho: 18 },
      { clave: 'vencimiento', titulo: 'Vencimiento', ancho: 16, tipo: 'date' },
      { clave: 'base', titulo: 'Base gravable COP', ancho: 20, tipo: 'currency' },
      { clave: 'valor', titulo: 'Valor COP', ancho: 18, tipo: 'currency' },
      { clave: 'pagado', titulo: 'Pagado COP', ancho: 18, tipo: 'currency' },
      { clave: 'saldo', titulo: 'Saldo COP', ancho: 18, tipo: 'currency' },
      { clave: 'estado', titulo: 'Estado', ancho: 16 },
      { clave: 'observaciones', titulo: 'Observaciones', ancho: 34 },
    ],
    filas: informe.impuestos,
    totales: [{
      impuesto: 'TOTAL',
      valor: informe.impuestosTotal,
      pagado: informe.impuestosPagados,
      saldo: informe.impuestosPendientes,
    }],
    mensajeVacio: 'No hay obligaciones tributarias registradas.',
  });

  crearHojaTabla(libro, informe, {
    nombre: 'Nómina',
    titulo: 'Nómina · consulta',
    descripcion: 'Registros de nómina del período seleccionado. Esta hoja es únicamente de consulta.',
    columnas: [
      { clave: 'periodo', titulo: 'Período', ancho: 24 },
      { clave: 'trabajador', titulo: 'Trabajador', ancho: 28 },
      { clave: 'salarioBase', titulo: 'Salario base COP', ancho: 19, tipo: 'currency' },
      { clave: 'horasExtra', titulo: 'Horas extra', ancho: 14, tipo: 'number' },
      { clave: 'valorHorasExtra', titulo: 'Valor horas extra COP', ancho: 22, tipo: 'currency' },
      { clave: 'bonificaciones', titulo: 'Bonificaciones COP', ancho: 20, tipo: 'currency' },
      { clave: 'salud', titulo: 'Salud COP', ancho: 16, tipo: 'currency' },
      { clave: 'pension', titulo: 'Pensión COP', ancho: 16, tipo: 'currency' },
      { clave: 'otrosDescuentos', titulo: 'Otros descuentos COP', ancho: 20, tipo: 'currency' },
      { clave: 'descuentoExtra', titulo: 'Descuento extra COP', ancho: 20, tipo: 'currency' },
      { clave: 'fechaPago', titulo: 'Fecha de pago', ancho: 16, tipo: 'date' },
      { clave: 'totalPagado', titulo: 'Total pagado COP', ancho: 20, tipo: 'currency' },
      { clave: 'observaciones', titulo: 'Observaciones', ancho: 32 },
    ],
    filas: informe.nomina,
    totales: [{ trabajador: 'TOTAL PAGADO', totalPagado: informe.nominaTotal }],
    mensajeVacio: 'No hay registros de nómina en el período seleccionado.',
  });

  const contenido = await libro.xlsx.writeBuffer();
  const blob = new Blob([contenido], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = informe.nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
