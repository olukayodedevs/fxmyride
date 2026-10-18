@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 24 LTS from https://nodejs.org/ first.
  pause
  exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0])===24?0:1)"
if errorlevel 1 (
  echo This project requires Node.js 24. Please install Node 24 LTS.
  pause
  exit /b 1
)
if not exist ".env" (
  call npm.cmd run setup
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
call npm.cmd start
pause
