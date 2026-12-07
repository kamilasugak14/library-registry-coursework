# Образ клієнтської частини: збірка SPA засобами Vite та роздача статики через nginx.
#   docker build -f client/Dockerfile -t library-registry-client .

# --- етап 1: збірка ---
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY client/package.json client/
RUN npm ci -w client -w shared
COPY shared/ shared/
COPY client/ client/
RUN npm run build -w client

# --- етап 2: веб-сервер ---
FROM nginx:1.27-alpine
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/client/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://localhost/ > /dev/null || exit 1
