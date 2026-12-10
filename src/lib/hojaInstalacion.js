// Hoja de instalación imprimible: datos de contacto, ubicación y medidas.
// No incluye costos ni información de producción; está pensada para el
// instalador que sale a obra.

import { formatFecha } from './format';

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

const numero = (valor) => {
  const n = Number(valor);
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('es-CO', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
};

function enlaceMapa(orden) {
  const texto = [orden.cliente_direccion, orden.cliente_barrio]
    .filter(Boolean)
    .join(', ');
  return texto
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(texto)}`
    : '';
}

function enlaceTelefono(telefono) {
  const limpio = String(telefono || '').replace(/[^\d+]/g, '');
  return limpio ? `tel:${limpio}` : '';
}

/**
 * Abre la hoja de instalación en una ventana nueva lista para imprimir.
 * Devuelve `false` si el navegador bloqueó la ventana emergente.
 */
export function imprimirHojaInstalacion({ empresa, orden, items = [], generadoPor }) {
  if (!orden) return false;

  const ventana = window.open('', '_blank', 'width=900,height=800');
  if (!ventana) return false;

  const nombreEmpresa = empresa?.nombre_comercial || 'YiKev Stratos';
  const mapa = enlaceMapa(orden);
  const tel = enlaceTelefono(orden.cliente_telefono);
  const proyectos = items.length
    ? items
    : (orden.despiece?.items || []).map((item) => ({
        descripcion: item.descripcion,
        sistema_nombre: item.sistemaNombre,
        ancho_cm: item.anchoCm,
        alto_cm: item.altoCm,
        cantidad: item.cantidad,
        vidrio_tipo: item.vidrioTipo,
        vidrio_espesor: item.vidrioEspesor,
        color: item.color,
        observaciones: item.observaciones,
      }));

  const filas = proyectos
    .map(
      (item, indice) => `
        <tr>
          <td class="centro">${indice + 1}</td>
          <td>
            <strong>${escapar(item.descripcion || 'Proyecto')}</strong>
            ${item.sistema_nombre ? `<br /><span class="nota">${escapar(item.sistema_nombre)}</span>` : ''}
            ${item.observaciones ? `<br /><span class="nota">${escapar(item.observaciones)}</span>` : ''}
          </td>
          <td class="centro">${item.cantidad || 1}</td>
          <td class="centro mono">${numero(item.ancho_cm)} × ${numero(item.alto_cm)} cm</td>
          <td class="centro">
            ${escapar(
              [item.vidrio_tipo, item.vidrio_espesor].filter(Boolean).join(' ') || '—',
            )}
          </td>
          <td class="centro">${escapar(item.color || '—')}</td>
        </tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Hoja de instalación · ${escapar(orden.codigo_orden || '')}</title>
  <style>
    @page { size: A4; margin: 14mm 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Segoe UI", Arial, Helvetica, sans-serif;
      color: #111827;
      font-size: 10pt;
      line-height: 1.45;
      margin: 0;
      padding: 20px;
      background: #fff;
    }
    .hoja { max-width: 900px; margin: 0 auto; }
    .encabezado { display: flex; justify-content: space-between; gap: 24px; border-bottom: 3px solid #111827; padding-bottom: 10px; }
    .marca { font-size: 19pt; font-weight: 800; margin: 0; }
    .sub { font-size: 8.5pt; color: #4b5563; margin: 2px 0 0; }
    .empresa-datos { text-align: right; font-size: 8pt; color: #4b5563; }
    h1 { font-size: 14pt; text-align: center; margin: 18px 0 2px; text-transform: uppercase; letter-spacing: .6px; }
    .fecha { text-align: center; font-size: 8.5pt; color: #4b5563; margin: 0 0 14px; }
    .cliente { border: 2px solid #111827; border-radius: 8px; padding: 10px 12px; margin-bottom: 12px; }
    .cliente h2 { border: 0; margin: 0 0 6px; padding: 0; }
    .datos { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; font-size: 9.5pt; }
    .dato { margin: 0; }
    .dato strong { font-weight: 700; }
    .enlace { color: #1d4ed8; text-decoration: none; }
    h2 { font-size: 10pt; margin: 16px 0 4px; padding-bottom: 3px; border-bottom: 1.5px solid #111827; text-transform: uppercase; letter-spacing: .4px; }
    table { width: 100%; border-collapse: collapse; margin: 4px 0 10px; font-size: 8.8pt; }
    th, td { border: 1px solid #9ca3af; padding: 5px; vertical-align: top; }
    th { background: #f3f4f6; text-align: left; font-size: 7.5pt; text-transform: uppercase; letter-spacing: .25px; }
    .centro { text-align: center; }
    .mono { font-family: "Courier New", monospace; }
    .nota { color: #6b7280; font-size: 8pt; }
    .notas { border: 1px solid #d1d5db; min-height: 60px; padding: 8px; font-size: 9pt; }
    .firmas { display: grid; grid-template-columns: 1fr 1fr; gap: 48px; margin-top: 60px; }
    .firma { text-align: center; font-size: 8.5pt; }
    .linea { border-top: 1px solid #111827; margin-bottom: 5px; padding-top: 5px; }
    .firma strong { display: block; font-size: 9pt; }
    .firma span { color: #4b5563; }
    .acciones { max-width: 900px; margin: 0 auto 14px; display: flex; justify-content: flex-end; }
    .acciones button { background: #111827; color: #fff; border: 0; border-radius: 8px; padding: 10px 18px; font-size: 11px; font-weight: 700; cursor: pointer; }
    @media print { body { padding: 0; } .acciones { display: none; } }
  </style>
</head>
<body>
  <div class="acciones">
    <button type="button" onclick="window.print()">Imprimir / Guardar PDF</button>
  </div>

  <div class="hoja">
    <div class="encabezado">
      <div>
        <p class="marca">${escapar(nombreEmpresa)}</p>
        <p class="sub">Hoja de instalación en obra</p>
      </div>
      <div class="empresa-datos">
        ${escapar(empresa?.ciudad || 'Quibdó')}<br />
        ${escapar([empresa?.telefono, empresa?.celular].filter(Boolean).join(' · '))}
      </div>
    </div>

    <h1>Orden ${escapar(orden.codigo_orden || '')}</h1>
    <p class="fecha">Entrega: ${escapar(formatFecha(orden.fecha_entrega) || 'Sin fecha')} · Generada: ${escapar(
      formatFecha(new Date().toISOString()),
    )}</p>

    <div class="cliente">
      <h2>Datos del cliente</h2>
      <div class="datos">
        <p class="dato"><strong>Cliente:</strong> ${escapar(orden.cliente_nombre || '—')}</p>
        <p class="dato"><strong>Teléfono:</strong> ${
          tel
            ? `<a class="enlace" href="${escapar(tel)}">${escapar(orden.cliente_telefono)}</a>`
            : '—'
        }</p>
        <p class="dato"><strong>Dirección:</strong> ${escapar(orden.cliente_direccion || '—')}</p>
        <p class="dato"><strong>Barrio:</strong> ${escapar(orden.cliente_barrio || '—')}</p>
        <p class="dato"><strong>Tipo de trabajo:</strong> ${escapar(orden.tipo_trabajo || '—')}</p>
        <p class="dato"><strong>Instalador:</strong> ${escapar(orden.instalador_nombre || generadoPor || '—')}</p>
      </div>
      ${mapa ? `<p class="dato" style="margin-top:8px"><strong>Ubicación:</strong> <a class="enlace" href="${escapar(mapa)}">${escapar(mapa)}</a></p>` : ''}
    </div>

    <h2>Proyectos y medidas</h2>
    <table>
      <thead>
        <tr>
          <th class="centro" style="width:34px">#</th>
          <th>Proyecto</th>
          <th class="centro" style="width:54px">Cant.</th>
          <th class="centro" style="width:130px">Medidas</th>
          <th class="centro" style="width:130px">Vidrio</th>
          <th class="centro" style="width:80px">Color</th>
        </tr>
      </thead>
      <tbody>
        ${filas || '<tr><td colspan="6" class="centro">Sin proyectos cargados</td></tr>'}
      </tbody>
    </table>

    <h2>Notas y observaciones</h2>
    <div class="notas">${escapar(
      orden.notas_medidas ||
        orden.notas_produccion ||
        'Escribe aquí las indicaciones especiales de la instalación.',
    )}</div>

    <div class="firmas">
      <div class="firma">
        <div class="linea"></div>
        <strong>${escapar(orden.instalador_nombre || generadoPor || 'Instalador')}</strong>
        <span>Instala</span>
      </div>
      <div class="firma">
        <div class="linea"></div>
        <strong>${escapar(orden.cliente_nombre || 'Cliente')}</strong>
        <span>Recibe a satisfacción</span>
      </div>
    </div>
  </div>
</body>
</html>`;

  ventana.document.open();
  ventana.document.write(html);
  ventana.document.close();
  ventana.focus();
  return true;
}
