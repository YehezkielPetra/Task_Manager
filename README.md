# Task.Flow — Task Management System

Stack: **React (Vite + Tailwind)** · **Supabase (Auth + PostgreSQL + RLS)**

## Running Locally

```powershell
cd client
npm install
npm run dev
```

Make sure `client/.env` contains:
```env
VITE_SUPABASE_URL=https://sjvusttjdaxhluvqawqk.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
```

## Deploying to Vercel

1. Push this repository to GitHub.
2. Import the repo on [vercel.com](https://vercel.com) with **Root Directory** set to `client`.
3. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. Deploy — no separate backend server is required.
