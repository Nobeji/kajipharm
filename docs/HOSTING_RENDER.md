# Kuhost KAJIPharm POS kwenye Render.com

Mfumo huu una Node/Express + PostgreSQL + HttpOnly cookies, kwa hiyo unahitaji Web Service na database (si static hosting pekee). `render.yaml` ipo kwenye root ya repo kwa ajili ya **Blueprint deploy**.

## Njia rahisi: Blueprint (click moja)

1. Push repo hii kwenye GitHub chini ya akaunti yako:
   ```powershell
   cd "D:\ALPHA DOCS\KAJIPHARM"
   git remote set-url origin https://github.com/<YOUR-USER>/kajipharm.git
   git add render.yaml
   git commit -m "Add Render blueprint"
   git push -u origin main
   ```
   (Ikiwa huna repo yako bado:GitHub → **New repository** → `kajipharm` → kisha commands zilizo hapo juu.)

2. Ingia https://dashboard.render.com → **New → Blueprint**
3. Chagua repo `kajipharm` → Render itambua `render.yaml` → **Apply**
4. Subiri ~3–5 dakika hadi `kajipharm-pos` iwe **Live** (`/health` → `ok: true`).
5. Fungua URL ya `kajipharm-pos` (mfano `https://kajipharm-pos.onrender.com`)
6. Login: `kajiadmin` / `kajipharm26` → **Badili password kwenye Settings mara moja.**

`startCommand` inarun `pnpm run setup --sample && pnpm start`: migrations zinatumika, admin anatengenezwa mara ya kwanza pekee, na **sample data (dawa 10 + batches) zinapakiwa tu kama jedwali la `medicines` bado tupu**; data yako haifutiki kwenye redeploy. Ukitaka kuanza bila dawa za mfano, ondoa `--sample` kwenye `render.yaml`.

## Njia ya mwongozo (bila Blueprint)

1. **New → PostgreSQL** → Name `kajipharm-db`, User `kajipharm`, DB `kajipharm` → **Create Database** → nakili **Internal Database URL**.
2. **New → Web Service** → repo `kajipharm`:
   - **Build Command:**
     ```bash
     pnpm install --frozen-lockfile && pnpm run build
     ```
     *(Usiongeze `npm install -g pnpm`: pnpm tayari ipo kwenye Render, na `/usr/lib/node_modules` ni read-only → EROFS.)*
   - **Start Command:**
     ```bash
     pnpm run setup --sample && pnpm start
     ```
   - **Health Check Path:** `/health`
   - **Environment Variables:**
     - `DATABASE_URL` = Internal Database URL kutoka hatua 1
     - `HOST` = `0.0.0.0`
     - `COOKIE_SECURE` = `true`
3. **Create Web Service** → subiri iwe Live → fungua URL → login.

## Vidokezo muhimu
- **`HOST=0.0.0.0`** inahitajika kwa Render (default ya app ni `127.0.0.1`).
- **`COOKIE_SECURE=true`** kwa sababu Render inatoa HTTPS (SETUP.md inasisitiza hili kwa usalama wa cookies).
- Free plan ya Render inalaza service baada ya muda wa kutotumika; ukiwa unatumia kila siku dukani, **Starter plan** ($7/mwezi) inafaa zaidi.
- **Backup:** Render Postgres ina *Backups* kwenye dashboard, au:
  ```bash
  pg_dump "$DATABASE_URL" -Fc -f kajipharm-backup.dump
  ```
- **Update baadaye:** `git push` → Render inajirebuild automatically; `pnpm run setup` inatumia migrations mpya bila kufuta data.
- Usi-commit `backend/.env` kwenye GitHub (ipo kwenye `.gitignore`).
