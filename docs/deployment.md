# Deployment

## Docker

```bash
docker compose up --build
```

Compose starts two services.

- `api`: the backend image on port 4000, with a health check.
- `web`: the site on port 3000. It waits for `api` to be healthy and reaches it at `http://api:4000`.

Build the images on their own:

```bash
docker build -f docker/backend.Dockerfile -t aegis-api .
docker build -f docker/frontend.Dockerfile -t aegis-web .
```

The backend image clones tau2-bench at a pinned commit and builds the reference data. Pass `--build-arg WITH_REFERENCE=0` for a records-only image.

## Environment

| Var | Where | Default | Meaning |
|---|---|---|---|
| `PORT` | backend | `4000` | Listen port. |
| `HOST` | backend | `0.0.0.0` | Listen host. |
| `AEGIS_API_KEY` | backend, frontend server | unset | When set, `/v1/check` needs `Authorization: Bearer <key>`. |
| `AEGIS_CORS_ORIGINS` | backend | `*` | Comma separated origins. |
| `AEGIS_RATE_LIMIT` | backend | `120` | Requests per minute per client. `0` disables. |
| `AEGIS_MAX_BODY_KB` | backend | `1024` | Request body cap. |
| `AEGIS_TRUST_PROXY` | backend | `0` | Read the client IP from `x-forwarded-for`. |
| `AEGIS_DATA_DIR` | backend | `backend/data` | Compact data, results, labels and the LLM cache. |
| `LOG_LEVEL` | backend | `info` | `debug`, `info`, `warn` or `error`. |
| `AEGIS_OFFLINE` | backend scripts | unset | A missing LLM cache entry is an error. |
| `GROQ_API_KEY` | backend scripts | unset | Only to refresh the LLM caches. |
| `AEGIS_API` | frontend server | `http://localhost:4000` | Backend URL for rewrites and the check proxy. |
| `NEXT_PUBLIC_AEGIS_PUBLIC_URL` | frontend build | `http://localhost:4000` | API URL printed in code samples. |

Set `AEGIS_TRUST_PROXY=1` only behind a proxy you control.

## Health checks

- `GET /healthz` returns `{ "ok": true }` while the process runs.
- `GET /readyz` also reports whether the reference data loaded. It returns 503 while shutting down.

The server logs one JSON line per request. It never logs request bodies or keys.

## Shutdown

On SIGTERM or SIGINT, `/readyz` flips to 503, open requests finish, and the process exits. It is forced to exit after 10 seconds.

## Versioning

- The API path carries the version, `v1`. A breaking change means `/v2`.
- The engine version comes from `backend/package.json`. It is in the `aegis-version` header and in `version.engine`.
- The SDK uses its own semver.
- The dataset tag is `tau2-retail@` plus the first 8 characters of the commit.
