# Образ серверної частини (REST API). Збирається з кореня репозиторію:
#   docker build -f server/Dockerfile -t library-registry-server .
FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

# Спершу копіюються лише маніфести – шар із залежностями кешується між збірками
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
RUN npm ci --omit=dev --omit=optional -w server -w shared && npm cache clean --force

COPY shared/ shared/
COPY server/src server/src

WORKDIR /app/server
RUN mkdir -p logs && chown node:node logs
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/health || exit 1

CMD ["node", "src/server.js"]
