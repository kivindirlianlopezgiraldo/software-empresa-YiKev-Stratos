import { formatCOP } from './format';

function escapar(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (caracter) => {
    const mapa = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return mapa[caracter];
  });
}

function linea(etiqueta, valor) {
  return `
    <tr>
      <th>${escapar(etiqueta)}</th>
      <td>${escapar(valor)}</td>
    </tr>`;
}

export function abrirComprobanteNomina({ empresa, registro, empleado, ventana: existente }) {
  const ventana = existente || window.open('', '_blank', 'width=900,height=760');
  if (!ventana) return false;

  const telefono = [empresa.telefono, empresa.celular].filter(Boolean).join(' · ');
  const nit = empresa.nit
    ? `NIT ${empresa.nit}${empresa.digito_verificacion ? `-${empresa.digito_verificacion}` : ''}`
    : '';
  const ubicacion = [empresa.direccion, empresa.ciudad, empresa.departamento_geografico]
    .filter(Boolean)
    .join(', ');
  const contacto = [telefono, empresa.email, empresa.sitio_web].filter(Boolean);
  const observaciones = registro.observaciones
    ? `<section class="observaciones"><strong>Observaciones:</strong><br />${escapar(registro.observaciones).replace(/\n/g, '<br />')}</section>`
    : '';
  const filas = [
    linea('Salario base quincenal', formatCOP(registro.salario_base)),
    linea('Horas extra', `${registro.horas_extra || 0} h`),
    linea('Valor horas extra', formatCOP(registro.valor_horas_extra)),
    linea('Bonificaciones', formatCOP(registro.bonificaciones || 0)),
    linea('Descuento base de salud', formatCOP(registro.descuento_salud)),
    linea('Descuento base de pensión', formatCOP(registro.descuento_pension)),
    linea('Otros descuentos base', formatCOP(registro.otros_descuentos)),
    linea('Descuentos adicionales', formatCOP(registro.descuento_extra || 0)),
  ].join('');
  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Comprobante de nómina · ${escapar(empleado.nombre_completo)}</title>
  <style>
    @page { size: A4; margin: 18mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 24px; color: #172033; background: #f1f5f9; font: 14px/1.5 Arial, sans-serif; }
    .acciones { max-width: 760px; margin: 0 auto 16px; display: flex; justify-content: flex-end; }
    .acciones button { border: 0; border-radius: 8px; padding: 11px 16px; background: #1d4ed8; color: white; font-weight: 700; cursor: pointer; }
    .hoja { max-width: 760px; margin: 0 auto; padding: 36px; border: 1px solid #dbe2ea; background: white; }
    .encabezado { display: flex; justify-content: space-between; gap: 20px; padding-bottom: 18px; border-bottom: 2px solid #1e293b; }
    h1 { margin: 0; font-size: 22px; }
    .empresa { margin-top: 5px; color: #475569; font-size: 12px; }
    .contacto { text-align: right; color: #475569; font-size: 11px; }
    .titulo { margin: 28px 0 4px; text-align: center; font-size: 18px; letter-spacing: .5px; }
    .periodo { margin: 0 0 22px; text-align: center; color: #475569; }
    .datos { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 20px; margin-bottom: 22px; }
    .dato { padding: 9px 11px; border-radius: 6px; background: #f8fafc; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 9px 11px; border: 1px solid #cbd5e1; text-align: left; }
    th { width: 62%; background: #f8fafc; font-weight: 600; }
    .total { display: flex; justify-content: space-between; margin-top: 16px; padding: 15px; border-radius: 8px; background: #eff6ff; font-size: 17px; font-weight: 800; }
    .observaciones { margin-top: 18px; padding: 12px; border: 1px solid #cbd5e1; white-space: normal; }
    .firmas { display: grid; grid-template-columns: 1fr 1fr; gap: 48px; margin-top: 72px; }
    .firma { padding-top: 8px; border-top: 1px solid #475569; text-align: center; font-size: 11px; }
    .pie { margin-top: 30px; padding-top: 10px; border-top: 1px solid #e2e8f0; text-align: center; color: #64748b; font-size: 10px; }
    @media print {
      body { padding: 0; background: white; }
      .acciones { display: none; }
      .hoja { max-width: none; padding: 0; border: 0; }
      .total, .dato, th { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="acciones">
    <button type="button" onclick="window.print()">Imprimir / Guardar como PDF</button>
  </div>
  <main class="hoja">
    <header class="encabezado">
      <div>
        <h1>${escapar(empresa.nombre_comercial || 'Empresa')}</h1>
        ${empresa.razon_social ? `<div class="empresa">${escapar(empresa.razon_social)}</div>` : ''}
        ${nit ? `<div class="empresa">${escapar(nit)}</div>` : ''}
      </div>
      <div class="contacto">
        ${ubicacion ? `<div>${escapar(ubicacion)}</div>` : ''}
        ${contacto.map((dato) => `<div>${escapar(dato)}</div>`).join('')}
      </div>
    </header>
    <h2 class="titulo">Comprobante de nómina</h2>
    <p class="periodo">
      Período ${escapar(registro.periodo_inicio)} al ${escapar(registro.periodo_fin)}
      · Fecha de pago: ${escapar(registro.fecha_pago || registro.periodo_fin)}
    </p>
    <section class="datos">
      <div class="dato"><strong>Empleado:</strong> ${escapar(empleado.nombre_completo)}</div>
      <div class="dato"><strong>Documento:</strong> ${escapar(empleado.documento_id || 'No registrado')}</div>
      ${empleado.rol ? `<div class="dato"><strong>Cargo:</strong> ${escapar(empleado.rol)}</div>` : ''}
      ${empleado.departamento ? `<div class="dato"><strong>Área:</strong> ${escapar(empleado.departamento)}</div>` : ''}
    </section>
    <table>
      <tbody>${filas}</tbody>
    </table>
    <div class="total">
      <span>Total a pagar</span>
      <span>${escapar(formatCOP(registro.valor_pagado))}</span>
    </div>
    ${observaciones}
    <section class="firmas">
      <div class="firma">Firma del trabajador · ${escapar(empleado.nombre_completo)}</div>
      <div class="firma">Firma del responsable de nómina</div>
    </section>
    <footer class="pie">Comprobante generado desde el sistema de administración de personal.</footer>
  </main>
</body>
</html>`;

  ventana.document.open();
  ventana.document.write(html);
  ventana.document.close();
  return true;
}
