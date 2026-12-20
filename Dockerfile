# Multi-stage Dockerfile for mvweb (CGo-free Go binary + embedded React SPA)

# Stage 1: Build React SPA with Bun
FROM oven/bun:1-alpine AS frontend
WORKDIR /app/src/web
COPY src/web/package.json src/web/bun.lock* ./
RUN bun install --frozen-lockfile || bun install
COPY src/web/ ./
RUN bun run build

# Stage 2: Build static Go binary (CGo-free)
FROM golang:alpine AS backend
ENV GOTOOLCHAIN=auto
WORKDIR /app/src
COPY src/go.mod src/go.sum ./
RUN go mod download
COPY src/ ./
COPY --from=frontend /app/src/internal/webui/dist ./internal/webui/dist
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/mvweb ./cmd/mvweb

# Stage 3: Minimal runtime image with Git (required for Git integration)
FROM alpine:3
RUN apk add --no-cache git ca-certificates tzdata \
    && adduser -D -u 10001 mvweb \
    && mkdir -p /data /projects \
    && chown -R mvweb:mvweb /data /projects

USER mvweb
WORKDIR /app
COPY --from=backend /out/mvweb /usr/local/bin/mvweb

ENV MVWEB_ADDR=:8080 \
    MVWEB_DB_PATH=/data/mvweb.db \
    MVWEB_PROJECTS_DIR=/projects

VOLUME ["/data", "/projects"]
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/api/v1/health || exit 1

ENTRYPOINT ["/usr/local/bin/mvweb", "serve"]
