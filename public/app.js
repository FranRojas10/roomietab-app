let estadoGlobal = {
  usuarios: [],
  cuotas: [],
  divisiones: [],
  pagos: []
};

let usuarioActivoId = 1;
let filtroCategoria = 'TODAS';

const RUTAS_A_VISTA = {
  '/': 'resumen',
  '/cuotas': 'resumen',
  '/roomies': 'balances',
  '/pagos': 'auditoria'
};

const VISTA_A_RUTA = {
  resumen: '/cuotas',
  balances: '/roomies',
  auditoria: '/pagos'
};

document.addEventListener('DOMContentLoaded', () => {
  configurarEventos();
  sincronizarRutaActual();
  cargarEstado();
  setInterval(() => {
    const modalCuotaAbierto = !document.getElementById('modalCuota').classList.contains('hidden');
    const modalPagoAbierto = !document.getElementById('modalPago').classList.contains('hidden');
    const loginAbierto = !document.getElementById('loginView').classList.contains('hidden');
    if (!modalCuotaAbierto && !modalPagoAbierto && !loginAbierto) {
      cargarEstado();
    }
  }, 3000);
});

window.addEventListener('popstate', () => {
  sincronizarRutaActual();
});

function sincronizarRutaActual() {
  const path = window.location.pathname;
  if (path === '/login') {
    mostrarLogin();
    return;
  }
  ocultarLogin(false);
  const vista = RUTAS_A_VISTA[path] || 'resumen';
  activarVista(vista, false);
}

function mostrarLogin() {
  renderizarCuentasRapidasLogin();
  document.getElementById('errorLogin').classList.add('hidden');
  document.getElementById('formLogin').reset();
  const actual = obtenerUsuarioActivo();
  if (actual) {
    const slug = actual.nombre.toLowerCase().replace(/\s+/g, '.');
    document.getElementById('loginCorreo').value = `${slug}@roomietab.mx`;
  }
  document.getElementById('appShell').classList.add('hidden');
  document.getElementById('loginView').classList.remove('hidden');
  window.history.pushState({ vista: 'login' }, '', '/login');
}

function ocultarLogin(pushHistory = true) {
  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');
  if (pushHistory) {
    window.history.pushState({ vista: 'resumen' }, '', '/cuotas');
  }
}

function renderizarCuentasRapidasLogin() {
  const contenedor = document.getElementById('loginQuickList');
  if (!contenedor) return;
  contenedor.innerHTML = estadoGlobal.usuarios.map((u) => `
    <button type="button" class="quick-account-btn" onclick="iniciarSesionRapida(${u.id})">
      <div>
        <strong style="font-size:0.88rem; display:block;">${u.nombre}</strong>
        <span class="field-hint">${u.habitacion}</span>
      </div>
      <span class="role-badge">${u.rol === 'Admin' ? 'Casero / Admin' : u.rol}</span>
    </button>
  `).join('');
}

window.iniciarSesionRapida = function (id) {
  usuarioActivoId = Number(id);
  renderizarSelectorUsuarios();
  renderizarTodo();
  ocultarLogin(true);
};

function activarVista(vista, pushHistory = true) {
  document.querySelectorAll('.hud-tab').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === vista);
  });
  document.querySelectorAll('.view-section').forEach((v) => {
    v.classList.toggle('active', v.id === `view-${vista}`);
  });
  if (pushHistory && VISTA_A_RUTA[vista]) {
    window.history.pushState({ vista }, '', VISTA_A_RUTA[vista]);
  }
}

async function cargarEstado() {
  try {
    const res = await fetch('/api/estado');
    if (!res.ok) throw new Error('Error de red con el servidor');
    estadoGlobal = await res.json();
    renderizarSelectorUsuarios();
    renderizarTodo();
  } catch (err) {
    console.error(err);
  }
}

function obtenerUsuarioActivo() {
  return estadoGlobal.usuarios.find((u) => u.id === Number(usuarioActivoId)) || estadoGlobal.usuarios[0];
}

function renderizarSelectorUsuarios() {
  const select = document.getElementById('selectorUsuario');
  select.innerHTML = estadoGlobal.usuarios
    .map((u) => `<option value="${u.id}" ${u.id === Number(usuarioActivoId) ? 'selected' : ''}>${u.nombre}</option>`)
    .join('');

  const actual = obtenerUsuarioActivo();
  if (actual) {
    document.getElementById('badgeRol').textContent = actual.rol === 'Admin' ? 'Casero / Admin' : actual.rol;
    const esInvitado = actual.rol === 'Invitado';
    document.getElementById('bannerInvitado').classList.toggle('hidden', !esInvitado);
    document.getElementById('btnAbrirCuota').disabled = esInvitado;
  }
}

function renderizarTodo() {
  renderizarKPIs();
  renderizarCuotas();
  renderizarBalances();
  renderizarPagos();
}

function renderizarKPIs() {
  const total = estadoGlobal.cuotas.reduce((acc, c) => acc + c.monto_total, 0);
  const pagado = estadoGlobal.cuotas.reduce((acc, c) => acc + c.monto_pagado, 0);
  const pendiente = total - pagado;

  document.getElementById('kpiTotal').textContent = `$${total.toFixed(2)}`;
  document.getElementById('kpiConteo').textContent = `${estadoGlobal.cuotas.length} cuotas registradas`;
  document.getElementById('kpiPagado').textContent = `$${pagado.toFixed(2)}`;
  document.getElementById('kpiPendiente').textContent = `$${pendiente.toFixed(2)}`;
}

function renderizarCuotas() {
  const grid = document.getElementById('gridCuotas');
  const actual = obtenerUsuarioActivo();
  const esInvitado = actual && actual.rol === 'Invitado';
  const esAdmin = actual && actual.rol === 'Admin';

  const filtradas = filtroCategoria === 'TODAS'
    ? estadoGlobal.cuotas
    : estadoGlobal.cuotas.filter((c) => c.categoria === filtroCategoria);

  if (filtradas.length === 0) {
    grid.innerHTML = '<p class="section-desc">No hay cuotas registradas en esta categoria.</p>';
    return;
  }

  grid.innerHTML = filtradas.map((c) => {
    const porcentaje = Math.min(100, Math.round((c.monto_pagado / c.monto_total) * 100));
    const restante = c.monto_total - c.monto_pagado;
    const adjuntoTexto = c.comprobante_archivo ? c.comprobante_archivo : 'Sin archivo adjunto';

    return `
      <article class="cuota-card">
        <div class="cuota-top">
          <div>
            <span class="cuota-cat">${c.categoria} &middot; ${c.tipo_gasto}</span>
            <h3 class="cuota-title">${c.concepto}</h3>
          </div>
          <span class="status-pill status-${c.estado}">${c.estado.replace('_', ' ')}</span>
        </div>

        <div class="cuota-meta">
          <span class="meta-chip">Division: ${c.division}</span>
          <span class="meta-chip">Adjunto: ${adjuntoTexto}</span>
          <span class="meta-chip">Alta: ${c.autor_nombre}</span>
        </div>

        <div>
          <div style="display:flex; justify-content:space-between; font-size:0.82rem; margin-bottom:6px;">
            <span>Cubierto: <strong class="mono">$${c.monto_pagado}</strong></span>
            <span>Total: <strong class="mono">$${c.monto_total}</strong></span>
          </div>
          <div class="progress-bar">
            <div class="progress-fill" style="width:${porcentaje}%"></div>
          </div>
        </div>

        <div class="cuota-bottom">
          <span class="field-hint">Restante: <strong class="mono">$${restante}</strong></span>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
            ${
              esAdmin
                ? `<button class="btn-close" onclick="eliminarCuota(${c.id})">Eliminar</button>`
                : ''
            }
            ${
              c.estado !== 'PAGADA' && esAdmin
                ? `<button class="btn-primary" style="padding:7px 12px; font-size:0.8rem;" onclick="liquidarRapidoCasero(${c.id}, ${restante})">Marcar pagada</button>`
                : ''
            }
            ${
              c.estado !== 'PAGADA'
                ? `<button class="btn-secondary" ${esInvitado ? 'disabled' : ''} onclick="abrirModalPago(${c.id})">Registrar abono</button>`
                : `<span class="field-hint">Liquidada</span>`
            }
          </div>
        </div>
      </article>
    `;
  }).join('');
}

function renderizarBalances() {
  const grid = document.getElementById('gridRoomies');
  const actual = obtenerUsuarioActivo();
  const esAdmin = actual && actual.rol === 'Admin';

  const tarjetas = estadoGlobal.usuarios.map((u) => {
    const misDivs = estadoGlobal.divisiones.filter((d) => d.usuario_id === u.id);
    const asignado = misDivs.reduce((acc, d) => acc + d.monto_asignado, 0);
    const cubierto = misDivs.reduce((acc, d) => acc + d.monto_cubierto, 0);
    const deuda = Math.max(0, asignado - cubierto);

    return `
      <article class="metric-card">
        <div>
          <span class="cuota-cat">${u.rol === 'Admin' ? 'Casero / Admin' : u.rol} &middot; ${u.habitacion}</span>
          <h3 class="cuota-title" style="margin-bottom:12px;">${u.nombre}</h3>
        </div>
        <div style="display:flex; flex-direction:column; gap:6px; font-size:0.86rem;">
          <div style="display:flex; justify-content:space-between;">
            <span class="text-secondary">Total asignado:</span>
            <strong class="mono">$${asignado.toFixed(2)}</strong>
          </div>
          <div style="display:flex; justify-content:space-between;">
            <span class="text-secondary">Total pagado:</span>
            <strong class="mono text-success">$${cubierto.toFixed(2)}</strong>
          </div>
          <div style="display:flex; justify-content:space-between; padding-top:8px; border-top:1px solid var(--border-subtle);">
            <span>Saldo por liquidar:</span>
            <strong class="mono ${deuda > 0 ? 'text-warning' : 'text-success'}">$${deuda.toFixed(2)}</strong>
          </div>
        </div>
      </article>
    `;
  }).join('');

  const formNuevoUsuario = esAdmin ? `
    <article class="metric-card action-card">
      <div>
        <span class="cuota-cat">Administracion</span>
        <h3 class="cuota-title" style="margin-bottom:10px;">Alta de integrante</h3>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <input type="text" id="nuevoNombreUser" placeholder="Nombre completo" style="padding:8px; border:1px solid var(--border-strong); border-radius:6px;" />
          <input type="text" id="nuevaHabUser" placeholder="Habitacion o area" style="padding:8px; border:1px solid var(--border-strong); border-radius:6px;" />
          <select id="nuevoRolUser" style="padding:8px; border:1px solid var(--border-strong); border-radius:6px;">
            <option value="Roomie">Roomie</option>
            <option value="Invitado">Invitado</option>
            <option value="Admin">Admin</option>
          </select>
          <button type="button" class="btn-primary" onclick="crearUsuario()">Guardar integrante</button>
        </div>
      </div>
    </article>
  ` : '';

  grid.innerHTML = tarjetas + formNuevoUsuario;
}

function renderizarPagos() {
  const tbody = document.getElementById('tablaPagosBody');
  if (estadoGlobal.pagos.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-secondary">Aun no se han registrado abonos nuevos en esta sesion.</td></tr>';
    return;
  }

  tbody.innerHTML = estadoGlobal.pagos.map((p) => `
    <tr>
      <td class="mono">#PAG-${String(p.id).padStart(3, '0')}</td>
      <td>${p.fecha_pago}</td>
      <td><strong>${p.cuota_concepto}</strong></td>
      <td>${p.pagador_nombre}</td>
      <td class="mono">${p.archivo_comprobante}</td>
      <td class="text-right mono text-success">$${Number(p.monto).toFixed(2)}</td>
    </tr>
  `).join('');
}

function configurarEventos() {
  document.querySelectorAll('.hud-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activarVista(btn.dataset.view, true);
    });
  });

  document.getElementById('btnAbrirLogin').addEventListener('click', () => {
    mostrarLogin();
  });

  document.getElementById('btnVolverPanel').addEventListener('click', () => {
    ocultarLogin(true);
  });

  document.getElementById('formLogin').addEventListener('submit', (e) => {
    e.preventDefault();
    const errorBox = document.getElementById('errorLogin');
    errorBox.classList.add('hidden');

    const correo = document.getElementById('loginCorreo').value.trim().toLowerCase();
    const pass = document.getElementById('loginPassword').value.trim();

    if (!correo || !pass) {
      errorBox.textContent = 'Ingresa tu correo o usuario y tu contrasena.';
      errorBox.classList.remove('hidden');
      return;
    }

    if (pass !== '1234' && pass !== 'roomie2026') {
      errorBox.textContent = 'Contrasena incorrecta. Usa la clave de demostracion 1234.';
      errorBox.classList.remove('hidden');
      return;
    }

    const encontrado = estadoGlobal.usuarios.find((u) => {
      const slug = u.nombre.toLowerCase().replace(/\s+/g, '.');
      return correo.includes(slug) || correo.includes(u.nombre.toLowerCase().split(' ')[0]);
    });

    if (encontrado) {
      usuarioActivoId = encontrado.id;
    }

    renderizarSelectorUsuarios();
    renderizarTodo();
    ocultarLogin(true);
  });

  document.getElementById('selectorUsuario').addEventListener('change', (e) => {
    usuarioActivoId = Number(e.target.value);
    renderizarSelectorUsuarios();
    renderizarTodo();
  });

  document.querySelectorAll('.filter-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      filtroCategoria = pill.dataset.filter;
      renderizarCuotas();
    });
  });

  document.getElementById('btnAbrirCuota').addEventListener('click', () => {
    document.getElementById('formCuota').reset();
    document.getElementById('errorCuota').classList.add('hidden');
    document.getElementById('boxDivisionCustom').classList.add('hidden');
    document.getElementById('inputArchivoCuota').disabled = true;
    document.getElementById('modalCuota').classList.remove('hidden');
  });

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.close).classList.add('hidden');
    });
  });

  document.getElementById('selectDivision').addEventListener('change', (e) => {
    const box = document.getElementById('boxDivisionCustom');
    const label = document.getElementById('labelDivisionCustom');
    if (e.target.value === 'Equitativa') {
      box.classList.add('hidden');
    } else {
      box.classList.remove('hidden');
      label.textContent = e.target.value === 'Porcentaje'
        ? 'Porcentaje por integrante (debe sumar 100%)'
        : 'Monto exacto por integrante (debe sumar el monto total)';
    }
  });

  document.getElementById('selectComprobante').addEventListener('change', (e) => {
    const input = document.getElementById('inputArchivoCuota');
    if (e.target.value === 'SinImagen') {
      input.disabled = true;
      input.value = '';
    } else {
      input.disabled = false;
      input.value = e.target.value === 'PDF' ? 'factura_servicio.pdf' : 'ticket_pago.jpg';
    }
  });

  document.getElementById('formCuota').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorBox = document.getElementById('errorCuota');
    errorBox.classList.add('hidden');

    const payload = {
      usuarioId: usuarioActivoId,
      concepto: document.getElementById('inputConcepto').value,
      monto: document.getElementById('inputMonto').value,
      categoria: document.getElementById('selectCategoria').value,
      tipoGasto: document.getElementById('selectTipoGasto').value,
      division: document.getElementById('selectDivision').value,
      comprobanteTipo: document.getElementById('selectComprobante').value,
      comprobanteArchivo: document.getElementById('inputArchivoCuota').value,
      porcentajes: [
        Number(document.getElementById('splitUser1').value),
        Number(document.getElementById('splitUser2').value)
      ]
    };

    const res = await fetch('/api/cuotas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) {
      errorBox.textContent = data.error;
      errorBox.classList.remove('hidden');
      return;
    }

    document.getElementById('modalCuota').classList.add('hidden');
    await cargarEstado();
  });

  document.getElementById('formPago').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorBox = document.getElementById('errorPago');
    errorBox.classList.add('hidden');

    const payload = {
      usuarioId: usuarioActivoId,
      cuotaId: Number(document.getElementById('pagoCuotaId').value),
      montoAbono: Number(document.getElementById('inputMontoAbono').value),
      archivoComprobante: document.getElementById('inputArchivoPago').value
    };

    const res = await fetch('/api/pagos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) {
      errorBox.textContent = data.error;
      errorBox.classList.remove('hidden');
      return;
    }

    document.getElementById('modalPago').classList.add('hidden');
    await cargarEstado();
  });

  document.getElementById('btnResetDemo').addEventListener('click', async () => {
    await fetch('/api/reset', { method: 'POST' });
    await cargarEstado();
  });
}

window.abrirModalPago = function (cuotaId) {
  const cuota = estadoGlobal.cuotas.find((c) => c.id === cuotaId);
  if (!cuota) return;

  const restante = cuota.monto_total - cuota.monto_pagado;
  document.getElementById('pagoCuotaId').value = cuota.id;
  document.getElementById('pagoConceptoTitulo').textContent = `${cuota.concepto} (${cuota.categoria})`;
  document.getElementById('pagoSaldoInfo').textContent = `Pendiente: $${restante}`;
  document.getElementById('inputMontoAbono').value = restante;
  document.getElementById('inputArchivoPago').value = 'comprobante_pago.pdf';
  document.getElementById('errorPago').classList.add('hidden');
  document.getElementById('modalPago').classList.remove('hidden');
};

window.eliminarCuota = async function (cuotaId) {
  const res = await fetch(`/api/cuotas/${cuotaId}?actorId=${usuarioActivoId}`, { method: 'DELETE' });
  if (res.ok) {
    await cargarEstado();
  }
};

window.crearUsuario = async function () {
  const nombre = document.getElementById('nuevoNombreUser').value;
  const habitacion = document.getElementById('nuevaHabUser').value;
  const rol = document.getElementById('nuevoRolUser').value;

  const res = await fetch('/api/usuarios', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ actorId: usuarioActivoId, nombre, rol, habitacion })
  });
  const data = await res.json();
  if (!res.ok) {
    alert(data.error);
    return;
  }
  await cargarEstado();
};

window.liquidarRapidoCasero = async function (cuotaId, restante) {
  const res = await fetch('/api/pagos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      usuarioId: usuarioActivoId,
      cuotaId,
      montoAbono: restante,
      archivoComprobante: 'validacion_casero.pdf'
    })
  });
  if (res.ok) await cargarEstado();
};
