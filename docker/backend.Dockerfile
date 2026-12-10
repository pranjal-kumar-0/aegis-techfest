# Build from the repo root: docker build -f docker/backend.Dockerfile .
# --build-arg WITH_REFERENCE=0 builds a records-only image without the tau2 data.
ARG WITH_REFERENCE=1

FROM node:20-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY packages/guard/package.json packages/guard/
COPY examples/package.json examples/
COPY ppt/package.json ppt/
RUN npm ci --workspace backend --include-workspace-root=false

FROM deps AS prod-deps
RUN npm prune --omit=dev --workspace backend

FROM deps AS data-1
ARG TAU2_REF=d92229001ad574251e4696545abcae1e74c3edaf
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
RUN git clone https://github.com/sierra-research/tau2-bench /vendor/tau2-bench \
 && git -C /vendor/tau2-bench checkout "$TAU2_REF"
COPY backend ./backend
ENV TAU2_DIR=/vendor/tau2-bench
RUN npm run preprocess -w backend

FROM node:20-slim AS data-0
RUN mkdir -p /app/backend/data/compact

FROM data-${WITH_REFERENCE} AS data

FROM deps AS build
COPY backend ./backend
RUN npm run build -w backend

FROM node:20-slim AS run
ENV NODE_ENV=production PORT=4000 HOST=0.0.0.0
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*
COPY --from=prod-deps /app/package.json ./package.json
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/backend/package.json backend/package.json
COPY --from=build /app/backend/dist backend/dist
COPY backend/data/cache backend/data/cache
COPY backend/data/results backend/data/results
COPY backend/data/labels backend/data/labels
COPY --from=data /app/backend/data/compact backend/data/compact
RUN chown -R node:node /app
USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 CMD curl -fs http://localhost:4000/healthz || exit 1
CMD ["node", "backend/dist/server.js"]
