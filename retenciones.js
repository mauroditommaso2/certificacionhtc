const PARAMETROS_FISCALES = {
  TOPE_MONOTRIBUTO_BIENES: 126610838.75,
  TOPE_MONOTRIBUTO_SERVICIOS: 126610838.75,
  GANANCIAS_MINIMOS: {
    VTB: { nombre: 'Venta de bienes muebles', minimo: 224000, alicuotaInsc: 0.02, alicuotaNoInsc: 0.10, escala: false },
    LSO: { nombre: 'Locación de obras y servicios', minimo: 67170, alicuotaInsc: 0.02, alicuotaNoInsc: 0.28, escala: false },
    MLS: { nombre: 'Mantenimiento, limpieza y seguridad', minimo: 67170, alicuotaInsc: 0.02, alicuotaNoInsc: 0.28, escala: false },
    ABU: { nombre: 'Alquiler de inmuebles urbanos', minimo: 11200, alicuotaInsc: 0.06, alicuotaNoInsc: 0.28, escala: false },
    ABM: { nombre: 'Alquiler de bienes muebles', minimo: 11200, alicuotaInsc: 0.06, alicuotaNoInsc: 0.28, escala: false },
    PLO: { nombre: 'Profesiones liberales y oficios', minimo: 16830, alicuotaInsc: 0, alicuotaNoInsc: 0.28, escala: true },
    EXE: { nombre: 'Exento / No alcanzado', minimo: 0, alicuotaInsc: 0, alicuotaNoInsc: 0, escala: false }
  },
  ESCALA_RG830: [
    { desde: 0, hasta: 8000, fijo: 0, porcentaje: 0.05, excedente: 0 },
    { desde: 8000, hasta: 16000, fijo: 400, porcentaje: 0.09, excedente: 8000 },
    { desde: 16000, hasta: 24000, fijo: 1120, porcentaje: 0.12, excedente: 16000 },
    { desde: 24000, hasta: 32000, fijo: 2080, porcentaje: 0.15, excedente: 24000 },
    { desde: 32000, hasta: 48000, fijo: 3280, porcentaje: 0.19, excedente: 32000 },
    { desde: 48000, hasta: 64000, fijo: 6320, porcentaje: 0.23, excedente: 48000 },
    { desde: 64000, hasta: 96000, fijo: 10000, porcentaje: 0.27, excedente: 64000 },
    { desde: 96000, hasta: Infinity, fijo: 18640, porcentaje: 0.31, excedente: 96000 }
  ],
  RETENCION_MINIMA_GANANCIAS: 240,
  RETENCION_MINIMA_ALQUILER_NO_INSC: 1020,
  RETENCION_MINIMA_SUSS: 400
};

let padronArbaEnMemoria = {};

function formatearMoneda(valor) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(valor || 0);
}

function calcularGanancias(datos) {
  if (datos.codigoGan === 'EXE') return { monto: 0, detalle: 'Concepto Exento / No alcanzado.' };
  if (datos.esMonotributo) {
    const acumuladoTotal = datos.pagosAcumulados12Meses + datos.totalFactura;
    const tope = PARAMETROS_FISCALES.TOPE_MONOTRIBUTO_BIENES;
    if (acumuladoTotal > tope) {
      return { monto: datos.totalFactura * 0.35, detalle: `RG 2616 / Ley 27.743: Supera tope anual (${formatearMoneda(tope)}). Aplica 35%.` };
    }
    return { monto: 0, detalle: `Monotributista dentro del tope anual (${formatearMoneda(acumuladoTotal)} / ${formatearMoneda(tope)}).` };
  }
  const regla = PARAMETROS_FISCALES.GANANCIAS_MINIMOS[datos.codigoGan];
  const baseFactura = datos.netoGravado + datos.noGravado;
  const baseAcumuladaMes = baseFactura + datos.pagosPreviosMes;

  if (!datos.inscriptoGan) {
    const alicuota = datos.tipoContribuyente === 'juridica' ? 0.25 : 0.28;
    const retencionBruta = baseFactura * alicuota;
    const minNoInsc = datos.codigoGan === 'ABU' ? PARAMETROS_FISCALES.RETENCION_MINIMA_ALQUILER_NO_INSC : PARAMETROS_FISCALES.RETENCION_MINIMA_GANANCIAS;
    return {
      monto: retencionBruta >= minNoInsc ? retencionBruta : 0,
      detalle: `No inscripto (${(alicuota * 100).toFixed(0)}% s/ ${formatearMoneda(baseFactura)} sin mínimo).`
    };
  }

  const baseSujeta = baseAcumuladaMes - regla.minimo;
  if (baseSujeta <= 0) {
    return { monto: 0, detalle: `Base acumulada (${formatearMoneda(baseAcumuladaMes)}) no supera mínimo de ${formatearMoneda(regla.minimo)}.` };
  }

  let retencionCalculada = 0;
  let explicacionEscala = '';
  if (regla.escala && datos.tipoContribuyente === 'fisica') {
    const tramo = PARAMETROS_FISCALES.ESCALA_RG830.find(t => baseSujeta > t.desde && baseSujeta <= t.hasta);
    retencionCalculada = tramo.fijo + ((baseSujeta - tramo.excedente) * tramo.porcentaje);
    explicacionEscala = `Escala Anexo VIII (${formatearMoneda(tramo.fijo)} + ${(tramo.porcentaje * 100).toFixed(0)}%)`;
  } else {
    const alic = regla.escala ? 0.02 : regla.alicuotaInsc;
    retencionCalculada = baseSujeta * alic;
    explicacionEscala = `Alícuota ${(alic * 100).toFixed(2)}%`;
  }

  const retencionNeta = Math.max(0, retencionCalculada - datos.retencionesPreviasMes);
  return {
    monto: retencionNeta >= PARAMETROS_FISCALES.RETENCION_MINIMA_GANANCIAS ? retencionNeta : 0,
    detalle: `${explicacionEscala} s/ ${formatearMoneda(baseSujeta)} (Mín. ${formatearMoneda(regla.minimo)} | Ret. previas: ${formatearMoneda(datos.retencionesPreviasMes)}).`
  };
}
function calcularIIBB(datos) {
  if (datos.regimenSimplificadoIIBB) {
    return { monto: 0, detalle: 'Excluido por Régimen Simplificado IIBB ARBA.' };
  }
  if (!datos.alicuotaIIBB || datos.alicuotaIIBB <= 0) {
    return { monto: 0, detalle: 'Alícuota de padrón ARBA (RN 37/2025) en 0,00%.' };
  }
  // Base imponible Proveedores del Estado: 80% del neto (sin IVA) o total si es Monotributo/Exento
  const baseSinIVA = datos.esMonotributo ? datos.totalFactura : (datos.netoGravado + datos.noGravado);
  const base80 = baseSinIVA * 0.80;
  const coef = datos.tipoContribuyenteIIBB === 'convenio' ? (datos.coeficienteCM || 1) : 1;
  const baseImponible = base80 * coef;
  const montoFinal = baseImponible * (datos.alicuotaIIBB / 100);

  return {
    monto: montoFinal,
    detalle: `RN 37/2025: ${datos.alicuotaIIBB.toFixed(2)}% s/ 80% (${formatearMoneda(baseImponible)})${datos.tipoContribuyenteIIBB === 'convenio' ? ' [CM Coef: ' + coef + ']' : ''}.`
  };
}

function calcularIVA(datos) {
  if (!datos.esTesoreria) {
    return { monto: 0, detalle: 'No corresponde: Pago por Fondo Permanente (Solo aplica si es por TGP).' };
  }
  if (datos.codigoIVA === 'EXE') {
    return { monto: 0, detalle: 'Operación exenta / no alcanzada por retención de IVA.' };
  }
  if (datos.esMonotributo) {
    const acumuladoTotal = datos.pagosAcumulados12Meses + datos.totalFactura;
    if (acumuladoTotal > PARAMETROS_FISCALES.TOPE_MONOTRIBUTO_BIENES) {
      return { monto: datos.totalFactura * 0.21, detalle: 'RG 2616 / Ley 27.743: Supera tope anual. Retención 21% s/ total.' };
    }
    return { monto: 0, detalle: 'Monotributista dentro del tope anual (no discrimina IVA).' };
  }
  if (datos.importeIVA <= 0) {
    return { monto: 0, detalle: 'La factura no registra importe de IVA discriminado.' };
  }

  const porcentajesIVA = {
    CVB: { factor: 0.50, desc: 'Compra-venta bienes (50% del IVA - RG 2854)' },
    CVR: { factor: 0.80, desc: 'Bienes alícuota reducida (80% del IVA - RG 2854)' },
    LSO: { factor: 0.80, desc: 'Locación de obras/servicios (80% del IVA - RG 2854)' },
    TIA: { factor: 0.80, desc: 'Transporte / Otros servicios (80% del IVA - RG 2854)' },
    LSR: { factor: 1.00, desc: 'Limpieza / Seguridad (100% del IVA - RG 3164)' }
  };
  const regla = porcentajesIVA[datos.codigoIVA] || porcentajesIVA.CVB;
  return {
    monto: datos.importeIVA * regla.factor,
    detalle: `${regla.desc} s/ IVA de ${formatearMoneda(datos.importeIVA)}.`
  };
}

function calcularSUSS(datos) {
  if (datos.codigoSUSS === 'EXE' || datos.esMonotributo) {
    return { monto: 0, detalle: datos.esMonotributo ? 'Monotributista excluido de SUSS.' : 'Régimen SUSS Exento.' };
  }
  const baseImponible = datos.netoGravado + datos.noGravado;
  const regimenesSUSS = {
    RG: { alic: 0.01, desc: 'Régimen General (1,00% - RG 1784 / RG 2069)' },
    SLI: { alic: 0.06, desc: 'Servicio de Limpieza de Inmuebles (6,00% - RG 1556)' },
    ESS: { alic: 0.06, desc: 'Servicios de Investigación y Seguridad (6,00% - RG 1769)' },
    ECI: { alic: 0.012, desc: 'Contratistas / Construcción < $1.500.000 (1,20% - RG 2682)' },
    ECA: { alic: 0.025, desc: 'Contratistas / Construcción >= $1.500.000 (2,50% - RG 2682)' }
  };
  let codEfectivo = datos.codigoSUSS;
  if (datos.codigoSUSS === 'ECI' || datos.codigoSUSS === 'ECA') {
    codEfectivo = datos.totalFactura >= 1500000 ? 'ECA' : 'ECI';
  }
  const regla = regimenesSUSS[codEfectivo];
  const retencionBruta = baseImponible * regla.alic;
  return {
    monto: retencionBruta >= PARAMETROS_FISCALES.RETENCION_MINIMA_SUSS ? retencionBruta : 0,
    detalle: `${regla.desc} s/ ${formatearMoneda(baseImponible)} (Mín. retención $400).`
  };
}
function leerMontoInput(id) {
  const el = document.getElementById(id);
  if (!el) return 0;
  const num = parsearNumeroAR(el.value);
  return isNaN(num) ? 0 : num;
}

function ejecutarCalculoRetenciones() {
  const totalFactura = leerMontoInput('ret-total-factura');
  const alicuotaIvaFactura = parseFloat(document.getElementById('ret-alic-iva').value) || 0;
  const noGravado = leerMontoInput('ret-no-gravado');
  const esMonotributo = document.getElementById('ret-monotributo').value === 'si';

  let netoGravado = 0;
  let importeIVA = 0;

  if (esMonotributo || alicuotaIvaFactura === 0) {
    netoGravado = Math.max(0, totalFactura - noGravado);
    importeIVA = 0;
  } else {
    const baseConIva = Math.max(0, totalFactura - noGravado);
    netoGravado = baseConIva / (1 + (alicuotaIvaFactura / 100));
    importeIVA = baseConIva - netoGravado;
  }

  document.getElementById('ret-neto-calculado').textContent = formatearMoneda(netoGravado);
  document.getElementById('ret-iva-calculado').textContent = formatearMoneda(importeIVA);

  const datos = {
    totalFactura,
    netoGravado,
    importeIVA,
    noGravado,
    codigoGan: document.getElementById('ret-cod-gan').value,
    inscriptoGan: document.getElementById('ret-inscripto-gan').value === 'si',
    tipoContribuyente: document.getElementById('ret-tipo-contribuyente').value,
    esMonotributo,
    pagosPreviosMes: leerMontoInput('ret-pagos-previos-mes'),
    retencionesPreviasMes: leerMontoInput('ret-ret-previas-mes'),
    pagosAcumulados12Meses: leerMontoInput('ret-acum-12m'),
    regimenSimplificadoIIBB: document.getElementById('ret-reg-simplificado').value === 'si',
    tipoContribuyenteIIBB: document.getElementById('ret-tipo-iibb').value,
    coeficienteCM: parsearNumeroAR(document.getElementById('ret-coeficiente-cm').value) || 1,
    alicuotaIIBB: leerMontoInput('ret-alicuota-iibb'),
    codigoIVA: document.getElementById('ret-cod-iva').value,
    esTesoreria: document.getElementById('ret-es-tesoreria').checked,
    codigoSUSS: document.getElementById('ret-cod-suss').value
  };

  const resGAN = calcularGanancias(datos);
  const resIIBB = calcularIIBB(datos);
  const resIVA = calcularIVA(datos);
  const resSUSS = calcularSUSS(datos);

  const totalRetenciones = resGAN.monto + resIIBB.monto + resIVA.monto + resSUSS.monto;
  const netoAPagar = Math.max(0, totalFactura - totalRetenciones);

  document.getElementById('res-gan-monto').textContent = formatearMoneda(resGAN.monto);
  document.getElementById('res-gan-detalle').textContent = resGAN.detalle;
  document.getElementById('res-iibb-monto').textContent = formatearMoneda(resIIBB.monto);
  document.getElementById('res-iibb-detalle').textContent = resIIBB.detalle;
  document.getElementById('res-iva-monto').textContent = formatearMoneda(resIVA.monto);
  document.getElementById('res-iva-detalle').textContent = resIVA.detalle;
  document.getElementById('res-suss-monto').textContent = formatearMoneda(resSUSS.monto);
  document.getElementById('res-suss-detalle').textContent = resSUSS.detalle;
  document.getElementById('res-total-retenciones').textContent = formatearMoneda(totalRetenciones);
  document.getElementById('res-neto-pagar').textContent = formatearMoneda(netoAPagar);
}

function copiarTextoRapido(texto, btnId) {
  navigator.clipboard.writeText(texto).then(() => {
    const btn = document.getElementById(btnId);
    const original = btn.textContent;
    btn.textContent = '¡Copiado!';
    setTimeout(() => { btn.textContent = original; }, 1500);
  });
}

function cargarPadronArbaTxt(evento) {
  const archivo = evento.target.files[0];
  if (!archivo) return;
  const lector = new FileReader();
  lector.onload = function(e) {
    const lineas = e.target.result.split(/\r?\n/);
    let contador = 0;
    lineas.forEach(linea => {
      const cols = linea.split(';');
      if (cols.length >= 9) {
        const cuit = cols[4].replace(/\D/g, '');
        const alicuota = parseFloat(cols[8].replace(',', '.'));
        if (cuit.length === 11 && !isNaN(alicuota)) {
          padronArbaEnMemoria[cuit] = alicuota;
          contador++;
        }
      }
    });
    document.getElementById('estado-padron-arba').textContent = 'Padrón cargado (' + contador.toLocaleString('es-AR') + ' CUITs).';
    buscarCuitEnPadronMemoria();
  };
  lector.readAsText(archivo);
}

function buscarCuitEnPadronMemoria() {
  const cuitInput = (document.getElementById('ret-cuit-proveedor').value || '').replace(/\D/g, '');
  if (cuitInput.length === 11 && padronArbaEnMemoria[cuitInput] !== undefined) {
    document.getElementById('ret-alicuota-iibb').value = padronArbaEnMemoria[cuitInput].toString().replace('.', ',');
    document.getElementById('estado-padron-arba').textContent = 'Alícuota encontrada: ' + padronArbaEnMemoria[cuitInput] + '%';
    ejecutarCalculoRetenciones();
  }
}

function copiarResumenRetenciones() {
  const cuit = document.getElementById('ret-cuit-proveedor').value || 'S/D';
  const total = leerMontoInput('ret-total-factura');
  const gan = document.getElementById('res-gan-monto').textContent;
  const iibb = document.getElementById('res-iibb-monto').textContent;
  const iva = document.getElementById('res-iva-monto').textContent;
  const suss = document.getElementById('res-suss-monto').textContent;
  const totRet = document.getElementById('res-total-retenciones').textContent;
  const neto = document.getElementById('res-neto-pagar').textContent;

  const texto = [
    'LIQUIDACIÓN DE RETENCIONES - H. TRIBUNAL DE CUENTAS PBA',
    'CUIT Proveedor: ' + cuit,
    'Total Factura: ' + formatearMoneda(total),
    'Ganancias (RG 830): ' + gan,
    'Ingresos Brutos (ARBA - 80%): ' + iibb,
    'IVA (RG 2854/3887): ' + iva,
    'SUSS (RG 1784/Esp.): ' + suss,
    'TOTAL RETENCIONES: ' + totRet,
    'NETO A PAGAR: ' + neto
  ].join('\n');
  copiarTextoRapido(texto, 'btn-copiar-resumen');
}

document.addEventListener('DOMContentLoaded', () => {
  const css = [
    '.retenciones-layout { display: flex; flex-direction: column; gap: 18px; margin-top: 15px; }',
    '.ret-columna-inputs { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: stretch; }',
    '@media (max-width: 820px) { .ret-columna-inputs { grid-template-columns: 1fr; } }',
    '.ret-columna-inputs .bloque-item { margin-bottom: 0; display: flex; flex-direction: column; justify-content: flex-start; }',
    '.ret-desglose-bar { display: flex; justify-content: space-between; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 6px; padding: 8px 12px; margin-top: 10px; font-size: 0.88rem; color: #334155; }',
    '.arba-helper-box { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 10px 12px; margin-top: 12px; font-size: 0.85rem; }',
    '.arba-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; align-items: center; }',
    '.btn-arba { background: #1d4ed8; color: #fff; border: none; padding: 7px 12px; border-radius: 6px; font-size: 0.82rem; cursor: pointer; text-decoration: none; display: inline-block; }',
    '.btn-arba-sec { background: #e2e8f0; color: #1e293b; border: 1px solid #cbd5e1; padding: 6px 10px; border-radius: 6px; font-size: 0.82rem; cursor: pointer; }',
    '.cuadro-resumen-card { background: #0f172a; color: #f8fafc; border-radius: 12px; padding: 20px; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.15); }',
    '.cuadro-resumen-card h3 { margin: 0 0 14px 0; font-size: 1.05rem; border-bottom: 1px solid #334155; padding-bottom: 8px; color: #38bdf8; }',
    '.cuadro-resumen-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }',
    '@media (max-width: 960px) { .cuadro-resumen-grid { grid-template-columns: repeat(2, 1fr); } }',
    '@media (max-width: 560px) { .cuadro-resumen-grid { grid-template-columns: 1fr; } }',
    '.resumen-item { background: #1e293b; border-radius: 8px; padding: 14px; margin-bottom: 0; display: flex; flex-direction: column; justify-content: space-between; }',
    '.resumen-item-header { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }',
    '.resumen-item-header span:first-child { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.4px; color: #94a3b8; font-weight: 600; }',
    '.resumen-item-header span:last-child { font-size: 1.18rem; font-weight: 800; color: #f8fafc; white-space: nowrap; }',
    '.resumen-item-detalle { font-size: 0.75rem; color: #94a3b8; margin-top: 8px; line-height: 1.35; border-top: 1px solid #334155; padding-top: 6px; }',
    '.resumen-totales { border-top: 2px solid #334155; margin-top: 16px; padding-top: 14px; display: grid; grid-template-columns: 1fr 1fr auto; gap: 12px; align-items: stretch; }',
    '@media (max-width: 820px) { .resumen-totales { grid-template-columns: 1fr; } }',
    '.resumen-fila-total { display: flex; flex-direction: column; justify-content: center; gap: 2px; background: #1e293b; padding: 10px 14px; border-radius: 8px; }',
    '.resumen-fila-total span:first-child { font-size: 0.78rem; color: #fbbf24; font-weight: 700; letter-spacing: 0.4px; }',
    '.resumen-fila-total span:last-child { font-size: 1.2rem; font-weight: 800; color: #fbbf24; white-space: nowrap; }',
    '.resumen-fila-neto { display: flex; flex-direction: column; justify-content: center; gap: 2px; background: #064e3b; padding: 10px 14px; border-radius: 8px; }',
    '.resumen-fila-neto span:first-child { font-size: 0.78rem; color: #a7f3d0; font-weight: 700; letter-spacing: 0.4px; }',
    '.resumen-fila-neto span:last-child { font-size: 1.25rem; font-weight: 800; color: #4ade80; white-space: nowrap; }',
    '.switch-tesoreria { display: flex !important; align-items: center; gap: 8px; background: #fef3c7; border: 1px solid #fde68a; color: #92400e !important; padding: 8px 12px; border-radius: 6px; font-weight: 600; font-size: 0.85rem; margin-top: 10px; cursor: pointer; }'
  ].join('\n');

  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  const card = document.querySelector('.cuadro-resumen-card');
  if (card) {
    const items = Array.from(card.querySelectorAll('.resumen-item'));
    if (items.length > 0) {
      const grid = document.createElement('div');
      grid.className = 'cuadro-resumen-grid';
      items.forEach(item => grid.appendChild(item));
      const totales = card.querySelector('.resumen-totales');
      card.insertBefore(grid, totales);
    }
    const btnCopiar = document.getElementById('btn-copiar-resumen');
    const totales = card.querySelector('.resumen-totales');
    if (btnCopiar && totales) {
      btnCopiar.style.marginTop = '0';
      btnCopiar.style.width = 'auto';
      btnCopiar.style.padding = '12px 20px';
      btnCopiar.style.whiteSpace = 'nowrap';
      totales.appendChild(btnCopiar);
    }
  }
});
document.addEventListener('DOMContentLoaded', () => {
  const btnArba = document.querySelector('.arba-actions a.btn-arba');
  if (btnArba) {
    btnArba.href = 'https://' + 'app.arba.gov.ar' + '/ServiciosAlicuotasUI/';
    btnArba.setAttribute('rel', 'noreferrer');
  }
});
const STORAGE_KEY_PROVEEDORES = 'htc_base_proveedores_v1';

function obtenerBaseProveedores() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY_PROVEEDORES)) || {};
  } catch (e) {
    return {};
  }
}

function refrescarSelectorProveedores(cuitSeleccionado = '') {
  const select = document.getElementById('select-proveedor-guardado');
  if (!select) return;
  const base = obtenerBaseProveedores();
  const lista = Object.values(base).sort((a, b) => a.nombre.localeCompare(b.nombre));

  select.innerHTML = '<option value="">-- Nuevo proveedor (' + lista.length + ' guardados) --</option>';
  lista.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.cuit;
    opt.textContent = p.nombre + ' (' + p.cuit + ')';
    if (p.cuit === cuitSeleccionado) opt.selected = true;
    select.appendChild(opt);
  });
}

function guardarProveedorEnBase() {
  const cuit = (document.getElementById('ret-cuit-proveedor').value || '').replace(/\D/g, '');
  const nombre = (document.getElementById('ret-nombre-proveedor').value || '').trim();

  if (cuit.length !== 11 || !nombre) {
    alert('Ingresá un CUIT válido (11 dígitos) y la Razón Social del proveedor para guardarlo.');
    return;
  }

  const base = obtenerBaseProveedores();
  base[cuit] = {
    cuit: cuit,
    nombre: nombre,
    alicIva: document.getElementById('ret-alic-iva').value,
    monotributo: document.getElementById('ret-monotributo').value,
    esTesoreria: document.getElementById('ret-es-tesoreria').checked,
    codGan: document.getElementById('ret-cod-gan').value,
    inscriptoGan: document.getElementById('ret-inscripto-gan').value,
    tipoContribuyente: document.getElementById('ret-tipo-contribuyente').value,
    alicuotaIIBB: document.getElementById('ret-alicuota-iibb').value,
    tipoIIBB: document.getElementById('ret-tipo-iibb').value,
    coeficienteCM: document.getElementById('ret-coeficiente-cm').value,
    actIIBB: document.getElementById('ret-act-iibb').value,
    regSimplificado: document.getElementById('ret-reg-simplificado').value,
    codIVA: document.getElementById('ret-cod-iva').value,
    codSUSS: document.getElementById('ret-cod-suss').value
  };

  localStorage.setItem(STORAGE_KEY_PROVEEDORES, JSON.stringify(base));
  refrescarSelectorProveedores(cuit);

  const btn = document.getElementById('btn-guardar-prov');
  const orig = btn.textContent;
  btn.textContent = '¡Guardado!';
  setTimeout(() => { btn.textContent = orig; }, 1500);
}
function cargarProveedorDesdeBase(cuit) {
  if (!cuit) return;
  const base = obtenerBaseProveedores();
  const p = base[cuit];
  if (!p) return;

  document.getElementById('ret-cuit-proveedor').value = p.cuit;
  document.getElementById('ret-nombre-proveedor').value = p.nombre;
  document.getElementById('ret-alic-iva').value = p.alicIva || '21';
  document.getElementById('ret-monotributo').value = p.monotributo || 'no';
  document.getElementById('ret-es-tesoreria').checked = p.esTesoreria !== false;
  document.getElementById('ret-cod-gan').value = p.codGan || 'VTB';
  document.getElementById('ret-inscripto-gan').value = p.inscriptoGan || 'si';
  document.getElementById('ret-tipo-contribuyente').value = p.tipoContribuyente || 'juridica';
  document.getElementById('ret-alicuota-iibb').value = p.alicuotaIIBB || '';
  document.getElementById('ret-tipo-iibb').value = p.tipoIIBB || 'directo';
  document.getElementById('ret-coeficiente-cm').value = p.coeficienteCM || '1';
  document.getElementById('ret-act-iibb').value = p.actIIBB || '';
  document.getElementById('ret-reg-simplificado').value = p.regSimplificado || 'no';
  document.getElementById('ret-cod-iva').value = p.codIVA || 'CVB';
  document.getElementById('ret-cod-suss').value = p.codSUSS || 'RG';

  buscarCuitEnPadronMemoria();
  ejecutarCalculoRetenciones();
}

function eliminarProveedorDeBase() {
  const select = document.getElementById('select-proveedor-guardado');
  const cuit = select ? select.value : '';
  if (!cuit) return;
  const base = obtenerBaseProveedores();
  if (base[cuit] && confirm('¿Eliminar a ' + base[cuit].nombre + ' de la base de datos?')) {
    delete base[cuit];
    localStorage.setItem(STORAGE_KEY_PROVEEDORES, JSON.stringify(base));
    refrescarSelectorProveedores('');
  }
}

function exportarBaseProveedores() {
  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(obtenerBaseProveedores(), null, 2));
  const a = document.createElement('a');
  a.setAttribute('href', dataStr);
  a.setAttribute('download', 'proveedores_htc_' + new Date().toISOString().slice(0, 10) + '.json');
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function importarBaseProveedores(evento) {
  const archivo = evento.target.files[0];
  if (!archivo) return;
  const lector = new FileReader();
  lector.onload = function(e) {
    try {
      const importados = JSON.parse(e.target.result);
      const actual = obtenerBaseProveedores();
      const fusionada = Object.assign({}, actual, importados);
      localStorage.setItem(STORAGE_KEY_PROVEEDORES, JSON.stringify(fusionada));
      refrescarSelectorProveedores('');
      alert('Base de datos de proveedores actualizada correctamente.');
    } catch (err) {
      alert('El archivo seleccionado no es un backup válido.');
    }
  };
  lector.readAsText(archivo);
}

document.addEventListener('DOMContentLoaded', () => {
  refrescarSelectorProveedores();
});

