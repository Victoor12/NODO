// ============================================
//  NODO - Servidor Local de Comunicación
//  SQLite en disco durante la sesión.
//  Al cerrar el servidor, la BD se borra.
// ============================================

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const os = require('os');
const fs = require('fs');
const Database = require('better-sqlite3');
const helmet = require('helmet');
const compression = require('compression');
const xss = require('xss');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = 3000;
const DB_PATH = path.join(__dirname, 'nodo_session.db');

// ─────────────────────────────────────────
//  BASE DE DATOS — SQLite
// ─────────────────────────────────────────

// Limpiar tablas al arrancar (el archivo persiste para el volumen)
const db = new Database(DB_PATH);


// Crear tablas de la sesión
db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id          TEXT PRIMARY KEY,
        name        TEXT NOT NULL,
        ip          TEXT,
        connected_at TEXT
    );

    CREATE TABLE IF NOT EXISTS messages (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        from_user   TEXT NOT NULL,
        text        TEXT NOT NULL,
        type        TEXT DEFAULT 'user',
        timestamp   TEXT
    );

    CREATE TABLE IF NOT EXISTS logs (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        action      TEXT NOT NULL,
        user_name   TEXT,
        timestamp   TEXT
    );
    
    -- Limpiar datos de sesión anterior
    DELETE FROM users;
    DELETE FROM messages;
    DELETE FROM logs;
`);

// Helpers de BD
const dbHelpers = {
    addUser(id, name, ip) {
        const ts = new Date().toLocaleTimeString('es-MX');
        db.prepare(`INSERT OR REPLACE INTO users VALUES (?, ?, ?, ?)`)
            .run(id, name, ip, ts);
    },
    removeUser(id) {
        db.prepare(`DELETE FROM users WHERE id = ?`).run(id);
    },
    getUsers() {
        return db.prepare(`SELECT * FROM users`).all();
    },
    addMessage(from, text, type = 'user') {
        const ts = new Date().toLocaleTimeString('es-MX');
        db.prepare(`INSERT INTO messages (from_user, text, type, timestamp) VALUES (?, ?, ?, ?)`)
            .run(from, text, type, ts);
        // Limitar a 200 mensajes
        db.prepare(`
            DELETE FROM messages WHERE id NOT IN (
                SELECT id FROM messages ORDER BY id DESC LIMIT 200
            )
        `).run();
        return { from, text, type, timestamp: ts };
    },
    getMessages(limit = 50) {
        return db.prepare(`SELECT * FROM messages ORDER BY id DESC LIMIT ?`)
            .all(limit)
            .reverse()
            .map(m => ({ from: m.from_user, text: m.text, type: m.type, timestamp: m.timestamp }));
    },
    addLog(action, userName = 'Sistema') {
        const ts = new Date().toLocaleTimeString('es-MX');
        db.prepare(`INSERT INTO logs (action, user_name, timestamp) VALUES (?, ?, ?)`)
            .run(action, userName, ts);
        // Limitar a 100 logs
        db.prepare(`
            DELETE FROM logs WHERE id NOT IN (
                SELECT id FROM logs ORDER BY id DESC LIMIT 100
            )
        `).run();
        return { action, user: userName, timestamp: ts };
    },
    getLogs() {
        return db.prepare(`SELECT * FROM logs ORDER BY id DESC`).all()
            .map(l => ({ action: l.action, user: l.user_name, timestamp: l.timestamp }));
    },
    clearLogs() {
        db.prepare(`DELETE FROM logs`).run();
    },
    getUserById(id) {
        return db.prepare(`SELECT * FROM users WHERE id = ?`).get(id);
    },
};

// ─────────────────────────────────────────
//  ESTADO EN MEMORIA (solo emergencia)
// ─────────────────────────────────────────

const state = {
    startTime: Date.now(),
    emergencyProtocol: false,
    isActive: true,
};

// ─────────────────────────────────────────
//  UTILIDADES
// ─────────────────────────────────────────

function getServerIP() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) return iface.address;
        }
    }
    return '127.0.0.1';
}

function getUptime() {
    const secs = Math.floor((Date.now() - state.startTime) / 1000);
    const h = String(Math.floor(secs / 3600)).padStart(2, '0');
    const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
}

// ─────────────────────────────────────────
//  APAGADO LIMPIO — borrar BD al cerrar
// ─────────────────────────────────────────

function shutdown() {
    console.log('\n[NODO] Apagando servidor y borrando sesión...');
    try {
        db.prepare('DELETE FROM users').run();
        db.prepare('DELETE FROM messages').run();
        db.prepare('DELETE FROM logs').run();
        db.close();
        console.log('[NODO] Sesión limpia. ✓');
    } catch (e) {
        console.error('[NODO] Error al limpiar:', e.message);
    }
    process.exit(0);
}

process.on('SIGINT', shutdown); // Ctrl+C
process.on('SIGTERM', shutdown); // Kill desde el sistema

// ─────────────────────────────────────────
//  SERVIR FRONTEND
// ─────────────────────────────────────────

app.use(helmet({
    contentSecurityPolicy: false // Desactivado para no bloquear WebSockets en red local
}));
app.use(compression());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../Client')));

app.get('/', (req, res) => res.sendFile(path.join(__dirname, '../Client/index.html')));
app.get('/chat', (req, res) => res.sendFile(path.join(__dirname, '../Client/chat.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, '../Client/admin.html')));

// API REST — estado de nodo
app.get('/api/status', (req, res) => {
    res.json({
        status: state.isActive ? 'active' : 'inactive',
        ip: getServerIP(),
        uptime: getUptime(),
        connectedUsers: dbHelpers.getUsers().length,
        emergencyProtocol: state.emergencyProtocol,
    });
});

// ─────────────────────────────────────────
//  WEBSOCKETS
// ─────────────────────────────────────────

io.on('connection', (socket) => {
    const clientIP = (socket.handshake.headers['x-forwarded-for'] ||
        socket.handshake.address).replace('::ffff:', '');

    // ── 1. Usuario se une ──
    socket.on('user:join', (name) => {
        if (!name || typeof name !== 'string') return;
        const cleanName = xss(name.trim().slice(0, 30));

        if (!state.isActive && cleanName !== 'Admin_Nodo') {
            socket.emit('kicked', 'El servidor está apagado actualmente. No se permiten nuevas conexiones.');
            socket.disconnect(true);
            return;
        }

        dbHelpers.addUser(socket.id, cleanName, clientIP);
        socket.join('general');

        const log = dbHelpers.addLog(`${cleanName} se conectó al nodo`, cleanName);

        // Enviar al nuevo usuario: historial + estado actual
        socket.emit('init', {
            messages: dbHelpers.getMessages(50),
            users: dbHelpers.getUsers(),
            serverIP: getServerIP(),
            emergencyProtocol: state.emergencyProtocol,
            isActive: state.isActive,
        });

        // Notificar a todos
        io.emit('users:update', dbHelpers.getUsers());
        io.emit('log:new', log);

        console.log(`[+] ${cleanName} conectado desde ${clientIP}`);
    });

    // ── 2. Mensaje de chat ───
    socket.on('message:send', (text) => {
        if (!state.isActive) return;
        const user = dbHelpers.getUserById(socket.id);
        if (!user || !text || typeof text !== 'string') return;

        const cleanText = xss(text.trim().slice(0, 500));
        if (!cleanText) return;

        const msg = dbHelpers.addMessage(user.name, cleanText, 'user');
        io.to('general').emit('message:new', msg);
    });

    // ── 3. Admin: alerta global ───
    socket.on('admin:alert', (text) => {
        const user = dbHelpers.getUserById(socket.id);
        if (!user || !text) return;

        const cleanText = xss(text.trim().slice(0, 300));
        const msg = dbHelpers.addMessage('SISTEMA', cleanText, 'alert');

        io.emit('message:new', msg);
        io.emit('alert:global', msg);

        const log = dbHelpers.addLog(`Alerta global: "${cleanText}"`, user.name);
        io.emit('log:new', log);
    });

    // ── 4. Admin: protocolo de emergencia ───
    socket.on('admin:emergency', (active) => {
        state.emergencyProtocol = !!active;

        const text = active
            ? ' PROTOCOLO DE EMERGENCIA ACTIVADO — Reportar estado y ubicación cada 30 minutos'
            : ' Protocolo de emergencia desactivado';

        const msg = dbHelpers.addMessage('SISTEMA', text, 'system');
        io.emit('message:new', msg);
        io.emit('emergency:update', state.emergencyProtocol);

        const user = dbHelpers.getUserById(socket.id);
        const log = dbHelpers.addLog(
            `Protocolo de emergencia ${active ? 'activado' : 'desactivado'}`,
            user?.name
        );
        io.emit('log:new', log);
    });

    // ── 5. Admin: kick usuario ───
    socket.on('admin:kick', (targetId) => {
        const admin = dbHelpers.getUserById(socket.id);
        const target = dbHelpers.getUserById(targetId);
        if (!admin || !target) return;

        io.to(targetId).emit('kicked', 'El administrador te ha desconectado del nodo.');

        const targetSocket = io.sockets.sockets.get(targetId);
        if (targetSocket) targetSocket.disconnect(true);

        const log = dbHelpers.addLog(`${target.name} fue desconectado por el admin`, admin.name);
        io.emit('log:new', log);
    });

    // ── 6. Admin: limpiar logs ───
    socket.on('admin:clearLogs', () => {
        dbHelpers.clearLogs();
        io.emit('logs:cleared');
    });

    // ── 7. Admin: pedir logs ───
    socket.on('admin:getLogs', () => {
        socket.emit('logs:update', dbHelpers.getLogs());
    });

    // ── 8. Admin: ping (uptime) ───
    socket.on('admin:ping', () => {
        socket.emit('admin:pong', {
            uptime: getUptime(),
            connectedUsers: dbHelpers.getUsers().length,
            users: dbHelpers.getUsers(),
        });
    });

    // ── Admin: apagar servidor ───
    socket.on('admin:shutdown', () => {
        const user = dbHelpers.getUserById(socket.id);
        if (!user) return;

        if (state.isActive) {
            state.isActive = false;
            // Notificar a todos antes de apagar
            io.emit('server:shutdown', 'El administrador ha apagado el servidor. La comunicación ha sido deshabilitada.');

            // Desconectar a todos excepto al admin
            const sockets = io.sockets.sockets;
            for (const [sid, s] of sockets.entries()) {
                const u = dbHelpers.getUserById(sid);
                if (u && u.name !== 'Admin_Nodo') {
                    s.disconnect(true);
                }
            }

            db.prepare("DELETE FROM users WHERE name != 'Admin_Nodo'").run();

            const log = dbHelpers.addLog('Servidor APAGADO (Soft Shutdown)', user.name);
            io.emit('log:new', log);
            io.emit('server:status', state.isActive);
            io.emit('users:update', dbHelpers.getUsers());
        } else {
            state.isActive = true;
            const log = dbHelpers.addLog('Servidor ENCENDIDO', user.name);
            io.emit('log:new', log);
            io.emit('server:status', state.isActive);
        }
    });

    // ── 9. Desconexión ───
    socket.on('disconnect', () => {
        const user = dbHelpers.getUserById(socket.id);
        if (!user) return;

        dbHelpers.removeUser(socket.id);

        const log = dbHelpers.addLog(`${user.name} se desconectó`, user.name);
        io.emit('users:update', dbHelpers.getUsers());
        io.emit('log:new', log);

        console.log(`[-] ${user.name} desconectado`);
    });
});

// ─────────────────────────────────────────
//  ARRANCAR
// ─────────────────────────────────────────

server.listen(PORT, '0.0.0.0', () => {
    const ip = getServerIP();
    dbHelpers.addLog('Servidor NODO iniciado');

    console.log('\n=== NODO SERVER ===');
    console.log(`Servidor activo en puerto ${PORT}`);
    console.log(`Local: http://localhost:${PORT}`);
    console.log(`Red local: http://${ip}:${PORT}`);
    console.log(`Base de datos: nodo_session.db (efímera)\n`);
});