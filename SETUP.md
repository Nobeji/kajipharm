# KAJIPharm POS: setup kwenye PC mpya

## Kwa mtumiaji (soma hapa tu)

1. Weka AI kwenye PC yako inayoweza ku-run commands (mfano Claude Code).
2. Mwambie: **"Clone https://github.com/Nobeji/kajipharm.git, soma SETUP.md na uweke mfumo wote."**
3. Windows ikiuliza ruhusa, bonyeza **Yes**.
4. Mfumo ukiwa tayari, fungua http://localhost:3000 na uingie:
   - Username: `kajiadmin`
   - Password: `kajipharm26`
5. Nenda **Settings** na ubadilishe password mara moja.

Kila siku: bonyeza mara mbili **KAJIPharm POS** kwenye Desktop, na usifunge dirisha jeusi ukiwa unafanya kazi.

---

## Instructions for the AI assistant

You are setting up this point of sale on a new Windows 10/11 PC for someone who is not technical.
Do every step yourself, speak to them in Swahili, and only ask them for what only they can do
(accepting a Windows permission prompt, or telling you an existing PostgreSQL password).
You are done when http://localhost:3000 shows the login page and they can sign in.

### 1. Get the code

If the repository is not on the PC yet:

```powershell
winget install --id Git.Git --exact --source winget --accept-package-agreements --accept-source-agreements
```

Open a new terminal so that `git` is found, then:

```powershell
git clone https://github.com/Nobeji/kajipharm.git "$HOME\kajipharm"
```

Keep the folder in a permanent place. Do not leave it in Downloads or a temporary folder.

### 2. Run the setup script

From the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

It installs Node.js, pnpm and PostgreSQL if they are missing, writes `backend\.env`, installs the
packages, creates the database and the admin user, builds the app and puts a shortcut on the Desktop.
It can take 10 to 20 minutes, so run it with a long timeout or in the background. It is safe to run again.

Options:

- `-Sample` loads example medicines. Ask the person first. For a real pharmacy leave it out; the
  system starts empty and they add their own medicines.
- `-PgPassword "..."` is required only when PostgreSQL was already installed. Ask the person for it.
  Do not reset or reinstall an existing PostgreSQL, because it may hold other data.
- `-Port 3001` if something else already uses port 3000. Tell the person the new address.

### 3. Start and check

Run `.\start.cmd` in its own window, so it stays running after your session ends. Then check:

```powershell
Invoke-RestMethod http://localhost:3000/health
```

It must return `ok: True`. Open the page, confirm the login screen appears, and let the person sign in.

### If something fails

| Problem | What to do |
|---|---|
| `winget` not found | Install **App Installer** from the Microsoft Store, then run the script again. |
| `node` or `pnpm` not found after installing | Open a new terminal and run the script again. |
| PostgreSQL installer fails | Run the script in a terminal opened with **Run as administrator**. |
| `password authentication failed` | Delete `backend\.env` and run again with the correct `-PgPassword`. |
| `ECONNREFUSED ...:5432` | Start the service: `Get-Service postgresql* \| Start-Service` (as administrator). |
| `EADDRINUSE` | Another program uses the port. Change `PORT` in `backend\.env`. |

### Manual steps (macOS, Linux, or if the script cannot be used)

Install Node.js 20 or newer, PostgreSQL 14 or newer and pnpm 9. Copy `backend/.env.example` to
`backend/.env`, set the `postgres` password in `DATABASE_URL` and set `PORT=3000`. Then:

```bash
pnpm install --frozen-lockfile
pnpm run setup
pnpm run build
pnpm start
```

Always type `pnpm run setup`. Plain `pnpm setup` is a different, built-in pnpm command.

### Rules

- Never commit `backend/.env`.
- Data is stored in the PostgreSQL database `kajipharm` on this PC. It does not come from GitHub and
  is not sent there.
- To back up: `pg_dump -U postgres -Fc kajipharm -f kajipharm-backup.dump` (pg_dump is in
  `C:\Program Files\PostgreSQL\18\bin`). Offer to set this up once the system works.
- To update later: `git pull`, then run `setup.ps1` again. Existing data and passwords are kept.
