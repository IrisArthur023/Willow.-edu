@echo off
setlocal
cd /d "%~dp0"

set "PYTHON="
if exist ".venv\Scripts\python.exe" set "PYTHON=%CD%\.venv\Scripts\python.exe"
if not defined PYTHON if exist "venv\Scripts\python.exe" set "PYTHON=%CD%\venv\Scripts\python.exe"

if not defined PYTHON (
  echo Python virtual environment not found.
  echo Create one with: py -m venv .venv
  echo Then install dependencies with: .venv\Scripts\python.exe -m pip install -r requirements.txt
  pause
  exit /b 1
)

where pnpm >nul 2>nul
if errorlevel 1 (
  echo pnpm is required to start the frontend.
  echo Install it with: npm install -g pnpm
  pause
  exit /b 1
)

if not exist "frontend\node_modules" (
  echo Installing frontend dependencies...
  pushd frontend
  call pnpm install
  if errorlevel 1 (
    popd
    echo Frontend installation failed.
    pause
    exit /b 1
  )
  popd
)

echo Starting Study Buddy...
echo API: http://127.0.0.1:8000/docs
echo UI:  http://localhost:5173

start "Study Buddy API" /D "%~dp0" cmd /k ""%PYTHON%" -m uvicorn app.main:app --reload"
start "Study Buddy UI" /D "%~dp0frontend" cmd /k "pnpm dev"

endlocal
