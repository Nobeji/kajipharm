# KAJIPharm one-step setup for Windows. Safe to run again: it skips what already exists.
#   powershell -ExecutionPolicy Bypass -File .\setup.ps1
param(
  [string]$PgPassword,            # password of the "postgres" user, needed only if PostgreSQL was already installed
  [int]$PgPort = 5432,
  [int]$Port = 3000,
  [string]$Database = 'kajipharm',
  [switch]$Sample,                # load example medicines into an empty database
  [switch]$NoShortcut
)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Step($text) { Write-Host "`n== $text" -ForegroundColor Green }
function Update-Path {
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
function Invoke-Checked([string]$what, [scriptblock]$command) {
  & $command
  if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE)" }
}
function Install-App([string]$id, [string[]]$extra) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    throw "winget is missing. Install 'App Installer' from the Microsoft Store, then run this script again."
  }
  $wingetArgs = @('install', '--id', $id, '--exact', '--source', 'winget', '--accept-package-agreements', '--accept-source-agreements') + $extra
  Invoke-Checked "Installing $id" { & winget @wingetArgs }
  Update-Path
}

Step 'Node.js'
Update-Path
$nodeOk = (Get-Command node -ErrorAction SilentlyContinue) -and ([int]((node -v).TrimStart('v').Split('.')[0]) -ge 20)
if (-not $nodeOk) { Install-App 'OpenJS.NodeJS.LTS' @() }
node -v

Step 'pnpm'
if (-not (Get-Command pnpm.cmd -ErrorAction SilentlyContinue)) {
  Invoke-Checked 'Installing pnpm' { npm.cmd install -g pnpm@9.15.9 }
  Update-Path
}
pnpm.cmd -v

Step 'PostgreSQL'
$envFile = Join-Path $PSScriptRoot 'backend\.env'
if (-not (Test-Path $envFile)) {
  if (-not (Get-Service 'postgresql*' -ErrorAction SilentlyContinue)) {
    # New install: choose a random password for the "postgres" user. It is saved in backend\.env.
    $chars = [char[]]'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
    $PgPassword = -join (1..24 | ForEach-Object { $chars | Get-Random })
    Write-Host 'Installing PostgreSQL. This takes several minutes; click Yes if Windows asks for permission.'
    Install-App 'PostgreSQL.PostgreSQL.18' @('--override', "--mode unattended --unattendedmodeui none --superpassword $PgPassword --serverport $PgPort")
  }
  elseif (-not $PgPassword) {
    throw 'PostgreSQL is already installed. Run again with: -PgPassword "the password of the postgres user"'
  }
  $encoded = [uri]::EscapeDataString($PgPassword)
  $lines = @(
    "PORT=$Port",
    'HOST=127.0.0.1',
    "DATABASE_URL=postgresql://postgres:$encoded@localhost:$PgPort/$Database",
    'COOKIE_SECURE=false'
  )
  # No byte order mark, so the first line is read correctly.
  [IO.File]::WriteAllLines($envFile, $lines)
  Write-Host 'Created backend\.env'
}
else {
  Write-Host 'backend\.env already exists, keeping it'
  $saved = Select-String -Path $envFile -Pattern '^PORT=(\d+)'
  if ($saved) { $Port = [int]$saved.Matches[0].Groups[1].Value }
}
Get-Service 'postgresql*' -ErrorAction SilentlyContinue | Where-Object Status -ne 'Running' | Start-Service

Step 'Installing packages'
Invoke-Checked 'pnpm install' { pnpm.cmd install --frozen-lockfile }

Step 'Database'
if ($Sample) { Invoke-Checked 'Database setup' { pnpm.cmd --filter '@kajipharm/api' run setup --sample } }
else { Invoke-Checked 'Database setup' { pnpm.cmd run setup } }

Step 'Building'
Invoke-Checked 'Build' { pnpm.cmd run build }

if (-not $NoShortcut) {
  Step 'Desktop shortcut'
  $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'KAJIPharm POS.lnk'))
  $shortcut.TargetPath = Join-Path $PSScriptRoot 'start.cmd'
  $shortcut.WorkingDirectory = $PSScriptRoot
  $shortcut.Save()
  Write-Host 'Created "KAJIPharm POS" on the Desktop'
}

Write-Host "`nSetup finished. Start with start.cmd, then open http://localhost:$Port" -ForegroundColor Green
