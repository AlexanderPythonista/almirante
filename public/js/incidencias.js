// ==================== SISTEMA DE INCIDENCIAS (incidencias.js optimizado) ====================
const API_BASE = '/api';
const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutos (coincide con backend)
const SESSION_WARN_MS = 29 * 60 * 1000; // Aviso 60s antes
const HEARTBEAT_MS = 5 * 60 * 1000; // Ping cada 5 min si la pestaña está visible

let currentRole = null;
let currentUsername = null;
let listaIncidenciasPredefinidas = [];
let cachedData = null;

let timerSesion = null;
let timerAviso = null;
let modalAviso = null;
let activityEventsBound = false;
let heartbeatInterval = null;
let lastActivityReset = 0;

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[m]));
}

async function fetchAPI(endpoint, options = {}) {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    ...options,
  });

  if (response.status === 401) {
    if (currentRole) {
      logout(true);
    }
    throw new Error('Sesión expirada. Por favor, inicie sesión nuevamente.');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Error en la petición');
  }
  return data;
}

async function getAppData(forceRefresh = false) {
  if (!cachedData || forceRefresh) {
    cachedData = await fetchAPI('/data');
  }
  return cachedData;
}

function invalidateAppData() {
  cachedData = null;
}

// ======================== GESTIÓN DE SESIÓN ========================
function iniciarHeartbeat() {
  if (heartbeatInterval) clearInterval(heartbeatInterval);
  heartbeatInterval = setInterval(() => {
    if (currentRole && !document.hidden) {
      fetchAPI('/ping').catch(() => {});
    }
  }, HEARTBEAT_MS);
}

function detenerHeartbeat() {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
}

function reiniciarTemporizadorSesion(force = false) {
  const now = Date.now();
  if (!force && now - lastActivityReset < 10000) return; // Throttle cada 10s
  lastActivityReset = now;

  if (timerSesion) clearTimeout(timerSesion);
  if (timerAviso) clearTimeout(timerAviso);
  if (modalAviso) {
    modalAviso.remove();
    modalAviso = null;
  }

  timerSesion = setTimeout(() => {
    if (modalAviso) modalAviso.remove();
    logout(true);
    showToast('Sesión expirada por inactividad', true);
  }, SESSION_TIMEOUT_MS);

  timerAviso = setTimeout(() => mostrarAvisoSesion(), SESSION_WARN_MS);
}

function mostrarAvisoSesion() {
  if (modalAviso || !currentRole) return;
  modalAviso = document.createElement('div');
  modalAviso.className = 'modal-overlay';
  modalAviso.innerHTML = `
    <div class="confirm-modal" style="max-width:400px;">
      <h3>⏰ Sesión próxima a expirar</h3>
      <p>Tu sesión expirará en 60 segundos. ¿Deseas continuar?</p>
      <div class="confirm-modal-buttons">
        <button id="extenderSesionBtn" class="confirm-btn">✅ Sí, extender</button>
        <button id="cerrarSesionBtn" class="cancel-btn">❌ Cerrar sesión</button>
      </div>
    </div>
  `;
  document.body.appendChild(modalAviso);

  document.getElementById('extenderSesionBtn').addEventListener('click', () => {
    modalAviso?.remove();
    modalAviso = null;
    reiniciarTemporizadorSesion(true);
    fetchAPI('/ping').catch(() => {});
  });

  document.getElementById('cerrarSesionBtn').addEventListener('click', () => {
    modalAviso?.remove();
    modalAviso = null;
    logout();
  });
}

function iniciarTemporizadorGlobal() {
  reiniciarTemporizadorSesion(true);
  if (!activityEventsBound) {
    const eventos = ['click', 'keydown', 'scroll', 'touchstart', 'mousemove'];
    const resetHandler = () => {
      if (currentRole) reiniciarTemporizadorSesion(false);
    };
    eventos.forEach((ev) => window.addEventListener(ev, resetHandler, { passive: true }));
    activityEventsBound = true;
  }
  iniciarHeartbeat();
}

async function checkSession() {
  try {
    const data = await fetchAPI('/me');
    if (data.authenticated) {
      await activateAuthenticatedSession(data.role, data.username, data.cedula);
    }
  } catch {
    showLoginScreen();
  }
}

function showLoginScreen() {
  document.body.classList.remove('panel-active');
  document.getElementById('loginScreen').style.display = 'flex';
  document.getElementById('appPanel').style.display = 'none';
  document.getElementById('mainNavbar').style.display = 'none';
}

async function activateAuthenticatedSession(role, username, cedula) {
  currentRole = role;
  currentUsername = username;
  document.body.classList.add('panel-active');
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('appPanel').style.display = 'block';

  if (role === 'profesor') await renderProfessor();
  else if (role === 'admin') await renderAdmin();
  else if (role === 'representante') await renderRepresentante(cedula || username);

  iniciarTemporizadorGlobal();
}

// ======================== UTILIDADES UI ========================
async function cargarIncidenciasPredefinidas() {
  if (listaIncidenciasPredefinidas.length > 0) return;
  listaIncidenciasPredefinidas = await fetchAPI('/incidencias-predefinidas');
}

function getColorByArticulo(a) {
  if (a <= 30) return 'green';
  if (a <= 90) return 'orange';
  return 'red';
}

function showToast(message, isError = false) {
  const toast = document.createElement('div');
  toast.className = 'toast-notification';
  toast.style.background = isError ? '#dc2626' : '#16a34a';
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3200);
}

function obtenerColorAlumno(cedula, incidents) {
  const incidenciasAlumno = incidents.filter((inc) => inc.studentCedula === cedula);
  if (incidenciasAlumno.length === 0) return 'blue';
  if (incidenciasAlumno.some((inc) => inc.color === 'red')) return 'red';
  if (incidenciasAlumno.some((inc) => inc.color === 'orange')) return 'orange';
  return 'green';
}

function extraerFechaDeNombre(nombreArchivo) {
  const match = String(nombreArchivo || '').match(/(\d{4}-\d{2}-\d{2})/);
  return match ? new Date(`${match[1]}T00:00:00`) : new Date(0);
}

// ======================== DOCUMENTOS ========================
async function cargarDocumentos(cedula, containerId, { includeWord = true } = {}) {
  const container = document.getElementById(containerId);
  if (!container) return;

  try {
    const documentos = await fetchAPI(`/documentos/${encodeURIComponent(cedula)}`);
    const lista = includeWord ? documentos : documentos.filter((doc) => doc.tipo === 'pdf');

    if (lista.length === 0) {
      container.innerHTML = '<h4>📄 Documentos generados</h4><p>No hay documentos generados.</p>';
      return;
    }

    const pdfs = lista.filter((doc) => doc.tipo === 'pdf').sort((a, b) => extraerFechaDeNombre(b.nombre) - extraerFechaDeNombre(a.nombre));
    const words = includeWord
      ? lista.filter((doc) => doc.tipo === 'word').sort((a, b) => extraerFechaDeNombre(b.nombre) - extraerFechaDeNombre(a.nombre))
      : [];

    const ultimoPdf = pdfs[0] || null;
    const otrosPdfs = pdfs.slice(1);
    let html = `<h4>📄 Documentos generados${includeWord ? '' : ' (PDF)'}</h4>`;

    if (ultimoPdf) {
      const nombreMostrado = escapeHtml(
        ultimoPdf.nombre.replace(/^Registro_Incidencia_/, '').replace(/\.pdf$/i, '').replace(/_/g, ' ')
      );
      html += `
        <div style="background:#f8fafc; border-radius:20px; padding:1rem; margin:1rem 0 1.5rem; border:1px solid #e2e8f0;">
          <div style="font-size:0.95rem; font-weight:600; margin-bottom:8px;">${nombreMostrado}</div>
          <iframe src="/api/download?path=${encodeURIComponent(ultimoPdf.ruta)}&inline=true" style="width:100%; height:440px; border:1px solid #ccc; border-radius:12px; margin-bottom:10px;"></iframe>
          <button type="button" class="btn-download" data-ruta="${escapeHtml(ultimoPdf.ruta)}" style="background:#0a2f6c; color:white; border:none; border-radius:30px; padding:0.45rem 1.2rem; cursor:pointer; font-weight:600;">Descargar PDF ampliado</button>
        </div>
      `;
    }

    const resto = [...otrosPdfs, ...words];
    if (resto.length > 0) {
      html += '<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(190px,1fr)); gap:1rem;">';
      for (const doc of resto) {
        const nombreMostrado = escapeHtml(
          doc.nombre.replace(/^Registro_Incidencia_/, '').replace(/\.(doc|pdf)$/i, '').replace(/_/g, ' ')
        );
        if (doc.tipo === 'pdf') {
          html += `
            <div style="background:#f8fafc; border-radius:16px; padding:0.7rem; text-align:center; border:1px solid #e2e8f0;">
              <div style="font-size:0.76rem; font-weight:600; margin-bottom:6px;">${nombreMostrado}</div>
              <iframe src="/api/download?path=${encodeURIComponent(doc.ruta)}&inline=true" style="width:100%; height:150px; border:1px solid #ccc; border-radius:8px; margin-bottom:6px;"></iframe>
              <button type="button" class="btn-download" data-ruta="${escapeHtml(doc.ruta)}" style="background:#0a2f6c; color:white; border:none; border-radius:20px; padding:0.3rem 0.8rem; cursor:pointer; font-size:0.72rem;">Descargar PDF</button>
            </div>
          `;
        } else {
          html += `
            <div style="background:#f8fafc; border-radius:16px; padding:0.9rem; text-align:center; border:1px solid #e2e8f0;">
              <i class="fas fa-file-word" style="font-size:1.8rem; color:#0a2f6c;"></i>
              <div style="margin:0.5rem 0; font-size:0.76rem; font-weight:600;">${nombreMostrado}</div>
              <button type="button" class="btn-download" data-ruta="${escapeHtml(doc.ruta)}" style="background:#0a2f6c; color:white; border:none; border-radius:20px; padding:0.3rem 0.8rem; cursor:pointer; font-size:0.72rem;">Descargar Word</button>
            </div>
          `;
        }
      }
      html += '</div>';
    }

    container.innerHTML = html;
    container.querySelectorAll('.btn-download').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ruta = btn.getAttribute('data-ruta');
        window.open(`/api/download?path=${encodeURIComponent(ruta)}`, '_blank', 'noopener');
      });
    });
  } catch {
    container.innerHTML = '<h4>📄 Documentos generados</h4><p>Error al cargar documentos.</p>';
  }
}

// ======================== MODAL PERFIL ALUMNO (UNIFICADO ADMIN/PROFESOR) ========================
async function mostrarModalPerfilAlumno(cedula, { isAdmin = false } = {}) {
  const initialData = await getAppData();
  const alumno = initialData.students[cedula];
  if (!alumno) return;

  await cargarIncidenciasPredefinidas();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const modalContainer = document.createElement('div');
  modalContainer.className = 'modal-container';
  const selectedIncidencias = new Set();

  function refreshViewByRole() {
    return cargarVistaSegunHash({ isAdmin });
  }

  function mostrarConfirmacionRegistro(incidencias, onConfirm) {
    const confirmOverlay = document.createElement('div');
    confirmOverlay.className = 'confirm-modal-overlay';
    const listHtml = incidencias
      .map((inc) => `<li>Artículo ${inc.articulo} - ${escapeHtml(inc.descripcion)}</li>`)
      .join('');
    confirmOverlay.innerHTML = `
      <div class="confirm-modal">
        <h3>⚠️ Confirmar registro</h3>
        <p>Se registrarán las siguientes incidencias para <strong>${escapeHtml(alumno.nombres)} ${escapeHtml(alumno.apellidos)}</strong>:</p>
        <ul>${listHtml}</ul>
        <p>Se generará automáticamente un documento Word y PDF con estas faltas.</p>
        <div class="confirm-modal-buttons">
          <button type="button" class="confirm-btn">✅ Sí, registrar</button>
          <button type="button" class="cancel-btn">❌ Cancelar</button>
        </div>
      </div>
    `;
    document.body.appendChild(confirmOverlay);
    confirmOverlay.querySelector('.confirm-btn').addEventListener('click', async () => {
      confirmOverlay.remove();
      await onConfirm();
    });
    confirmOverlay.querySelector('.cancel-btn').addEventListener('click', () => confirmOverlay.remove());
  }

  async function registrarIncidencias(incidenciasList) {
    try {
      const result = await fetchAPI('/incidents', {
        method: 'POST',
        body: JSON.stringify({
          studentCedula: cedula,
          incidencias: incidenciasList,
          profesorNombre: currentUsername || (isAdmin ? 'Administrador' : 'Profesor(a)'),
        }),
      });
      invalidateAppData();
      showToast(`${result.count} incidencia(s) registrada(s) correctamente`);
      if (result.wordPath) window.open(`/api/download?path=${encodeURIComponent(result.wordPath)}`, '_blank', 'noopener');
      if (result.pdfPath) window.open(`/api/download?path=${encodeURIComponent(result.pdfPath)}`, '_blank', 'noopener');
      await refreshViewByRole();
    } catch (error) {
      showToast(error.message, true);
    }
  }

  async function actualizarContenidoModal(force = false) {
    const data = await getAppData(force);
    const incidenciasAlumno = data.incidents.filter((inc) => inc.studentCedula === cedula);

    const infoHtml = `
      <div class="profile-info">
        <p><strong><i class="fas fa-user"></i> Nombre:</strong> ${escapeHtml(alumno.nombres)} ${escapeHtml(alumno.apellidos)}</p>
        <p><strong><i class="fas fa-id-card"></i> Cédula:</strong> ${escapeHtml(alumno.cedula)}</p>
        <p><strong><i class="fas fa-door-open"></i> Sección:</strong> ${escapeHtml(alumno.seccion)}</p>
        <p><strong><i class="fas fa-envelope"></i> Correo representante:</strong> ${escapeHtml(alumno.email_representante)}</p>
        <p><strong><i class="fas fa-phone"></i> Teléfono representante:</strong> ${escapeHtml(alumno.telefono_representante || 'No registrado')}</p>
        <p><strong><i class="fas fa-user-friends"></i> Nombre representante:</strong> ${escapeHtml(alumno.nombre_representante || 'No registrado')}</p>
      </div>
    `;

    let incidenciasHtml = '<div class="incidencias-list">';
    if (incidenciasAlumno.length === 0) {
      incidenciasHtml += '<div style="grid-column:1/-1; padding:1rem; background:#f8fafc; border-radius:16px; text-align:center;">✅ Sin incidencias registradas.</div>';
    } else {
      for (const inc of incidenciasAlumno) {
        const colorClass = inc.color === 'green' ? 'green-bg' : inc.color === 'orange' ? 'orange-bg' : 'red-bg';
        const deleteBtn = isAdmin
          ? `<button type="button" class="deleteIncidentBtnAdmin btn-danger btn-sm" data-id="${inc.id}" style="margin-top: 6px;">Eliminar</button>`
          : '';
        incidenciasHtml += `
          <div class="incidencia-card-square ${colorClass}">
            <div class="articulo">Art. ${inc.articulo}</div>
            <div class="descripcion">${escapeHtml(inc.descripcion)}</div>
            <div class="fecha"><i class="far fa-calendar-alt"></i> ${escapeHtml(inc.fecha)}</div>
            ${deleteBtn}
          </div>
        `;
      }
    }
    incidenciasHtml += '</div>';

    let galeriaHtml = '<div class="incidencias-gallery">';
    for (const inc of listaIncidenciasPredefinidas) {
      const color = getColorByArticulo(inc.articulo);
      const colorClass = color === 'green' ? 'green-bg' : color === 'orange' ? 'orange-bg' : 'red-bg';
      const isSelected = selectedIncidencias.has(String(inc.articulo));
      galeriaHtml += `
        <div class="incidencia-card ${colorClass} ${isSelected ? 'selected' : ''}" data-articulo="${inc.articulo}" data-desc="${escapeHtml(inc.descripcion)}">
          <div class="articulo-num">Art. ${inc.articulo}</div>
          <div class="descripcion">${escapeHtml(inc.descripcion)}</div>
        </div>
      `;
    }
    galeriaHtml += '</div>';

    modalContainer.innerHTML = `
      <div class="modal-header">
        <h2><i class="fas fa-user-graduate"></i> ${isAdmin ? 'Incidencias' : 'Perfil'} de ${escapeHtml(alumno.nombres)} ${escapeHtml(alumno.apellidos)}</h2>
        <button type="button" class="close-modal-btn"><i class="fas fa-times"></i> Cerrar</button>
      </div>
      <div class="modal-body">
        ${infoHtml}
        <h3>📋 Incidencias actuales (${incidenciasAlumno.length})</h3>
        ${incidenciasHtml}
        <h3 style="margin-top: 24px;">➕ Agregar nueva incidencia (clic para seleccionar, doble clic para registro rápido)</h3>
        <button type="button" id="registerSelectedBtn" class="register-selected-btn">📌 Registrar seleccionadas (${selectedIncidencias.size})</button>
        ${galeriaHtml}
        <div id="documentosContainer_${escapeHtml(cedula)}" style="margin-top: 1.5rem;"></div>
      </div>
    `;

    modalContainer.querySelector('.close-modal-btn').addEventListener('click', () => overlay.remove());
    cargarDocumentos(cedula, `documentosContainer_${cedula}`, { includeWord: true });

    if (isAdmin) {
      modalContainer.querySelectorAll('.deleteIncidentBtnAdmin').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const id = parseInt(btn.getAttribute('data-id'), 10);
          await fetchAPI(`/incidents/${id}`, { method: 'DELETE' });
          invalidateAppData();
          showToast('Incidencia eliminada correctamente');
          await actualizarContenidoModal(true);
          await refreshViewByRole();
        });
      });
    }

    modalContainer.querySelectorAll('.incidencia-card').forEach((card) => {
      const key = card.getAttribute('data-articulo');
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        if (selectedIncidencias.has(key)) {
          selectedIncidencias.delete(key);
          card.classList.remove('selected');
        } else {
          selectedIncidencias.add(key);
          card.classList.add('selected');
        }
        const btn = modalContainer.querySelector('#registerSelectedBtn');
        if (btn) btn.textContent = `📌 Registrar seleccionadas (${selectedIncidencias.size})`;
      });

      card.addEventListener('dblclick', async (e) => {
        e.stopPropagation();
        const articuloVal = parseInt(card.getAttribute('data-articulo'), 10);
        const descripcionVal = card.getAttribute('data-desc');
        await registrarIncidencias([{ articulo: articuloVal, descripcion: descripcionVal }]);
        await actualizarContenidoModal(true);
      });
    });

    modalContainer.querySelector('#registerSelectedBtn').addEventListener('click', () => {
      if (selectedIncidencias.size === 0) {
        showToast('No has seleccionado ninguna incidencia', true);
        return;
      }
      const seleccionadas = Array.from(selectedIncidencias).map((k) => {
        const art = parseInt(k, 10);
        const found = listaIncidenciasPredefinidas.find((i) => i.articulo === art);
        return { articulo: art, descripcion: found.descripcion };
      });
      mostrarConfirmacionRegistro(seleccionadas, async () => {
        await registrarIncidencias(seleccionadas);
        selectedIncidencias.clear();
        await actualizarContenidoModal(true);
      });
    });
  }

  overlay.appendChild(modalContainer);
  document.body.appendChild(overlay);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });
  await actualizarContenidoModal(false);
}

// ======================== MODALES PROFESORES ========================
function mostrarModalCrearProfesor() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const modal = document.createElement('div');
  modal.className = 'modal-container';
  modal.style.maxWidth = '480px';
  modal.innerHTML = `
    <div class="modal-header">
      <h2><i class="fas fa-chalkboard-teacher"></i> Nuevo Profesor</h2>
      <button type="button" class="close-modal-btn"><i class="fas fa-times"></i> Cerrar</button>
    </div>
    <div class="modal-body">
      <div class="input-group"><label>Usuario</label><input type="text" id="newUserUsername" placeholder="usuario"></div>
      <div class="input-group"><label>Contraseña (mín. 4 caracteres)</label><input type="password" id="newUserPassword" placeholder="contraseña"></div>
      <button type="button" id="saveNewUserBtn" class="btn-primary">Crear Profesor</button>
    </div>
  `;
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  modal.querySelector('.close-modal-btn').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

  modal.querySelector('#saveNewUserBtn').addEventListener('click', async () => {
    const username = document.getElementById('newUserUsername').value.trim();
    const password = document.getElementById('newUserPassword').value.trim();
    if (!username || password.length < 4) {
      showToast('Indica usuario y contraseña (mínimo 4 caracteres)', true);
      return;
    }
    try {
      await fetchAPI('/users', { method: 'POST', body: JSON.stringify({ username, password }) });
      showToast(`Profesor ${username} creado exitosamente`);
      overlay.remove();
    } catch (error) {
      showToast(error.message, true);
    }
  });
}

async function mostrarModalListaProfesores() {
  try {
    const profesores = await fetchAPI('/profesores');
    if (profesores.length === 0) {
      showToast('No hay profesores registrados', true);
      return;
    }

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    const modal = document.createElement('div');
    modal.className = 'modal-container';
    modal.style.maxWidth = '700px';

    const rowsHtml = profesores
      .map(
        (prof) => `
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:10px;"><strong>${escapeHtml(prof.username)}</strong></td>
            <td style="padding:10px;"><span style="background:#e2e8f0; color:#334155; padding:3px 10px; border-radius:20px; font-size:0.78rem;">Cifrada (segura)</span></td>
            <td style="padding:10px;">
              <button type="button" class="change-password-btn btn-secondary" data-id="${prof.id}" data-username="${escapeHtml(prof.username)}">Cambiar contraseña</button>
            </td>
          </tr>
        `
      )
      .join('');

    modal.innerHTML = `
      <div class="modal-header">
        <h2><i class="fas fa-chalkboard-teacher"></i> Profesores Registrados</h2>
        <button type="button" class="close-modal-btn"><i class="fas fa-times"></i> Cerrar</button>
      </div>
      <div class="modal-body">
        <table style="width:100%; border-collapse:collapse; text-align:left;">
          <thead><tr style="background:#f1f5f9;"><th style="padding:10px;">Usuario</th><th style="padding:10px;">Seguridad</th><th style="padding:10px;">Acciones</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    modal.querySelector('.close-modal-btn').addEventListener('click', () => overlay.remove());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

    modal.querySelectorAll('.change-password-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.getAttribute('data-id'), 10);
        const username = btn.getAttribute('data-username');
        overlay.remove();
        mostrarModalCambiarPassword(id, username);
      });
    });
  } catch (error) {
    showToast(error.message, true);
  }
}

function mostrarModalCambiarPassword(profesorId, username) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const modal = document.createElement('div');
  modal.className = 'modal-container';
  modal.style.maxWidth = '440px';
  modal.innerHTML = `
    <div class="modal-header">
      <h2><i class="fas fa-key"></i> Cambiar contraseña</h2>
      <button type="button" class="close-modal-btn"><i class="fas fa-times"></i> Cerrar</button>
    </div>
    <div class="modal-body">
      <p style="margin-bottom:12px;">Profesor: <strong>${escapeHtml(username)}</strong></p>
      <div class="input-group"><label>Nueva contraseña</label><input type="password" id="newPassword" placeholder="Mínimo 4 caracteres"></div>
      <button type="button" id="updatePasswordBtn" class="btn-primary">Actualizar contraseña</button>
    </div>
  `;
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  modal.querySelector('.close-modal-btn').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

  modal.querySelector('#updatePasswordBtn').addEventListener('click', async () => {
    const newPassword = document.getElementById('newPassword').value.trim();
    if (newPassword.length < 4) {
      showToast('La contraseña debe tener al menos 4 caracteres', true);
      return;
    }
    try {
      await fetchAPI(`/profesores/${profesorId}`, {
        method: 'PUT',
        body: JSON.stringify({ password: newPassword }),
      });
      showToast(`Contraseña de ${username} actualizada correctamente`);
      overlay.remove();
    } catch (error) {
      showToast(error.message, true);
    }
  });
}

// ======================== VISTAS SECCIONES (UNIFICADO) ========================
async function cargarVistaSegunHash({ isAdmin = false } = {}) {
  const panel = document.getElementById('appPanel');
  const data = await getAppData();
  const students = data.students;
  const incidents = data.incidents;

  const match = window.location.hash.match(/^#seccion\/(.+)$/);
  if (match) {
    const seccion = decodeURIComponent(match[1]);
    const alumnos = Object.values(students).filter((a) => a.seccion === seccion);

    let alumnosHtml = `<div style="padding:1.5rem; background:#f8fafc; border-radius:20px; text-align:center;">No hay alumnos en la sección ${escapeHtml(seccion)}.</div>`;
    if (alumnos.length > 0) {
      alumnosHtml = '<div class="students-grid">';
      for (const alumno of alumnos) {
        const colorClass = obtenerColorAlumno(alumno.cedula, incidents);
        alumnosHtml += `
          <div class="student-card ${colorClass}-bg">
            <div>
              <h3>${escapeHtml(alumno.nombres)} ${escapeHtml(alumno.apellidos)}</h3>
              <p><i class="fas fa-id-card"></i> ${escapeHtml(alumno.cedula)}</p>
            </div>
            <button type="button" class="viewStudentBtn btn-secondary btn-sm" data-cedula="${escapeHtml(alumno.cedula)}">
              ${isAdmin ? 'Ver incidencias' : 'Ver perfil'}
            </button>
          </div>
        `;
      }
      alumnosHtml += '</div>';
    }

    panel.innerHTML = `
      <button type="button" id="backToSectionsBtn" class="back-btn"><i class="fas fa-arrow-left"></i> Volver a secciones</button>
      <h3>Sección ${escapeHtml(seccion)}</h3>
      ${alumnosHtml}
    `;

    document.getElementById('backToSectionsBtn')?.addEventListener('click', () => {
      window.location.hash = '';
      cargarVistaSegunHash({ isAdmin });
    });

    panel.querySelectorAll('.viewStudentBtn').forEach((btn) => {
      btn.addEventListener('click', () => {
        mostrarModalPerfilAlumno(btn.getAttribute('data-cedula'), { isAdmin });
      });
    });
    return;
  }

  const todasSecciones = [];
  for (let i = 1; i <= 5; i++) {
    for (const letra of ['A', 'B']) todasSecciones.push(`${i}${letra}`);
  }

  let sectionsHtml = '<div class="sections-grid">';
  for (const seccion of todasSecciones) {
    const count = Object.values(students).filter((a) => a.seccion === seccion).length;
    sectionsHtml += `
      <div class="section-card" data-seccion="${seccion}">
        <h3>${seccion}</h3>
        <p>${count} alumno${count !== 1 ? 's' : ''}</p>
      </div>
    `;
  }
  sectionsHtml += '</div>';
  panel.innerHTML = sectionsHtml;

  panel.querySelectorAll('.section-card').forEach((card) => {
    card.addEventListener('click', () => {
      window.location.hash = `seccion/${card.getAttribute('data-seccion')}`;
      cargarVistaSegunHash({ isAdmin });
    });
  });
}

function mostrarModalNuevoAlumno({ isAdmin = false } = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const modal = document.createElement('div');
  modal.className = 'modal-container';
  modal.style.maxWidth = '560px';

  const seccionOptions = [];
  for (let i = 1; i <= 5; i++) {
    for (const letra of ['A', 'B']) seccionOptions.push(`<option value="${i}${letra}">${i}${letra}</option>`);
  }

  modal.innerHTML = `
    <div class="modal-header">
      <h2><i class="fas fa-user-plus"></i> Nuevo Alumno</h2>
      <button type="button" class="close-modal-btn"><i class="fas fa-times"></i> Cerrar</button>
    </div>
    <div class="modal-body">
      <div class="input-group"><label>Nombres *</label><input type="text" id="newNombre" placeholder="Nombres"></div>
      <div class="input-group"><label>Apellidos *</label><input type="text" id="newApellido" placeholder="Apellidos"></div>
      <div class="input-group"><label>Cédula *</label><input type="text" id="newCedula" placeholder="Cédula"></div>
      <div class="input-group"><label>Sección *</label><select id="newSeccion"><option value="">Seleccione una sección</option>${seccionOptions.join('')}</select></div>
      <div class="input-group"><label>Email del representante *</label><input type="email" id="newEmail" placeholder="correo@ejemplo.com"></div>
      <div class="input-group"><label>Teléfono del representante *</label><input type="tel" id="newTelefono" placeholder="0412-1234567"></div>
      <div class="input-group"><label>Nombre del representante *</label><input type="text" id="newNombreRep" placeholder="Nombre completo"></div>
      <button type="button" id="saveNewStudentBtn" class="btn-primary">Guardar alumno</button>
    </div>
  `;

  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  modal.querySelector('.close-modal-btn').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

  modal.querySelector('#saveNewStudentBtn').addEventListener('click', async () => {
    const nombres = document.getElementById('newNombre').value.trim();
    const apellidos = document.getElementById('newApellido').value.trim();
    const cedula = document.getElementById('newCedula').value.trim();
    const seccion = document.getElementById('newSeccion').value;
    const email = document.getElementById('newEmail').value.trim();
    const telefono = document.getElementById('newTelefono').value.trim();
    const nombreRep = document.getElementById('newNombreRep').value.trim();

    if (!nombres || !apellidos || !cedula || !seccion || !email || !telefono || !nombreRep) {
      showToast('Completa todos los campos obligatorios', true);
      return;
    }

    try {
      await fetchAPI('/students', {
        method: 'POST',
        body: JSON.stringify({
          cedula,
          nombres,
          apellidos,
          seccion,
          email_representante: email,
          telefono_representante: telefono,
          nombre_representante: nombreRep,
        }),
      });
      invalidateAppData();
      overlay.remove();
      showToast('Alumno creado exitosamente');
      await cargarVistaSegunHash({ isAdmin });
      await mostrarModalPerfilAlumno(cedula, { isAdmin });
    } catch (error) {
      showToast(error.message, true);
    }
  });
}

// ======================== RENDER POR ROL ========================
async function renderProfessor() {
  const navbar = document.getElementById('mainNavbar');
  navbar.style.display = 'block';
  const buttonsContainer = document.querySelector('.navbar-buttons');
  buttonsContainer.innerHTML = `
    <button type="button" id="navNewStudentBtn" class="nav-btn nav-new">➕ Nuevo alumno</button>
    <button type="button" id="navLogoutBtn" class="nav-btn nav-logout">Cerrar sesión</button>
  `;
  document.getElementById('navNewStudentBtn').addEventListener('click', () => mostrarModalNuevoAlumno({ isAdmin: false }));
  document.getElementById('navLogoutBtn').addEventListener('click', () => logout());

  await cargarVistaSegunHash({ isAdmin: false });
}

async function renderAdmin() {
  const navbar = document.getElementById('mainNavbar');
  navbar.style.display = 'block';
  const buttonsContainer = document.querySelector('.navbar-buttons');
  buttonsContainer.innerHTML = `
    <button type="button" id="navSectionsBtn" class="nav-btn nav-new">📚 Secciones</button>
    <button type="button" id="navNewStudentBtn" class="nav-btn nav-new">➕ Nuevo alumno</button>
    <button type="button" id="navAddUserBtn" class="nav-btn nav-new">➕ Añadir profesor</button>
    <button type="button" id="navViewTeachersBtn" class="nav-btn nav-new">👥 Ver profesores</button>
    <button type="button" id="navHistorialBtn" class="nav-btn nav-new">📜 Historial</button>
    <button type="button" id="navCatalogBtn" class="nav-btn nav-new">📦 Catálogo</button>
    <button type="button" id="navGenerarTxtBtn" class="nav-btn nav-new">📄 Cargar Excel / TXT</button>
    <button type="button" id="navLogoutBtn" class="nav-btn nav-logout">Cerrar sesión</button>
  `;

  document.getElementById('navSectionsBtn').addEventListener('click', () => {
    window.location.hash = '';
    cargarVistaSegunHash({ isAdmin: true });
  });
  document.getElementById('navNewStudentBtn').addEventListener('click', () => mostrarModalNuevoAlumno({ isAdmin: true }));
  document.getElementById('navAddUserBtn').addEventListener('click', mostrarModalCrearProfesor);
  document.getElementById('navViewTeachersBtn').addEventListener('click', mostrarModalListaProfesores);
  document.getElementById('navHistorialBtn').addEventListener('click', mostrarHistorialIncidencias);
  document.getElementById('navCatalogBtn').addEventListener('click', mostrarModalGestionCatalogo);
  document.getElementById('navGenerarTxtBtn').addEventListener('click', mostrarModalGenerarTxt);
  document.getElementById('navLogoutBtn').addEventListener('click', () => logout());

  await cargarVistaSegunHash({ isAdmin: true });
}

window.addEventListener('hashchange', () => {
  if (currentRole === 'profesor') cargarVistaSegunHash({ isAdmin: false });
  else if (currentRole === 'admin') cargarVistaSegunHash({ isAdmin: true });
});

async function renderRepresentante(cedulaAlumno) {
  const navbar = document.getElementById('mainNavbar');
  navbar.style.display = 'block';
  const buttonsContainer = document.querySelector('.navbar-buttons');
  buttonsContainer.innerHTML = `<button type="button" id="navLogoutBtn" class="nav-btn nav-logout">Cerrar sesión</button>`;
  document.getElementById('navLogoutBtn').addEventListener('click', () => logout());

  const panel = document.getElementById('appPanel');
  const data = await getAppData(true);
  const alumno = data.students[cedulaAlumno];
  if (!alumno) {
    panel.innerHTML = '<div style="padding:1.5rem; text-align:center;">Alumno no encontrado.</div>';
    return;
  }

  const incidenciasAlumno = data.incidents.filter((inc) => inc.studentCedula === cedulaAlumno);
  const infoHtml = `
    <div class="profile-info">
      <p><strong><i class="fas fa-user-graduate"></i> Estudiante:</strong> ${escapeHtml(alumno.nombres)} ${escapeHtml(alumno.apellidos)}</p>
      <p><strong><i class="fas fa-id-card"></i> Cédula:</strong> ${escapeHtml(alumno.cedula)}</p>
      <p><strong><i class="fas fa-door-open"></i> Sección:</strong> ${escapeHtml(alumno.seccion)}</p>
      <p><strong><i class="fas fa-envelope"></i> Correo representante:</strong> ${escapeHtml(alumno.email_representante)}</p>
      <p><strong><i class="fas fa-phone"></i> Teléfono representante:</strong> ${escapeHtml(alumno.telefono_representante || 'No registrado')}</p>
      <p><strong><i class="fas fa-user-friends"></i> Nombre representante:</strong> ${escapeHtml(alumno.nombre_representante || 'No registrado')}</p>
    </div>
  `;

  let incidenciasHtml = '<div class="incidencias-list">';
  if (incidenciasAlumno.length === 0) {
    incidenciasHtml += '<div style="grid-column:1/-1; padding:1rem; background:#f8fafc; border-radius:16px; text-align:center;">✅ Sin incidencias registradas.</div>';
  } else {
    for (const inc of incidenciasAlumno) {
      const colorClass = inc.color === 'green' ? 'green-bg' : inc.color === 'orange' ? 'orange-bg' : 'red-bg';
      incidenciasHtml += `
        <div class="incidencia-card-square ${colorClass}">
          <div class="articulo">Art. ${inc.articulo}</div>
          <div class="descripcion">${escapeHtml(inc.descripcion)}</div>
          <div class="fecha">${escapeHtml(inc.fecha)}</div>
        </div>
      `;
    }
  }
  incidenciasHtml += '</div>';

  panel.innerHTML = `${infoHtml}<h3>Incidencias de su representado</h3>${incidenciasHtml}<div id="documentosRepresentante_${escapeHtml(cedulaAlumno)}" style="margin-top: 1.5rem;"></div>`;
  cargarDocumentos(cedulaAlumno, `documentosRepresentante_${cedulaAlumno}`, { includeWord: false });
}

// ======================== HISTORIAL ========================
async function mostrarHistorialIncidencias() {
  try {
    const historial = await fetchAPI('/historial-incidencias');
    if (!historial.length) {
      showToast('No hay incidencias registradas aún');
      return;
    }

    const modalOverlay = document.createElement('div');
    modalOverlay.className = 'modal-overlay';
    const modalContainer = document.createElement('div');
    modalContainer.className = 'modal-container';
    let currentInicio = '';
    let currentFin = '';

    const renderBody = (inicio, fin) => {
      let filtered = historial;
      if (inicio) {
        const start = new Date(`${inicio}T00:00:00`);
        filtered = filtered.filter((inc) => new Date(inc.created_at) >= start);
      }
      if (fin) {
        const end = new Date(`${fin}T23:59:59`);
        filtered = filtered.filter((inc) => new Date(inc.created_at) <= end);
      }

      const grupos = {};
      for (const inc of filtered) {
        const d = String(inc.created_at).split('T')[0];
        if (!grupos[d]) grupos[d] = [];
        grupos[d].push(inc);
      }

      let html = `
        <div style="margin-bottom:20px; display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
          <label>Desde: <input type="date" id="fechaInicio" value="${escapeHtml(inicio)}" style="width:auto; padding:6px 10px;"></label>
          <label>Hasta: <input type="date" id="fechaFin" value="${escapeHtml(fin)}" style="width:auto; padding:6px 10px;"></label>
          <button type="button" id="aplicarFiltroBtn" class="btn-primary" style="width:auto; padding:8px 16px;">Aplicar</button>
          <button type="button" id="limpiarFiltroBtn" class="btn-secondary">Limpiar</button>
        </div>
      `;

      for (const f of Object.keys(grupos).sort().reverse()) {
        const incsDia = grupos[f];
        const fechaLegible = new Date(`${f}T00:00:00`).toLocaleDateString('es-ES', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        });
        html += `<div class="historial-dia"><h3>📅 ${escapeHtml(fechaLegible)} (${incsDia.length})</h3>`;
        for (const inc of incsDia) {
          const estado = inc.activa ? '🟢 Activa' : '🔴 Eliminada';
          const colorFondo = inc.color === 'green' ? '#d1fae5' : inc.color === 'orange' ? '#fed7aa' : '#fee2e2';
          const bordeColor = inc.color === 'green' ? '#10b981' : inc.color === 'orange' ? '#f97316' : '#ef4444';
          const hora = new Date(inc.created_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
          html += `
            <div class="historial-card" style="background:${colorFondo}; border-left:4px solid ${bordeColor};">
              <div><strong>Artículo ${inc.articulo}:</strong> ${escapeHtml(inc.descripcion)}</div>
              <div><strong>Estudiante:</strong> ${escapeHtml(inc.estudiante.nombres)} ${escapeHtml(inc.estudiante.apellidos)} (${escapeHtml(inc.estudiante.cedula)}) - Sección ${escapeHtml(inc.estudiante.seccion)}</div>
              <div><strong>Representante:</strong> ${escapeHtml(inc.estudiante.emailRepresentante)} | Tel: ${escapeHtml(inc.estudiante.telefonoRepresentante || 'No registrado')} | ${escapeHtml(inc.estudiante.nombreRepresentante || 'No registrado')}</div>
              <div><strong>Docente:</strong> ${escapeHtml(inc.profesorNombre || 'No registrado')} | <strong>Hora:</strong> ${escapeHtml(hora)} | <strong>Estado:</strong> ${estado}</div>
            </div>
          `;
        }
        html += '</div>';
      }

      if (filtered.length === 0) html += '<p>No hay incidencias en el rango seleccionado.</p>';
      return html;
    };

    const actualizarModal = () => {
      modalContainer.innerHTML = `
        <div class="modal-header">
          <h2><i class="fas fa-history"></i> Historial completo de incidencias</h2>
          <button type="button" class="close-modal-btn"><i class="fas fa-times"></i> Cerrar</button>
        </div>
        <div class="modal-body">${renderBody(currentInicio, currentFin)}</div>
      `;
      modalContainer.querySelector('.close-modal-btn').addEventListener('click', () => modalOverlay.remove());
      modalContainer.querySelector('#aplicarFiltroBtn')?.addEventListener('click', () => {
        currentInicio = modalContainer.querySelector('#fechaInicio').value;
        currentFin = modalContainer.querySelector('#fechaFin').value;
        actualizarModal();
      });
      modalContainer.querySelector('#limpiarFiltroBtn')?.addEventListener('click', () => {
        currentInicio = '';
        currentFin = '';
        actualizarModal();
      });
    };

    actualizarModal();
    modalOverlay.appendChild(modalContainer);
    document.body.appendChild(modalOverlay);
    modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) modalOverlay.remove(); });
  } catch (error) {
    showToast(error.message, true);
  }
}

// ======================== GESTIÓN DE CATÁLOGO (ADMIN) ========================
async function mostrarModalGestionCatalogo() {
  try {
    const productos = await fetchAPI('/productos');
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    const modal = document.createElement('div');
    modal.className = 'modal-container';
    modal.style.maxWidth = '860px';

    const rows = productos
      .map(
        (prod) => `
          <tr data-id="${prod.id}" style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:8px;">${prod.id}</td>
            <td style="padding:8px;">${escapeHtml(prod.nombre)}</td>
            <td style="padding:8px;">${escapeHtml(prod.categoria)}</td>
            <td style="padding:8px;">$${parseFloat(prod.precio).toFixed(2)}</td>
            <td style="padding:8px;">${prod.stock}</td>
            <td style="padding:8px;">${prod.es_imagen ? '🖼️ Imagen' : '🔤 Icono'}</td>
            <td style="padding:8px; display:flex; gap:6px;">
              <button type="button" class="editProductBtn btn-secondary btn-sm">✏️ Editar</button>
              <button type="button" class="deleteProductBtn btn-danger btn-sm">🗑️ Eliminar</button>
            </td>
          </tr>
        `
      )
      .join('');

    modal.innerHTML = `
      <div class="modal-header">
        <h2><i class="fas fa-boxes"></i> Gestión de Catálogo</h2>
        <button type="button" class="close-modal-btn"><i class="fas fa-times"></i> Cerrar</button>
      </div>
      <div class="modal-body">
        <button type="button" id="addProductBtn" class="btn-primary" style="width:auto; margin-bottom:15px;">➕ Nuevo producto</button>
        <div style="overflow-x:auto;">
          <table style="width:100%; border-collapse:collapse; text-align:left;">
            <thead><tr style="background:#f1f5f9;"><th style="padding:8px;">ID</th><th style="padding:8px;">Nombre</th><th style="padding:8px;">Categoría</th><th style="padding:8px;">Precio</th><th style="padding:8px;">Stock</th><th style="padding:8px;">Tipo</th><th style="padding:8px;">Acciones</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    modal.querySelector('.close-modal-btn').addEventListener('click', () => overlay.remove());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

    modal.querySelector('#addProductBtn').addEventListener('click', () => {
      mostrarFormularioProducto(null, () => { overlay.remove(); mostrarModalGestionCatalogo(); });
    });
    modal.querySelectorAll('.editProductBtn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.closest('tr').getAttribute('data-id'), 10);
        const prod = productos.find((p) => p.id === id);
        mostrarFormularioProducto(prod, () => { overlay.remove(); mostrarModalGestionCatalogo(); });
      });
    });
    modal.querySelectorAll('.deleteProductBtn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = parseInt(btn.closest('tr').getAttribute('data-id'), 10);
        if (confirm('¿Eliminar este producto?')) {
          await fetchAPI(`/productos/${id}`, { method: 'DELETE' });
          showToast('Producto eliminado');
          overlay.remove();
          mostrarModalGestionCatalogo();
        }
      });
    });
  } catch (error) {
    showToast(error.message, true);
  }
}

function mostrarFormularioProducto(producto = null, onSuccess) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const modal = document.createElement('div');
  modal.className = 'modal-container';
  modal.style.maxWidth = '500px';
  const isEdit = producto !== null;

  modal.innerHTML = `
    <div class="modal-header">
      <h2>${isEdit ? 'Editar Producto' : 'Nuevo Producto'}</h2>
      <button type="button" class="close-modal-btn"><i class="fas fa-times"></i> Cerrar</button>
    </div>
    <div class="modal-body">
      <div class="input-group"><label>Nombre</label><input type="text" id="prodNombre" value="${producto ? escapeHtml(producto.nombre) : ''}"></div>
      <div class="input-group"><label>Categoría</label>
        <select id="prodCategoria">
          <option value="uniforme" ${producto?.categoria === 'uniforme' ? 'selected' : ''}>Uniforme</option>
          <option value="accesorio" ${producto?.categoria === 'accesorio' ? 'selected' : ''}>Accesorio</option>
          <option value="libro" ${producto?.categoria === 'libro' ? 'selected' : ''}>Libro</option>
        </select>
      </div>
      <div class="input-group"><label>Precio ($)</label><input type="number" step="0.01" id="prodPrecio" value="${producto ? producto.precio : ''}"></div>
      <div class="input-group"><label>Stock</label><input type="number" id="prodStock" value="${producto ? producto.stock : '0'}"></div>
      <div class="input-group"><label>Tipo de imagen</label>
        <select id="prodTipoImagen">
          <option value="true" ${producto?.es_imagen !== false ? 'selected' : ''}>Archivo de imagen</option>
          <option value="false" ${producto?.es_imagen === false ? 'selected' : ''}>Icono FontAwesome</option>
        </select>
      </div>
      <div class="input-group"><label>Ruta de imagen o clase FontAwesome</label><input type="text" id="prodImagen" value="${producto ? escapeHtml(producto.imagen) : ''}" placeholder="/img/productos/chemiseazul.png"></div>
      <button type="button" id="saveProductBtn" class="btn-primary">Guardar</button>
    </div>
  `;

  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  modal.querySelector('.close-modal-btn').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

  modal.querySelector('#saveProductBtn').addEventListener('click', async () => {
    const nombre = document.getElementById('prodNombre').value.trim();
    const categoria = document.getElementById('prodCategoria').value;
    const precio = parseFloat(document.getElementById('prodPrecio').value);
    const stock = parseInt(document.getElementById('prodStock').value, 10);
    const es_imagen = document.getElementById('prodTipoImagen').value === 'true';
    const imagen = document.getElementById('prodImagen').value.trim();

    if (!nombre || Number.isNaN(precio) || Number.isNaN(stock) || !imagen) {
      showToast('Complete todos los campos correctamente', true);
      return;
    }

    const payload = { nombre, categoria, precio, stock, imagen, es_imagen };
    try {
      if (isEdit) {
        await fetchAPI(`/productos/${producto.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Producto actualizado');
      } else {
        await fetchAPI('/productos', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Producto creado');
      }
      overlay.remove();
      if (onSuccess) onSuccess();
    } catch (error) {
      showToast(error.message, true);
    }
  });
}

// ======================== CARGA EXCEL / TXT ========================
function mostrarModalGenerarTxt() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const modal = document.createElement('div');
  modal.className = 'modal-container';
  modal.style.maxWidth = '680px';
  modal.innerHTML = `
    <div class="modal-header">
      <h2><i class="fas fa-file-excel"></i> Cargar Estudiantes desde Excel</h2>
      <button type="button" class="close-modal-btn"><i class="fas fa-times"></i> Cerrar</button>
    </div>
    <div class="modal-body">
      <div id="dropAreaTxt" style="border: 2px dashed #cbd5e1; border-radius: 20px; padding: 2rem; text-align: center; cursor:pointer; margin-bottom: 1rem;">
        <i class="fas fa-cloud-upload-alt" style="font-size: 2.8rem; color: #0a2f6c;"></i>
        <p style="margin-top: 0.6rem;">Arrastra un archivo Excel (.xlsx) o haz clic para seleccionar</p>
        <input type="file" id="excelFileInputTxt" accept=".xlsx,.xls" style="display: none;">
      </div>
      <div id="progressTxt" style="display: none; text-align: center; margin:10px 0;"><i class="fas fa-spinner fa-pulse"></i> Procesando...</div>
      <div id="resultTxt"></div>
    </div>
  `;
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  modal.querySelector('.close-modal-btn').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

  const dropArea = modal.querySelector('#dropAreaTxt');
  const fileInput = modal.querySelector('#excelFileInputTxt');
  const progressDiv = modal.querySelector('#progressTxt');
  const resultDiv = modal.querySelector('#resultTxt');

  dropArea.addEventListener('click', () => fileInput.click());
  dropArea.addEventListener('dragover', (e) => { e.preventDefault(); dropArea.style.background = '#f0f7ff'; });
  dropArea.addEventListener('dragleave', () => { dropArea.style.background = ''; });
  dropArea.addEventListener('drop', (e) => {
    e.preventDefault();
    dropArea.style.background = '';
    const file = e.dataTransfer.files[0];
    if (file && /\.(xlsx|xls)$/i.test(file.name)) procesarExcelATxt(file, progressDiv, resultDiv);
    else showToast('Selecciona un archivo Excel válido', true);
  });
  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) procesarExcelATxt(e.target.files[0], progressDiv, resultDiv);
  });
}

function procesarExcelATxt(file, progressDiv, resultDiv) {
  const reader = new FileReader();
  reader.onload = async (e) => {
    if (typeof XLSX === 'undefined') {
      showToast('La librería Excel no cargó correctamente', true);
      return;
    }

    const workbook = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
    const todosEstudiantes = [];

    const convertirSeccion = (nombreHoja) => {
      const m = nombreHoja.trim().toUpperCase().match(/(\d+)(?:RO|DO|TO|°)?\s*([AB])/i);
      return m ? `${parseInt(m[1], 10)}${m[2].toUpperCase()}` : nombreHoja.trim().toUpperCase();
    };

    for (const sheetName of workbook.SheetNames) {
      const jsonData = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: '' });
      if (!jsonData || jsonData.length < 4) continue;
      const seccion = convertirSeccion(sheetName);
      for (let i = 3; i < jsonData.length; i++) {
        const row = jsonData[i];
        if (!row || row.length < 4) continue;
        const nombres = String(row[1] || '').trim();
        const apellidos = String(row[2] || '').trim();
        const cedula = String(row[3] || '').trim().replace(/^[VEve]\s*-\s*/, '').replace(/\s/g, '');
        const nombreRep = String(row[4] || '').trim();
        const telefono = String(row[7] || '').trim();
        if (!nombres || !apellidos || !cedula) continue;
        todosEstudiantes.push({
          cedula,
          nombres,
          apellidos,
          seccion,
          telefono_representante: telefono || null,
          nombre_representante: nombreRep || null,
        });
      }
    }

    if (todosEstudiantes.length === 0) {
      progressDiv.style.display = 'none';
      resultDiv.innerHTML = '<div style="color:#dc2626;">No se encontraron estudiantes válidos.</div>';
      return;
    }

    progressDiv.style.display = 'block';
    try {
      const response = await fetchAPI('/students/bulk', {
        method: 'POST',
        body: JSON.stringify({ students: todosEstudiantes }),
      });
      invalidateAppData();
      progressDiv.style.display = 'none';
      resultDiv.innerHTML = `<div style="background:#e6f7e6; padding:1rem; border-radius:16px;">✅ Insertados: ${response.inserted} | 🔄 Actualizados: ${response.updated} | ❌ Errores: ${response.errors.length}</div>`;
      showToast(`Estudiantes procesados: ${response.inserted} nuevos, ${response.updated} actualizados`);
      await cargarVistaSegunHash({ isAdmin: true });
    } catch (err) {
      progressDiv.style.display = 'none';
      resultDiv.innerHTML = `<div style="color:#dc2626;">${escapeHtml(err.message)}</div>`;
    }
  };
  progressDiv.style.display = 'block';
  resultDiv.innerHTML = '';
  reader.readAsArrayBuffer(file);
}

// ======================== LOGOUT & EVENTOS INICIALES ========================
async function logout(skipApi = false) {
  if (!skipApi) {
    try { await fetchAPI('/logout', { method: 'POST' }); } catch {}
  }
  currentRole = null;
  currentUsername = null;
  invalidateAppData();
  window.location.hash = '';
  if (timerSesion) clearTimeout(timerSesion);
  if (timerAviso) clearTimeout(timerAviso);
  if (modalAviso) { modalAviso.remove(); modalAviso = null; }
  detenerHeartbeat();
  showLoginScreen();
}

async function handleLoginSubmit() {
  const role = document.getElementById('roleSelect').value;
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;
  const errorDiv = document.getElementById('loginError');
  const loginBtn = document.getElementById('loginBtn');

  if (!username || !password) {
    errorDiv.textContent = 'Ingresa usuario y contraseña';
    return;
  }

  errorDiv.textContent = '';
  loginBtn.disabled = true;
  try {
    const result = await fetchAPI('/login', {
      method: 'POST',
      body: JSON.stringify({ username, password, role }),
    });
    if (result.success) {
      await activateAuthenticatedSession(result.role, result.username, result.cedula);
    }
  } catch (error) {
    errorDiv.textContent = error.message || 'Error al iniciar sesión';
  } finally {
    loginBtn.disabled = false;
  }
}

document.getElementById('loginBtn')?.addEventListener('click', handleLoginSubmit);
document.getElementById('password')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleLoginSubmit();
});

// Recuperación de contraseña con Telegram Bot
const resetModal = document.getElementById('resetPasswordModal');
document.getElementById('forgotPasswordLink')?.addEventListener('click', (e) => {
  e.preventDefault();
  document.getElementById('resetResult').innerHTML = '';
  document.getElementById('resetCedula').value = '';
  resetModal?.classList.add('show');
});

document.getElementById('cancelResetBtn')?.addEventListener('click', () => resetModal?.classList.remove('show'));
resetModal?.addEventListener('click', (e) => { if (e.target === resetModal) resetModal.classList.remove('show'); });

document.getElementById('submitResetBtn')?.addEventListener('click', async () => {
  const cedula = document.getElementById('resetCedula').value.trim();
  const resultDiv = document.getElementById('resetResult');
  if (!cedula) {
    resultDiv.innerHTML = '<span style="color:#dc2626;">Ingresa la cédula del estudiante.</span>';
    return;
  }
  resultDiv.textContent = 'Generando enlace...';
  try {
    const res = await fetchAPI('/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ cedula }),
    });
    resultDiv.innerHTML = `
      <p style="margin-bottom:10px; color:#15803d;">✅ Enlace generado (válido ${res.expiresInMinutes} min):</p>
      <a href="${escapeHtml(res.telegramUrl)}" target="_blank" rel="noopener noreferrer"
         style="display:inline-block; background:#16a34a; color:white; padding:10px 18px; border-radius:40px; text-decoration:none; font-weight:bold;">
        <i class="fab fa-telegram-plane"></i> Abrir Telegram y recuperar
      </a>
    `;
  } catch (error) {
    resultDiv.innerHTML = `<span style="color:#dc2626;">${escapeHtml(error.message)}</span>`;
  }
});

checkSession();
