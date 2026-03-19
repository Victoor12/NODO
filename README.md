# NODO - Sistema de Comunicación Local en Tiempo Real

NODO es un sistema web de comunicación local diseñado para operar de manera autónoma en una red WiFi sin necesidad de acceso a Internet. Su objetivo es proporcionar un canal de mensajería rápido y seguro durante emergencias o eventos locales.

## Características Principales
- 💬 **Chat en Tiempo Real:** Comunicación instantánea con WebSockets (Socket.IO).
- 🚨 **Protocolo de Emergencia:** Alertas globales y notificaciones críticas con sonido.
- 🎨 **Interfaz Moderna (UI/UX):** Estilo SaaS/Web3 con *Glassmorphism* y Dark Mode.
- 🛡️ **Seguridad:** Protección contra inyecciones SQL y ataques XSS. Uso de Helmet para seguridad HTTP.
- ⚡ **Rendimiento Optimizado:** Compresión GZIP implementada, motor backend asíncrono y base de datos liviana (SQLite).
- 📱 **Diseño Responsivo:** Completamente adaptable a teléfonos móviles (Mobile First).

## Requisitos Previos
- Docker y Docker Compose (Recomendado para "1-Click Deploy")
- Opcionalmente: Node.js (v18+) si deseas ejecutarlo de forma manual sin contenedores.

## Instalación y Despliegue (con Docker)
Esta es la forma recomendada para desplegar NODO en un servidor o computadora (actuará como Nodo principal de la red).

1. Clona o descarga este repositorio en la máquina principal.
2. Abre la terminal en el directorio del proyecto (NODO) y ejecuta el siguiente comando:
   ```bash
   docker-compose up -d --build
   ```
3. El servidor iniciará en el puerto `3000`.

## Uso
Una vez iniciado, otros dispositivos en la misma red WiFi podrán acceder al sistema abriendo su navegador (Chrome, Safari, etc.) e ingresando la dirección IP local de la computadora donde corre el servidor más el puerto 3000. Por ejemplo:
`http://192.168.1.50:3000`

### Panel de Administración
Puedes acceder al panel de moderación ingresando a:  
`http://[IP-DEL-SERVIDOR]:3000/admin`
Desde allí podrás enviar Alertas Globales, activar el Protocolo de Emergencia, expulsar usuarios y monitorear el log de acciones.

## Arquitectura Modular
- **Frontend (Client):** HTML5 Semántico, Vanilla CSS (Estilos independientes de librerías para mayor velocidad) y Vanilla JS interactuando con `Socket.IO-client`.
- **Backend (Server):** Node.js con el framework Express.JS.
- **Base de Datos:** SQLite (`better-sqlite3`), optimizada para almacenar la sesión activa en el archivo efímero `nodo_session.db` con validación exhaustiva.
- **Contenerización:** Docker Compose prepara el entorno aislado mapeando el puerto 3000 y el volumen de SQLite.

## Documentación API
Puedes encontrar la documentación técnica detallada en el archivo `Docs/API.md`

## Licencia
NODO es un proyecto de software libre.
