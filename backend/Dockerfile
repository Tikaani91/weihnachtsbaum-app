# Weihnachtsbaum-App: PocketBase-Server + (später) die PWA in einem Container.
FROM alpine:3.22

ARG PB_VERSION=0.40.6
# amd64 für Unraid; für Raspberry Pi o. Ä. beim Bauen --build-arg PB_ARCH=arm64 setzen
ARG PB_ARCH=amd64

RUN apk add --no-cache ca-certificates tzdata unzip wget \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${PB_ARCH}.zip" -O /tmp/pb.zip \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/checksums.txt" -O /tmp/checksums.txt \
 && cd /tmp && grep "pocketbase_${PB_VERSION}_linux_${PB_ARCH}.zip" checksums.txt | sha256sum -c - \
 && unzip /tmp/pb.zip pocketbase -d /pb \
 && rm /tmp/pb.zip /tmp/checksums.txt \
 && apk del unzip wget

ENV TZ=Europe/Berlin

COPY pb_migrations /pb/pb_migrations
COPY pb_hooks /pb/pb_hooks
COPY pb_public /pb/pb_public

EXPOSE 8090
VOLUME /pb_data

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8090/api/wb/status || exit 1

CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/pb_data", \
     "--migrationsDir=/pb/pb_migrations", "--hooksDir=/pb/pb_hooks", "--publicDir=/pb/pb_public"]
