# Weihnachtsbaum-App: PocketBase-Server + PWA in einem Container.
# Bauen aus dem Repo-Hauptordner:  docker build -f backend/Dockerfile .

# ---------- 1) App bauen ----------
FROM node:22-alpine AS app
WORKDIR /src
# Die App nutzt die Fachregeln aus dem Backend mit
COPY backend/pb_hooks/lib/regeln.js backend/pb_hooks/lib/regeln.js
COPY app/package.json app/package-lock.json app/
RUN cd app && npm ci --no-audit --no-fund
COPY app app
RUN cd app && npm run build

# ---------- 2) Server ----------
FROM alpine:3.22

ARG PB_VERSION=0.40.6
# amd64 für Unraid; für Raspberry Pi o. Ä. beim Bauen --build-arg PB_ARCH=arm64 setzen
ARG PB_ARCH=amd64

RUN apk add --no-cache ca-certificates tzdata unzip wget \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${PB_ARCH}.zip" -O /tmp/pocketbase_${PB_VERSION}_linux_${PB_ARCH}.zip \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/checksums.txt" -O /tmp/checksums.txt \
 && cd /tmp && grep "pocketbase_${PB_VERSION}_linux_${PB_ARCH}.zip" checksums.txt | sha256sum -c - \
 && unzip /tmp/pocketbase_${PB_VERSION}_linux_${PB_ARCH}.zip pocketbase -d /pb \
 && rm /tmp/*.zip /tmp/checksums.txt \
 && apk del unzip

ENV TZ=Europe/Berlin

COPY backend/pb_migrations /pb/pb_migrations
COPY backend/pb_hooks /pb/pb_hooks
COPY --from=app /src/app/dist /pb/pb_public

EXPOSE 8090
VOLUME /pb_data

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8090/api/wb/status || exit 1

CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/pb_data", \
     "--migrationsDir=/pb/pb_migrations", "--hooksDir=/pb/pb_hooks", "--publicDir=/pb/pb_public"]
