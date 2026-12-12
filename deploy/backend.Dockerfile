FROM golang:1.26-bookworm AS build
WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 go build -p 2 -trimpath -ldflags="-s -w" -o /out/ ./cmd/api ./cmd/worker
RUN curl -fsSL --retry 3 https://github.com/pressly/goose/releases/download/v3.30.2/goose_linux_x86_64 -o /out/goose \
    && chmod 0755 /out/goose

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /out/ /usr/local/bin/
COPY backend/db/migrations/ ./migrations/
USER 10001:10001
CMD ["api"]
