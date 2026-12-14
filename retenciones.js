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
  if (datos.codigoGan === 'EXE') {
    return { monto: 0, detalle: 'Concepto marcado como Exento / No alcanzado.' };
  }
  if (datos.esMonotributo) {
    const acumuladoTotal = datos.pagosAcumulados12Meses + datos.totalFactura;
    const tope = PARAMETROS_FISCALES.TOPE_MONOTRIBUTO_BIENES;
    if (acumuladoTotal > tope) {
      return {
        monto: datos.totalFactura * 0.35,
        detalle: `RG 2616 / Ley 27.743: Supera tope anual (${formatearMoneda(tope)}). Aplica 35% sobre factura.`
      };
    }
    return {
      monto: 0,
      detalle: `Monotributista dentro del tope anual (${formatearMoneda(acumuladoTotal)} / ${formatearMoneda(tope)}).`
    };
  }
  const regla = PARAMETROS_FISCALES.GANANCIAS_MINIMOS[datos.codigoGan];
  const baseFactura = datos.netoGravado + datos.noGravado;
  const baseAcumuladaMes = baseFactura + datos.pagosPreviosMes;

  if (!datos.inscriptoGan) {
    const alicuota = datos.tipoContribuyente === 'juridica' ? 0.25 : 0.28;
    const retencionBruta = baseFactura * alicuota;
    const minNoInsc = datos.codigoGan === 'ABU' ? PARAMETROS_FISCALES.RETENCION_MINIMA_ALQUILER_NO_INSC : PARAMETROS_FISCALES.RETENCION_MINIMA_GANANCIAS;
    const montoFinal = retencionBruta >= minNoInsc ? retencionBruta : 0;
    return {
      monto: montoFinal,
      detalle: `No inscripto (${(alicuota * 100).toFixed(0)}% s/ ${formatearMoneda(baseFactura)} sin mínimo).`
    };
  }

  const baseSujeta = baseAcumuladaMes - regla.minimo;
  if (baseSujeta <= 0) {
    return {
      monto: 0,
      detalle: `Base acumulada (${formatearMoneda(baseAcumuladaMes)}) no supera mínimo de ${formatearMoneda(regla.minimo)}.`
    };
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
  const montoFinal = retencionNeta >= PARAMETROS_FISCALES.RETENCION_MINIMA_GANANCIAS ? retencionNeta : 0;

  return {
    monto: montoFinal,
    detalle: `${explicacionEscala} s/ ${formatearMoneda(baseSujeta)} (Mín. ${formatearMoneda(regla.minimo)} | Ret. previas: ${formatearMoneda(datos.retencionesPreviasMes)}).`
  };
}
function calcularIIBB(datos) {
  if (datos.regimenSimplificadoIIBB) {
    return { monto: 0, detalle: 'Excluido por Régimen Simplificado de Ingresos Brutos ARBA.' };
  }
  if (!datos.alicuotaIIBB || datos.alicuotaIIBB <= 0) {
    return { monto: 0, detalle: 'Alícuota de padrón ARBA (RN 37/2025) en 0,00%.' };
  }
  const baseSinIVA = datos.esMonotributo ? datos.totalFactura : (datos.netoGravado + datos.noGravado);
  const coef = datos.tipoContribuyenteIIBB === 'convenio' ? (datos.coeficienteCM || 1) : 1;
  const baseImponible = baseSinIVA * coef;
  const montoFinal = baseImponible * (datos.alicuotaIIBB / 100);

  return {
    monto: montoFinal,
    detalle: `RN 37/2025: ${datos.alicuotaIIBB.toFixed(2)}% s/ ${formatearMoneda(baseImponible)} (${datos.tipoContribuyenteIIBB === 'convenio' ? 'CM Coef: ' + coef : 'Directo'}).`
  };
}

function calcularIVA(datos) {
  if (!datos.esTesoreria) {
    return { monto: 0, detalle: 'No corresponde: Pago por Fondo Permanente / Caja Chica (Solo aplica si es por TGP).' };
  }
  if (datos.codigoIVA === 'EXE') {
    return { monto: 0, detalle: 'Operación exenta / no alcanzada por retención de IVA.' };
  }
  if (datos.esMonotributo) {
    const acumuladoTotal = datos.pagosAcumulados12Meses + datos.totalFactura;
    const tope = PARAMETROS_FISCALES.TOPE_MONOTRIBUTO_BIENES;
    if (acumuladoTotal > tope) {
      return {
        monto: datos.totalFactura * 0.21,
        detalle: `RG 2616 / Ley 27.743: Supera tope anual. Retención 21% s/ total factura.`
      };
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
  const montoFinal = datos.importeIVA * regla.factor;

  return {
    monto: montoFinal,
    detalle: `${regla.desc} s/ IVA de ${formatearMoneda(datos.importeIVA)}.`
  };
}

function calcularSUSS(datos) {
  if (datos.codigoSUSS === 'EXE' || datos.esMonotributo) {
    return {
      monto: 0,
      detalle: datos.esMonotributo ? 'Monotributista excluido de retención SUSS.' : 'Régimen SUSS marcado como Exento.'
    };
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
  const montoFinal = retencionBruta >= PARAMETROS_FISCALES.RETENCION_MINIMA_SUSS ? retencionBruta : 0;

  return {
    monto: montoFinal,
    detalle: `${regla.desc} s/ ${formatearMoneda(baseImponible)} (Mín. retención $400).`
  };
}
function ejecutarCalculoRetenciones() {
  const totalFactura = parseFloat(document.getElementById('ret-total-factura').value) || 0;
  const alicuotaIvaFactura = parseFloat(document.getElementById('ret-alic-iva').value) || 0;
  const noGravado = parseFloat(document.getElementById('ret-no-gravado').value) || 0;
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
    pagosPreviosMes: parseFloat(document.getElementById('ret-pagos-previos-mes').value) || 0,
    retencionesPreviasMes: parseFloat(document.getElementById('ret-ret-previas-mes').value) || 0,
    pagosAcumulados12Meses: parseFloat(document.getElementById('ret-acum-12m').value) || 0,
    regimenSimplificadoIIBB: document.getElementById('ret-reg-simplificado').value === 'si',
    tipoContribuyenteIIBB: document.getElementById('ret-tipo-iibb').value,
    coeficienteCM: parseFloat(document.getElementById('ret-coeficiente-cm').value) || 1,
    alicuotaIIBB: parseFloat(document.getElementById('ret-alicuota-iibb').value) || 0,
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
    document.getElementById('estado-padron-arba').textContent = `Padrón cargado (${contador.toLocaleString('es-AR')} CUITs).`;
    buscarCuitEnPadronMemoria();
  };
  lector.readAsText(archivo);
}

function buscarCuitEnPadronMemoria() {
  const cuitInput = (document.getElementById('ret-cuit-proveedor').value || '').replace(/\D/g, '');
  if (cuitInput.length === 11 && padronArbaEnMemoria[cuitInput] !== undefined) {
    document.getElementById('ret-alicuota-iibb').value = padronArbaEnMemoria[cuitInput];
    document.getElementById('estado-padron-arba').textContent = `Alícuota encontrada: ${padronArbaEnMemoria[cuitInput]}%`;
    ejecutarCalculoRetenciones();
  }
}

function copiarResumenRetenciones() {
  const cuit = document.getElementById('ret-cuit-proveedor').value || 'S/D';
  const total = document.getElementById('ret-total-factura').value || '0';
  const gan = document.getElementById('res-gan-monto').textContent;
  const iibb = document.getElementById('res-iibb-monto').textContent;
  const iva = document.getElementById('res-iva-monto').textContent;
  const suss = document.getElementById('res-suss-monto').textContent;
  const totRet = document.getElementById('res-total-retenciones').textContent;
  const neto = document.getElementById('res-neto-pagar').textContent;

  const texto = [
    'LIQUIDACIÓN DE RETENCIONES - H. TRIBUNAL DE CUENTAS PBA',
    `CUIT Proveedor: ${cuit}`,
    `Total Factura: ${formatearMoneda(parseFloat(total))}`,
    `Ganancias (RG 830): ${gan}`,
    `Ingresos Brutos (ARBA): ${iibb}`,
    `IVA (RG 2854/3887): ${iva}`,
    `SUSS (RG 1784/Esp.): ${suss}`,
    `TOTAL RETENCIONES: ${totRet}`,
    `NETO A PAGAR: ${neto}`
  ].join('\n');

  copiarTextoRapido(texto, 'btn-copiar-resumen');
}
