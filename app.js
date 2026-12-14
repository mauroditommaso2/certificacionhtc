const HASH_VALIDO = '8a0b924d0857039440f815eb6e073ee78b2f6bc09056b2c120e64a64f18fdc33';

async function verificarAcceso() {
  const clave = document.getElementById('input-clave').value;
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clave));
  const hashIngresado = Array.from(new Uint8Array(buffer)).map(x => x.toString(16).padStart(2, '0')).join('');

  if (hashIngresado === HASH_VALIDO) {
    sessionStorage.setItem('acceso_autorizado', 'true');
    mostrarApp();
  } else {
    document.getElementById('error-login').style.display = 'block';
  }
}

function mostrarApp() {
  document.getElementById('pantalla-login').style.display = 'none';
  document.getElementById('app-principal').style.display = 'block';
}

if (sessionStorage.getItem('acceso_autorizado') === 'true') {
  mostrarApp();
}


function cambiarSolapa(idSolapa, boton) {
  document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('activa'));
  document.querySelectorAll('.tab-panel').forEach(panel => panel.classList.remove('activa'));
  boton.classList.add('activa');
  document.getElementById(`panel-${idSolapa}`).classList.add('activa');
}

function copiarTexto(idTextarea, btn) {
  const texto = document.getElementById(idTextarea).value;
  navigator.clipboard.writeText(texto).then(() => {
    const textoOriginal = btn.textContent;
    btn.textContent = '¡Nota copiada al portapapeles!';
    btn.classList.add('copiado');
    setTimeout(() => { btn.textContent = textoOriginal; btn.classList.remove('copiado'); }, 2000);
  });
}

function enmascararInput(input, permiteDecimales = true) {
  let val = input.value;
  if (!permiteDecimales) {
    let soloNumeros = val.replace(/\D/g, '');
    input.value = soloNumeros ? soloNumeros.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';
    return;
  }

  const ev = window.event;
  // Convierte punto en coma solo si apretaste la tecla "." o pegaste un número con 1 o 2 decimales
  if (!val.includes(',')) {
    if (ev && ev.data === '.') {
      const ultimoPunto = val.lastIndexOf('.');
      if (ultimoPunto !== -1) {
        val = val.slice(0, ultimoPunto) + ',' + val.slice(ultimoPunto + 1);
      }
    } else if (ev && ev.inputType === 'insertFromPaste' && /\.\d{1,2}$/.test(val)) {
      const ultimoPunto = val.lastIndexOf('.');
      val = val.slice(0, ultimoPunto) + ',' + val.slice(ultimoPunto + 1);
    }
  }

  val = val.replace(/[^0-9,]/g, '');
  let partes = val.split(',');
  let entero = partes[0].replace(/^0+(?=\d)/, '');
  entero = entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  input.value = partes.length > 1 ? `${entero},${partes[1].slice(0, 2)}` : entero;
}



function parsearNumeroAR(valor) {
  if (!valor || !valor.toString().trim()) return NaN;
  return parseFloat(valor.toString().replace(/\$/g, '').replace(/\.-/g, '').trim().replace(/\./g, '').replace(',', '.'));
}

function truncarDosDecimales(num) {
  return Math.floor(Math.round(num * 10000) / 100) / 100;
}

function numeroALetras(num) {
  const entero = Math.floor(Math.abs(num));
  const centavos = Math.round((Math.abs(num) - entero) * 100);
  let textoEntero = entero === 0 ? 'CERO' : convertirGrupoGrande(entero);
  if (centavos > 0) {
    return `${textoEntero} CON ${convertirGrupoGrande(centavos)} ${centavos === 1 ? 'CENTAVO' : 'CENTAVOS'}`;
  }
  return textoEntero;
}

function numeroALetrasConFraccion(num) {
  const entero = Math.floor(Math.abs(num));
  const centavos = Math.round((Math.abs(num) - entero) * 100);
  const textoEntero = entero === 0 ? 'CERO' : convertirGrupoGrande(entero);
  return `${textoEntero} CON ${centavos.toString().padStart(2, '0')}/100`;
}

function convertirGrupoGrande(n) {
  if (n === 0) return '';
  if (n < 1000) return convertirCentenas(n);
  if (n < 1000000) {
    const miles = Math.floor(n / 1000);
    const resto = n % 1000;
    let textoMiles = miles === 1 ? 'MIL' : `${convertirCentenas(miles, true)} MIL`;
    return resto > 0 ? `${textoMiles} ${convertirCentenas(resto)}` : textoMiles;
  }
  if (n < 1000000000) {
    const millones = Math.floor(n / 1000000);
    const resto = n % 1000000;
    let textoMillones = millones === 1 ? 'UN MILLÓN' : `${convertirGrupoGrande(millones)} MILLONES`;
    return resto > 0 ? `${textoMillones} ${convertirGrupoGrande(resto)}` : textoMillones;
  }
  return n.toString();
}

function convertirCentenas(n, esAntesDeMil = false) {
  const unidades = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
  const especiales = ['DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE'];
  const decenas = ['', '', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
  const centenas = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];
  if (n === 100) return 'CIEN';
  let res = '';
  const c = Math.floor(n / 100);
  const resto = n % 100;
  if (c > 0) res += centenas[c] + ' ';
  if (resto > 0) {
    if (resto < 10) res += (resto === 1 && !esAntesDeMil) ? 'UN' : unidades[resto];
    else if (resto < 20) res += especiales[resto - 10];
    else if (resto < 30) res += resto === 20 ? 'VEINTE' : (resto === 21 ? 'VEINTIÚN' : 'VEINTI' + unidades[resto - 20]);
    else {
      const d = Math.floor(resto / 10);
      const u = resto % 10;
      res += decenas[d] + (u > 0 ? ' Y ' + unidades[u] : '');
    }
  }
  return res.trim();
}
// --- SOLAPA 1: CERTIFICACIONES ---
const CUENTAS = {
  '1865': 'Cuenta 1865/4 “HTC INGRESOS POR MULTAS”',
  '108': 'Cuenta 108/9 “HTC INGRESOS POR FALLOS”'
};

function agregarItem(tipoCuenta = '1865', fecha = '', importe = '') {
  const contenedor = document.getElementById('lista-items');
  const div = document.createElement('div');
  div.className = 'bloque-item';
  div.innerHTML = `
    <div class="item-header">
      <span class="item-titulo">${CUENTAS[tipoCuenta]}</span>
      <div class="item-acciones">
        <button type="button" class="btn-duplicar" onclick="duplicarItem(this)">Duplicar</button>
        <button type="button" class="btn-eliminar" onclick="eliminarItem(this)">×</button>
      </div>
    </div>
    <div class="fila-inputs">
      <div class="campo">
        <label>Cuenta:</label>
        <select class="sel-cuenta" onchange="cambiarCuenta(this)">
          <option value="1865" ${tipoCuenta === '1865' ? 'selected' : ''}>1865/4 (Multas)</option>
          <option value="108" ${tipoCuenta === '108' ? 'selected' : ''}>108/9 (Fallos)</option>
        </select>
      </div>
      <div class="campo">
        <label>Fecha:</label>
        <input type="date" class="inp-fecha" value="${fecha}" onchange="actualizarNota()">
      </div>
      <div class="campo">
        <label>Importe ($):</label>
        <input type="text" class="inp-importe" value="${importe}" placeholder="Ej: 150.000,50" oninput="enmascararInput(this, true); actualizarNota();">
      </div>
    </div>`;
  contenedor.appendChild(div);
  actualizarBotonesEliminar();
  actualizarNota();
}

function duplicarItem(btn) {
  const b = btn.closest('.bloque-item');
  agregarItem(b.querySelector('.sel-cuenta').value, b.querySelector('.inp-fecha').value, b.querySelector('.inp-importe').value);
}

function cambiarCuenta(sel) {
  sel.closest('.bloque-item').querySelector('.item-titulo').textContent = CUENTAS[sel.value];
  actualizarNota();
}

function eliminarItem(btn) {
  btn.closest('.bloque-item').remove();
  actualizarBotonesEliminar();
  actualizarNota();
}

function actualizarBotonesEliminar() {
  const items = document.querySelectorAll('#lista-items .bloque-item');
  items.forEach(item => { item.querySelector('.btn-eliminar').style.display = items.length > 1 ? 'inline-block' : 'none'; });
}

function reiniciarTodo() {
  document.getElementById('lista-items').innerHTML = '';
  agregarItem('1865');
}

function formatearFecha(val) {
  if (!val) return 'XX/XX/XXXX';
  const p = val.split('-');
  return `${p[2]}/${p[1]}/${p[0]}`;
}

function procesarImporte(val) {
  const numero = parsearNumeroAR(val);
  if (isNaN(numero)) return { numeroFormateado: '', letras: 'XXXXX' };
  const numeroFormateado = numero.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return { numeroFormateado, letras: numeroALetras(numero) };
}

function actualizarNota() {
  const items = document.querySelectorAll('#lista-items .bloque-item');
  const encabezado = items.length > 1
    ? 'Conforme lo solicitado en la Nota de la referencia, se CERTIFICAN las siguientes acreditaciones de fondos:'
    : 'Conforme lo solicitado en la Nota de la referencia, se CERTIFICA la siguiente acreditación de fondos:';

  let bloques = [];
  items.forEach(item => {
    const tipo = item.querySelector('.sel-cuenta').value;
    const fecha = formatearFecha(item.querySelector('.inp-fecha').value);
    const imp = procesarImporte(item.querySelector('.inp-importe').value);
    bloques.push(`-\t${CUENTAS[tipo]}\nFecha: \t\t${fecha}\nImporte: \t$${imp.numeroFormateado ? ' ' + imp.numeroFormateado : ''} (PESOS ${imp.letras})`);
  });

  document.getElementById('nota').value = `${encabezado}\n\n${bloques.join('\n\n')}\n\nSe adjunta como archivo embebido constancia que surge del Sistema Integral de Gestión y Administración Financiera (SIGAF).`;
}

// --- SOLAPA 2: NOTAS BANCO ---
let tipoBanco = 'copres';

function seleccionarTipoBanco(tipo, btn) {
  tipoBanco = tipo;
  document.querySelectorAll('.btn-tipo').forEach(b => b.classList.remove('activo'));
  btn.classList.add('activo');
  document.getElementById('seccion-copres').classList.toggle('oculto', tipo !== 'copres');
  document.getElementById('seccion-cajachica').classList.toggle('oculto', tipo !== 'cajachica');
  actualizarNotaBanco();
}

function alCambiarMontoCopres() {
  const inputMonto = document.getElementById('copres-monto');
  const inputComision = document.getElementById('copres-comision');
  let monto = parsearNumeroAR(inputMonto.value);
  if (isNaN(monto)) { inputComision.value = ''; actualizarNotaBanco(); return; }
  monto = Math.round(monto);
  inputComision.value = Math.round(monto * 0.02).toLocaleString('es-AR', { maximumFractionDigits: 0 });
  actualizarNotaBanco();
}

function agregarCajaChica() {
  const contenedor = document.getElementById('lista-cajas');
  const div = document.createElement('div');
  div.className = 'bloque-item item-caja';
  div.innerHTML = `
    <div class="item-header">
      <span class="item-titulo titulo-caja">Caja Chica</span>
      <button type="button" class="btn-eliminar" onclick="eliminarCajaChica(this)" title="Quitar">×</button>
    </div>
    <div class="fila-inputs">
      <div class="campo">
        <label>Importe Caja Chica ($):</label>
        <input type="text" class="inp-caja-monto" placeholder="Ej: 1.234,40" oninput="enmascararInput(this, true); actualizarNotaBanco();">
      </div>
      <div class="campo">
        <label>Comisión 1% truncada ($):</label>
        <input type="text" class="inp-caja-comision" readonly placeholder="0,00">
      </div>
    </div>`;
  contenedor.appendChild(div);
  renumerarCajas();
  actualizarNotaBanco();
}

function eliminarCajaChica(btn) {
  btn.closest('.item-caja').remove();
  renumerarCajas();
  actualizarNotaBanco();
}

function renumerarCajas() {
  const cajas = document.querySelectorAll('#lista-cajas .item-caja');
  cajas.forEach((caja, idx) => {
    caja.querySelector('.titulo-caja').textContent = `Caja Chica #${idx + 1}`;
    caja.querySelector('.btn-eliminar').style.display = cajas.length > 1 ? 'inline-block' : 'none';
  });
}

function limpiarBanco() {
  if (tipoBanco === 'copres') {
    document.getElementById('copres-monto').value = '';
    document.getElementById('copres-comision').value = '';
  } else {
    document.getElementById('lista-cajas').innerHTML = '';
    agregarCajaChica();
  }
  actualizarNotaBanco();
}

function actualizarNotaBanco() {
  const alerta = document.getElementById('alerta-comision');

  if (tipoBanco === 'copres') {
    const rawMonto = parsearNumeroAR(document.getElementById('copres-monto').value);
    const rawComision = parsearNumeroAR(document.getElementById('copres-comision').value);
    const tieneDatos = !isNaN(rawMonto);
    const montoEntero = tieneDatos ? Math.round(rawMonto) : 0;
    const comisionEntera = !isNaN(rawComision) ? Math.round(rawComision) : 0;

    if (tieneDatos) {
      const esperada = Math.round(montoEntero * 0.02);
      if (comisionEntera !== esperada) {
        alerta.className = 'alerta-comision alerta-error';
        alerta.textContent = `¡Atención! La comisión ingresada ($${comisionEntera.toLocaleString('es-AR')}) no coincide con el 2% exacto ($${esperada.toLocaleString('es-AR')}).`;
      } else {
        alerta.className = 'alerta-comision alerta-ok';
        alerta.textContent = `✓ Comisión del 2% verificada correctamente.`;
      }
    } else {
      alerta.className = 'alerta-comision';
    }

    const mNum = tieneDatos ? montoEntero.toLocaleString('es-AR', { maximumFractionDigits: 0 }) : 'XXXXX';
    const mLetras = tieneDatos ? numeroALetras(montoEntero) : 'XXXXX';
    const cNum = !isNaN(rawComision) ? comisionEntera.toLocaleString('es-AR', { maximumFractionDigits: 0 }) : 'XXXXX';
    const cLetras = !isNaN(rawComision) ? numeroALetras(comisionEntera) : 'XXXXX';

    document.getElementById('nota-banco').value = `Por medio de la presente solicitamos, tenga a bien transferir de la cuenta fiscal 1183/7 HTC Fondo Permanente Art. 78 Ley 13767, a la cuenta custodio 75020/2 “ Tribunal de Cuentas – Copres ” los importes de PESOS ${mLetras} ($ ${mNum}.-) en concepto de combustible y PESOS ${cLetras} - ($ ${cNum}.-) en concepto de comisión 2%. A la vez solicitamos comunique a VISA BAPRO COPRES, la acreditación de PESOS ${mLetras} ($ ${mNum}.-) en dicho sistema.\n\nRotulo del Organismo: HTDC\n\nCuenta Raíz : 129092843\n\nCUIT del Organismo: 30665708825\n\nSucursal VISA: 423`;
  } else {
    const cajas = document.querySelectorAll('#lista-cajas .item-caja');
    let sumaMontos = 0, sumaComisionesIndividuales = 0, hayAlgunDato = false;

    cajas.forEach(caja => {
      const val = parsearNumeroAR(caja.querySelector('.inp-caja-monto').value);
      const inpCom = caja.querySelector('.inp-caja-comision');
      if (!isNaN(val) && val > 0) {
        hayAlgunDato = true;
        const comTruncada = truncarDosDecimales(val * 0.01);
        inpCom.value = comTruncada.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        sumaMontos = Math.round((sumaMontos + val) * 100) / 100;
        sumaComisionesIndividuales = Math.round((sumaComisionesIndividuales + comTruncada) * 100) / 100;
      } else {
        inpCom.value = '';
      }
    });

    const resumen = document.getElementById('resumen-cajas');
    const comisionDelTotal = truncarDosDecimales(sumaMontos * 0.01);

    if (hayAlgunDato) {
      if (cajas.length > 1) {
        resumen.classList.remove('oculto');
        resumen.innerHTML = `<span><strong>Suma Cajas:</strong> $${sumaMontos.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span> <span><strong>Suma Comisiones:</strong> $${sumaComisionesIndividuales.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span> <span><strong>1% del Total:</strong> $${comisionDelTotal.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>`;
      } else {
        resumen.classList.add('oculto');
      }

      if (cajas.length > 1 && Math.abs(sumaComisionesIndividuales - comisionDelTotal) > 0.001) {
        alerta.className = 'alerta-comision alerta-error';
        alerta.textContent = `⚠️ ¡HACER NOTAS POR SEPARADO! La suma de las comisiones individuales ($${sumaComisionesIndividuales.toLocaleString('es-AR', { minimumFractionDigits: 2 })}) no coincide con el 1% del total ($${comisionDelTotal.toLocaleString('es-AR', { minimumFractionDigits: 2 })}).`;
      } else {
        alerta.className = 'alerta-comision alerta-ok';
        alerta.textContent = cajas.length > 1
          ? `✓ Las comisiones individuales coinciden con el 1% del total. Se pueden unificar en una sola nota.`
          : `✓ Comisión del 1% truncada calculada correctamente.`;
      }
    } else {
      resumen.classList.add('oculto');
      alerta.className = 'alerta-comision';
    }

    const mNum = hayAlgunDato ? sumaMontos.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'XXXXX';
    const mLetras = hayAlgunDato ? numeroALetrasConFraccion(sumaMontos) : 'XXXXX';
    const cNum = hayAlgunDato ? sumaComisionesIndividuales.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'XXXXX';
    const cLetras = hayAlgunDato ? numeroALetrasConFraccion(sumaComisionesIndividuales) : 'XXXXX';

    document.getElementById('nota-banco').value = `Tenemos el agrado de dirigirnos a Usted a efectos de solicitarle tenga a bien transferir la suma de Pesos ${mLetras} ($ ${mNum}.-) de nuestra Cuenta Fiscal N° 1183/7 a la cuenta raíz del Sistema de Caja Chica que este organismo tiene habilitada para el uso de las tarjetas Visa Caja Chica. Asimismo autorizamos a debitar PESOS ${cLetras} ($ ${cNum}), en concepto de comisiones correspondientes a este manejo de nuestra Cuenta Fiscal N° 1183/7.\n\nCuenta Raíz : 1123536304\n\nCUIT del Organismo: 30665708825`;
  }
}

agregarItem('1865');
agregarCajaChica();

// --- SOLAPA 3: RETENCIONES ---
let tipoRetencion = 'Ganancias';

function seleccionarRetencion(tipo, btn) {
  tipoRetencion = tipo;
  document.querySelectorAll('#panel-retenciones .btn-tipo').forEach(b => b.classList.remove('activo'));
  btn.classList.add('activo');

  const esQuincenal = (tipo === 'Ganancias' || tipo === 'SUSS');
  const esSac = (tipo === 'sobre SAC');

  document.getElementById('bloque-quincena').classList.toggle('oculto', !esQuincenal);
  document.getElementById('bloque-sac').classList.toggle('oculto', !esSac);
  document.getElementById('bloque-mes').classList.toggle('oculto', esSac);

  actualizarNotaRetenciones();
}

function limpiarRetenciones() {
  document.getElementById('ret-importe').value = '';
  actualizarNotaRetenciones();
}

function actualizarNotaRetenciones() {
  const mes = document.getElementById('ret-mes').value;
  const anio = document.getElementById('ret-anio').value.trim() || '2026';
  const quincena = document.getElementById('ret-quincena').value;
  const periodoSac = document.getElementById('ret-sac').value;

  const esQuincenal = (tipoRetencion === 'Ganancias' || tipoRetencion === 'SUSS');
  const esSac = (tipoRetencion === 'sobre SAC');

  const conectorConcepto = tipoRetencion.toLowerCase().startsWith('sobre ')
    ? tipoRetencion
    : `de ${tipoRetencion}`;

  let textoPeriodo = '';
  if (esSac) {
    textoPeriodo = `${periodoSac} ${anio}`;
  } else if (esQuincenal) {
    textoPeriodo = `de la ${quincena} de ${mes} ${anio}`;
  } else {
    textoPeriodo = `del mes de ${mes} ${anio}`;
  }

  const rawMonto = parsearNumeroAR(document.getElementById('ret-importe').value);
  const tieneDatos = !isNaN(rawMonto) && rawMonto > 0;

  let mNum = 'XXXXX';
  let mLetras = 'XXXXX';

  if (tieneDatos) {
    const tieneDecimales = (rawMonto % 1 !== 0);
    mNum = rawMonto.toLocaleString('es-AR', {
      minimumFractionDigits: tieneDecimales ? 2 : 0,
      maximumFractionDigits: 2
    });
    mLetras = numeroALetras(rawMonto);
  }

  document.getElementById('nota-retenciones').value = 
`Sr. Director de Administración:
\t\t\tPor medio de la presente solicito la liquidación de las retenciones ${conectorConcepto} ${textoPeriodo} por un importe de PESOS ${mLetras}. ($ ${mNum}.-).`;
}

actualizarNotaRetenciones();
