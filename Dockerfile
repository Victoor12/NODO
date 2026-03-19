# NODO – Dockerfile 
FROM node:20-alpine

WORKDIR /app

# Dependencias necesarias para compilar better-sqlite3
RUN apk add --no-cache python3 make g++

# 1. Copiar manifiestos e instalar dependencias
COPY Server/package*.json ./Server/
RUN cd Server && npm install --omit=dev

# 2. Copiar código fuente
COPY Server/ ./Server/
COPY Client/ ./Client/

# 3. Puerto por defecto
EXPOSE 3000

# 4. Arrancar servidor
CMD ["node", "Server/index.js"]