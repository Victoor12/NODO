'use strict';

// ─────────────────────────────────────────
//  NODO — admin.js
//  Panel de administración conectado al servidor vía Socket.io
// ─────────────────────────────────────────

const socket = io(); // Se conecta automáticamente al servidor 

// ─────────────────────────────────────────
//  ESTADO LOCAL
// ─────────────────────────────────────────

let uptimeInterval = null;

// ─────────────────────────────────────────
//  UPTIME — se sincroniza con el servidor
// ─────────────────────────────────────────

function startUptimeSync() {
    // Pedir uptime real al servidor cada segundo
    uptimeInterval = setInterval(() => {
        socket.emit('admin:ping');
    }, 1000);
}

socket.on('admin:pong', ({ uptime, connectedUsers, users }) => {
    const el = document.getElementById('metricUptime');
    if (el) el.textContent = uptime;

    updateUserCount(connectedUsers);
    renderUserTable(users);
});

// ─────────────────────────────────────────
//  ESTADO DEL SERVIDOR 
// ─────────────────────────────────────────

document.getElementById('toggleServerBtn').addEventListener('click', toggleServer);

function toggleServer() {
    const isActive = document.getElementById('serverStatusText').textContent.includes('ACTIVO');

    if (isActive) {
        if (confirm('¿Seguro que quieres apagar el servidor? Todos los usuarios serán desconectados y no podrán mandar mensajes.')) {
            socket.emit('admin:shutdown');
        }
    } else {
        if (confirm('¿Deseas encender de nuevo el servidor y permitir conexiones?')) {
            socket.emit('admin:shutdown');
        }
    }
}

// ─────────────────────────────────────────
//  IP DE NODO
// ─────────────────────────────────────────

socket.on('init', ({ serverIP, isActive }) => {
    const el = document.getElementById('metricIP');
    if (el) el.textContent = serverIP;
    if (isActive !== undefined) updateServerStatusUI(isActive);
});

socket.on('server:status', (isActive) => {
    updateServerStatusUI(isActive);
});

function updateServerStatusUI(isActive) {
    const statusText = document.getElementById('serverStatusText');
    const metricStatus = document.getElementById('metricStatus');
    const pulseDot = document.querySelector('#serverStatusBadge .pulse-dot');
    const iconBtn = document.querySelector('.metric-icon.green');
    
    if (isActive) {
        if (statusText) statusText.textContent = 'SERVIDOR ACTIVO';
        if (metricStatus) metricStatus.textContent = 'Activo';
        if (pulseDot) pulseDot.style.background = '#10b981';
        if (iconBtn) iconBtn.style.color = '';
    } else {
        if (statusText) statusText.textContent = 'SERVIDOR APAGADO';
        if (metricStatus) metricStatus.textContent = 'Apagado';
        if (pulseDot) pulseDot.style.background = '#ef4444';
        if (iconBtn) iconBtn.style.color = '#ef4444';
    }
}

// ─────────────────────────────────────────
//  USUARIOS CONECTADOS
// ─────────────────────────────────────────

// El servidor manda la lista actualizada cada vez que alguien entra o sale
socket.on('users:update', (users) => {
    updateUserCount(users.length);
    renderUserTable(users);
});

function updateUserCount(count) {
    const metricEl = document.getElementById('metricUsers');
    const badgeEl = document.getElementById('userCountBadge');
    if (metricEl) metricEl.textContent = count;
    if (badgeEl) badgeEl.textContent = count === 1 ? '1 en línea' : `${count} en línea`;
}

function renderUserTable(users) {
    const tbody = document.getElementById('userTableBody');
    const emptyEl = document.getElementById('emptyUsers');
    if (!tbody) return;

    tbody.innerHTML = '';

    if (users.length === 0) {
        if (emptyEl) emptyEl.style.display = 'flex';
        return;
    }

    if (emptyEl) emptyEl.style.display = 'none';

    users.forEach(user => {
        const tr = document.createElement('tr');
        tr.setAttribute('data-id', user.id);
        tr.innerHTML = `
            <td>
                <div class="user-cell">
                    <div class="avatar">${user.name.charAt(0).toUpperCase()}</div>
                    <span>${escapeHtml(user.name)}</span>
                </div>
            </td>
            <td><span class="status-pill online"> En línea</span></td>
            <td>${escapeHtml(user.ip)}</td>
            <td>
                <button class="disconnect-btn" onclick="kickUser('${user.id}', '${escapeHtml(user.name)}')">
                    ⊗ Desconectar
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// ─────────────────────────────────────────
//  DESCONECTAR USUARIO 
// ─────────────────────────────────────────

function kickUser(socketId, username) {
    socket.emit('admin:kick', socketId);

    // Animación de salida inmediata
    const row = document.querySelector(`tr[data-id="${socketId}"]`);
    if (row) {
        row.style.transition = 'opacity 0.3s, transform 0.3s';
        row.style.opacity = '0';
        row.style.transform = 'translateX(8px)';
        setTimeout(() => row.remove(), 300);
    }

    addLog('disconnect', `<strong>${escapeHtml(username)}</strong> ha sido desconectado por el administrador`);
}

// ─────────────────────────────────────────
//  ALERTA GLOBAL
// ─────────────────────────────────────────

const alertInput = document.getElementById('alertInput');
const sendAlertBtn = document.getElementById('sendAlertBtn');
const charCount = document.getElementById('charCount');
const feedback = document.getElementById('alertFeedback');

alertInput.addEventListener('input', () => {
    const len = alertInput.value.length;
    charCount.textContent = len;
    sendAlertBtn.disabled = len === 0;
});

function sendAlert() {
    const msg = alertInput.value.trim();
    if (!msg) return;

    // Emitir al servidor — él lo reenvía a todos
    socket.emit('admin:alert', msg);

    // Feedback visual
    if (feedback) {
        feedback.classList.add('show');
        setTimeout(() => feedback.classList.remove('show'), 3500);
    }

    alertInput.value = '';
    charCount.textContent = '0';
    sendAlertBtn.disabled = true;
}

alertInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) sendAlert();
});

document.getElementById('sendAlertBtn').addEventListener('click', sendAlert);

// ─────────────────────────────────────────
//  PROTOCOLO DE EMERGENCIA
// ─────────────────────────────────────────

socket.on('emergency:update', (active) => {

    const el = document.getElementById('emergencyStatus');
    if (el) el.textContent = active ? 'ACTIVO' : 'INACTIVO';
});

// ─────────────────────────────────────────
//  REGISTRO DE ACTIVIDAD (logs en tiempo real)
// ─────────────────────────────────────────

// Nuevo log desde el servidor
socket.on('log:new', (entry) => {
    addLog('connect', entry.action); // reutilizamos addLog del frontend
});

// Logs limpiados desde otro cliente admin
socket.on('logs:cleared', () => {
    const feed = document.getElementById('logFeed');
    if (feed) feed.innerHTML = '';
});

const LOG_ICONS = {
    connect: 'bi-person-check-fill',
    disconnect: 'bi-person-dash-fill',
    message: 'bi-chat-fill',
    alert: 'bi-megaphone-fill',
    system: 'bi-gear-fill',
    server: 'bi-server',
};

function addLog(type, message) {
    const feed = document.getElementById('logFeed');
    if (!feed) return;

    const now = new Date();
    const time = now.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const icon = LOG_ICONS[type] || 'bi-circle-fill';

    const entry = document.createElement('div');
    entry.className = 'log-entry';
    entry.innerHTML = `
        <div class="log-icon ${type}">
            <i class="bi ${icon}"></i>
        </div>
        <div class="log-body">
            <span class="log-msg">${message}</span>
            <span class="log-time">${time}</span>
        </div>
    `;

    feed.insertBefore(entry, feed.firstChild);
}

function clearLogs() {
    socket.emit('admin:clearLogs');
    const feed = document.getElementById('logFeed');
    if (feed) feed.innerHTML = '';
    addLog('system', 'Registro de actividad limpiado por el administrador');
}

// ─────────────────────────────────────────
//  SIDEBAR NAV
// ─────────────────────────────────────────

document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', function (e) {
        if (this.id && this.id.startsWith('nav-')) {
            e.preventDefault();
            document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
            this.classList.add('active');
        }
    });
});

// ─────────────────────────────────────────
//  INICIALIZACIÓN
// ─────────────────────────────────────────

(function init() {
    sendAlertBtn.disabled = true;

    // Iniciar sync de uptime
    startUptimeSync();

    // Recibir logs históricos al conectarse
    socket.on('logs:update', (logs) => {
        const feed = document.getElementById('logFeed');
        if (feed) feed.innerHTML = '';
        logs.forEach(entry => addLog('system', entry.action));
    });
})();

socket.on('connect', () => {
    socket.emit('user:join', 'Admin_Nodo');
    socket.emit('admin:getLogs');
});

// ─────────────────────────────────────────
//  UTILIDADES
// ─────────────────────────────────────────

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}