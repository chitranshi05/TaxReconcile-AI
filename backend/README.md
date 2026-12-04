# Tax Reconcile-AI backend

## Local setup

Use Python 3.13, then run these commands from this `backend` directory:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Set `JWT_SECRET_KEY` in `.env` to a unique random value of at least 32
characters. Generate one with:

```powershell
python -c "import secrets; print(secrets.token_hex(32))"
```

Configure `MONGODB_URL` and `DATABASE_NAME` for the MongoDB instance that
should hold application data. The server creates the required indexes during
startup and will not be ready until MongoDB is reachable. Configure
`CORS_ORIGINS` for the frontend origins and `MAX_UPLOAD_BYTES` for the upload
limit. Never commit `.env` or use the sample JWT key.

Start the API from this directory so runtime paths and settings are consistent:

```powershell
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Uploads are stored in `UPLOAD_DIR` (default: `backend/uploads`). Ensure that
directory is writable and persisted by the deployment. CSV, XLSX, and JSON
statements are supported for preview and transaction processing. Legacy XLS
and PDF statements are not accepted. Dashboard review uploads expire after 24
hours if they are not processed or cancelled. Reconciliation reports are
available as XLSX and PDF.

## Deploy to Render

The repository-root `render.yaml` defines the FastAPI backend and the Vite
frontend. In Render, create a Blueprint from the repository and provide
`MONGODB_URL` when prompted. Use a reachable MongoDB connection string (for
example, MongoDB Atlas); Render does not provide a managed MongoDB service.
Configure the database user's permissions and network access so the backend
can connect.

The Blueprint generates `JWT_SECRET_KEY`, configures the frontend API URL as
`https://tax-reconcile-api.onrender.com`, and allows the default frontend origin
(`https://tax-reconcile-frontend.onrender.com`). If you change the frontend
or backend service name, update `VITE_API_BASE_URL` in `render.yaml` and
`CORS_ORIGINS` on the backend to the exact deployed URLs, including
`https://`.

Render's default filesystem is ephemeral. Uploaded source files will be lost
after a restart or deploy unless persistent storage is configured. To preserve
them, attach a persistent disk to the backend at
`/opt/render/project/src/backend/uploads` (Render persistent disks require a
paid web-service plan). Before syncing the Blueprint, change the backend's
`plan: free` to a paid web-service plan. The Blueprint already sets
`UPLOAD_DIR` to the mount path; no code or environment change is needed after
attaching the disk.

The frontend is built as a static site and uses the backend hostname supplied
by the Blueprint. If deploying the frontend separately, set
`VITE_API_BASE_URL` to the backend's public URL; the application accepts either
the full `https://...` URL or just the hostname.

## Tests

Install test dependencies and run the complete backend suite from this
directory:

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest -q
```

Tests replace the MongoDB client with `mongomock` and use a fresh in-memory
database per test. They do not connect to the configured MongoDB server.
