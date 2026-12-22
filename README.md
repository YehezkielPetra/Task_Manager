# Task Management System (Kanban Board)

Stack: **React (Vite + Tailwind)** · **FastAPI** · **PostgreSQL (Local)**

Fitur: login/register (JWT), Kanban (`todo` / `in progress` / `done`), history, profil + foto, dark mode, tim (undang, terima, kick, bubarkan), tugas tim, dan hapus akun.

## Cara Menjalankan Secara Lokal (1 Perintah)

Folder ini sudah dilengkapi portable PostgreSQL 16.9 (`.pgsql/`), data directory (`.pgdata/`), virtual environment Python (`backend/.venv/`), dan `client/node_modules/`.

Jalankan di PowerShell dari root folder proyek:

```powershell
.\start-local.ps1
```

Layanan yang aktif:
- **Frontend (React):** http://localhost:5173
- **Backend (FastAPI):** http://localhost:5000
- **API Docs (Swagger):** http://localhost:5000/docs
- **PostgreSQL (Local):** `localhost:5433`, database `task_management` (user/pass: `postgres`/`postgres`)

Untuk menghentikan PostgreSQL lokal:

```powershell
.\stop-local.ps1
```

## Menjalankan Manual (Per Service)

### 1. PostgreSQL Lokal
```powershell
.\.pgsql\bin\pg_ctl.exe -D .pgdata -l .pg.log -o "-p 5433" -w start
```
Tabel (`users`, `teams`, `team_members`, `tasks`) dibuat otomatis oleh FastAPI saat start.

### 2. Backend (FastAPI)
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 5000
```

### 3. Frontend (React)
```powershell
cd client
npm run dev
```
Frontend memakai `http://localhost:5000/api` secara default (ubah dengan `VITE_API_URL` jika perlu).

## Menjalankan Automated Tests (Backend)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
