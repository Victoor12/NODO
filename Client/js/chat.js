'use strict';

// ─────────────────────────────────────────
//  NODO — chat.js
//  Lógica del chat conectada al servidor
// ─────────────────────────────────────────

const socket = io();

// ─────────────────────────────────────────
//  REFERENCIAS AL DOM
// ─────────────────────────────────────────

const messagesEl = document.getElementById('messages');
const msgInput = document.getElementById('msgInput');
const sendBtn = document.getElementById('sendBtn');
const userList = document.querySelector('.user-list');

// ─────────────────────────────────────────
//  IDENTIFICACIÓN DEL USUARIO
// ─────────────────────────────────────────

const myName = localStorage.getItem('nodoUser');

// Si no hay nombre guardado, regresar al login
if (!myName) {
    window.location.href = './index.html';
}

// ─────────────────────────────────────────
//  CONEXIÓN AL SERVIDOR
// ─────────────────────────────────────────

// Al conectarse, registrar el usuario en el servidor
socket.on('connect', () => {
    msgInput.disabled = false;
    sendBtn.disabled = false;
    msgInput.placeholder = 'Escribe un mensaje...';
    socket.emit('user:join', myName);
});

socket.on('disconnect', () => {
    msgInput.disabled = true;
    sendBtn.disabled = true;
    msgInput.placeholder = 'Conexión perdida. Reconectando...';
});

// ─────────────────────────────────────────
//  INICIALIZACIÓN — recibir historial
// ─────────────────────────────────────────

socket.on('init', ({ messages, users, emergencyProtocol }) => {
    // Limpiar mensajes hardcodeados del HTML
    messagesEl.innerHTML = '';

    // Cargar historial de mensajes
    messages.forEach(msg => renderMessage(msg));

    // Cargar lista de usuarios
    renderUserList(users);

    // Si el protocolo de emergencia está activo, mostrarlo
    if (emergencyProtocol) showEmergencyBanner();

    scrollToBottom();
});

// ─────────────────────────────────────────
//  MENSAJES EN TIEMPO REAL
// ─────────────────────────────────────────

socket.on('message:new', (msg) => {
    renderMessage(msg);
    scrollToBottom();
});

// ─────────────────────────────────────────
//  USUARIOS CONECTADOS
// ─────────────────────────────────────────

socket.on('users:update', (users) => {
    renderUserList(users);
});

// ─────────────────────────────────────────
//  PROTOCOLO DE EMERGENCIA
// ─────────────────────────────────────────

socket.on('emergency:update', (active) => {
    if (active) {
        showEmergencyBanner();
    } else {
        removeEmergencyBanner();
    }
});

// ─────────────────────────────────────────
//  ALERTA GLOBAL
// ─────────────────────────────────────────

socket.on('alert:global', (msg) => {
    // Flash visual en toda la pantalla
    document.body.classList.add('alert-flash');
    setTimeout(() => document.body.classList.remove('alert-flash'), 600);
});

// ─────────────────────────────────────────
//  KICKED — admin te desconectó
// ─────────────────────────────────────────

socket.on('kicked', (reason) => {
    localStorage.removeItem('nodoUser');
    alert(reason);
    window.location.href = './index.html';
});

// ── Admin: apagar servidor ──────────────
socket.on('server:shutdown', (reason) => {
    msgInput.disabled = true;
    sendBtn.disabled = true;
    localStorage.removeItem('nodoUser');
    alert(reason);
    window.location.href = './index.html';
});

// ─────────────────────────────────────────
//  ENVIAR MENSAJE
// ─────────────────────────────────────────

function sendMessage() {
    const text = msgInput.value.trim();
    if (!text) return;

    socket.emit('message:send', text);
    msgInput.value = '';
    msgInput.focus();
}

sendBtn.addEventListener('click', sendMessage);



msgInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

// Fix para móvil
msgInput.addEventListener('touchstart', (e) => {
    e.stopPropagation();
    msgInput.focus();
});

// ─────────────────────────────────────────
//  RENDER — Mensaje
// ─────────────────────────────────────────

function renderMessage(msg) {
    const div = document.createElement('div');

    if (msg.type === 'alert' || msg.type === 'system') {
        // Mensaje del sistema / alerta
        div.className = 'message admin';
        div.innerHTML = `
            <span class="admin-label">
                <i class="bi bi-megaphone-fill"></i>
                Sistema · ${msg.type === 'alert' ? 'Alerta Prioritaria' : 'Mensaje del Sistema'}
            </span>
            <div class="bubble">${escapeHtml(msg.text)}</div>
        `;
    } else if (msg.from === myName) {
        // Mensaje propio
        div.className = 'message me';
        div.innerHTML = `<div class="bubble">${escapeHtml(msg.text)}</div>`;
    } else {
        // Mensaje de otro usuario
        div.className = 'message other';
        div.innerHTML = `
            <span class="user-label">${escapeHtml(msg.from)}</span>
            <div class="bubble">${escapeHtml(msg.text)}</div>
        `;
    }

    messagesEl.appendChild(div);
}

// ─────────────────────────────────────────
//  RENDER — Lista de usuarios
// ─────────────────────────────────────────

function renderUserList(users) {
    userList.innerHTML = '';

    users.forEach(user => {
        const div = document.createElement('div');
        div.className = 'user-item' + (user.name === myName ? ' active' : '');
        div.innerHTML = `
            <span class="dot online"></span>
            ${escapeHtml(user.name)}${user.name === myName ? ' <small>(Tú)</small>' : ''}
        `;
        userList.appendChild(div);
    });
}

// ─────────────────────────────────────────
//  PROTOCOLO DE EMERGENCIA — Banner
// ─────────────────────────────────────────

function showEmergencyBanner() {
    if (document.getElementById('emergencyBanner')) return;

    const banner = document.createElement('span');
    banner.id = 'emergencyBanner';
    banner.className = 'protocol';
    banner.innerHTML = `<i class="bi bi-shield-lock-fill"></i> Protocolo de Emergencia Activo`;
    messagesEl.appendChild(banner);
}

function removeEmergencyBanner() {
    const banner = document.getElementById('emergencyBanner');
    if (banner) banner.remove();
}

// ─────────────────────────────────────────
//  UTILIDADES
// ─────────────────────────────────────────

function scrollToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
