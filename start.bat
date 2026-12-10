@echo off
setlocal
cd /d "%~dp0"

if not exist "node_modules" (
  echo Installing dependencies...
  call npm install --no-audit --no-fund || exit /b 1
)

if /i "%~1"=="dev" (
  if not "%~2"=="" set "PORT=%~2"
  echo Starting Checkpoint in dev mode...
  call npm run dev
  exit /b %errorlevel%
)

if not exist "dist" (
  echo Building app...
  call npm run build || exit /b 1
)

set "NODE_ENV=production"
if not "%~1"=="" (
  set "PORT=%~1"
  call npx tsx server.ts --port %~1
) else (
  call npx tsx server.ts
)
