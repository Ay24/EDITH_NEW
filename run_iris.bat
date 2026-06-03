@echo off
title IRIS Neural OS — Launcher
color 0A
echo.
echo  ============================================
echo   IRIS NEURAL OS — LM Studio Local AI Mode
echo  ============================================
echo.

:: Check Node
where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js not found. Install from https://nodejs.org
    pause & exit /b 1
)

:: Check LM Studio server
echo [1/3] Checking LM Studio server at http://localhost:1234 ...
curl -s http://localhost:1234/v1/models >nul 2>&1
if errorlevel 1 (
    echo.
    echo [WARN] LM Studio server not detected on port 1234.
    echo        Please open LM Studio, load a model, and enable the Local Server.
    echo        Default URL: http://localhost:1234
    echo.
    echo  Press any key to launch IRIS anyway (you can start LM Studio later)...
    pause >nul
) else (
    echo [OK]   LM Studio server is online.
)

:: Install deps if needed
echo.
echo [2/3] Checking dependencies...
cd /d "%~dp0"
if not exist "node_modules" (
    echo [INFO] node_modules not found. Running npm install...
    call npm install --legacy-peer-deps --ignore-scripts
    if errorlevel 1 (
        echo [ERROR] npm install failed. Try running manually: npm install --legacy-peer-deps
        pause & exit /b 1
    )
)

:: Launch IRIS
echo.
echo [3/3] Launching IRIS Neural OS...
echo.
call npm run dev

pause
