# Build from the repo root: docker build -f docker/frontend.Dockerfile .
FROM node:20-slim AS build
WORKDIR /app
ARG NEXT_PUBLIC_AEGIS_PUBLIC_URL=http://localhost:4000
ENV NEXT_PUBLIC_AEGIS_PUBLIC_URL=$NEXT_PUBLIC_AEGIS_PUBLIC_URL NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY packages/guard/package.json packages/guard/
COPY examples/package.json examples/
COPY ppt/package.json ppt/
RUN npm ci
COPY frontend ./frontend
COPY docs ./docs
COPY backend/core ./backend/core
COPY backend/data/results ./backend/data/results
RUN npm run build -w frontend

FROM node:20-slim AS run
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build /app/frontend/.next/standalone ./
COPY --from=build /app/frontend/.next/static ./frontend/.next/static
COPY --from=build /app/frontend/public ./frontend/public
COPY --from=build /app/docs ./docs
USER node
EXPOSE 3000
CMD ["node", "frontend/server.js"]
