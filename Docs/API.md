# NODO - Documentación de API y WebSockets

Este documento enlista los eventos de WebSocket (Socket.IO) y endpoints REST expuestos por el backend de NODO.

## 1. Endpoints REST Integrados

### **`GET /api/status`**
Retorna el estado de salud y métricas básicas del servidor NODO.

**Respuesta de Ejemplo:**
```json
{
  "status": "active",
  "ip": "192.168.1.50",
  "uptime": "02:15:30",
  "connectedUsers": 4,
  "emergencyProtocol": false
}
```

---

## 2. Eventos de Servidor a Cliente (Socket.IO Emits)

Estos son los eventos que el Frontend debe escuchar para actualizar la interfaz.

| Evento de Socket       | Payload / Parámetros | Descripción                                      |
|------------------------|----------------------|--------------------------------------------------|
| `init`                 | `Object`             | Enviado al conectar, contiene: mensajes previos, lista de usuarios, modo emergencia, etc. |
| `message:new`          | `Object{from,text,type,timestamp}` | Se dispara cada vez que alguien manda un mensaje u ocurre una alerta del sistema. |
| `users:update`         | `Array<User>`        | Envía la lista actualizada de usuarios conectados. |
| `log:new`              | `Object{action...}`  | Añade un registro al historial del administrador de los eventos recientes. |
| `alert:global`         | `Object`             | Notifica a todos los clientes sobre un mensaje prioritario. |
| `emergency:update`     | `Boolean`            | Activa o desactiva el estado visual de emergencia en toda la red. |
| `kicked`               | `String`             | El usuario recibe esta señal si es desconectado a la fuerza de la sesión actual. |

---

## 3. Eventos de Cliente a Servidor (Socket.IO Listens)

El Frontend emite estos eventos para enviar acciones al Servidor. (Todos los datos entrantes de texto y nombre son previamente sanitizados para prevenir XSS).

### Eventos de Usuario Normal
*   **`user:join`** (Name: String): Registra al usuario en la sesión en curso usando el nombre de entrada.
*   **`message:send`** (Text: String): Envía un mensaje al canal público general.

### Eventos de Administrador (Panel Moderador)
*   **`admin:alert`** (Text: String): Hace broadcast a todos los sockets conectados con un banner y un tono sonoro.
*   **`admin:emergency`** (Active: Boolean): Entra o sale de modo alerta de emergencia.
*   **`admin:kick`** (TargetId: String): Expulsa a un Socket según la ID que proporciona el panel.
*   **`admin:getLogs`** / **`admin:clearLogs`**: Gestores de la consola de administrador y la base de datos de auditoría temporal (limitada a 100 filas para rendimiento óptimo).
*   **`admin:shutdown`**: Forza el borrado completo y seguro de BD y apaga el proceso Node.js cerrando la sesión de todos los usuarios.
