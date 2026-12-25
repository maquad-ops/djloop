REM C:\Mauro\node\djloop\ai_stop.bat
@echo off
title DJ Loop Stop
echo [DJ Loop] Arresto di DJ Loop...

call :killpid "%~dp0.node.pid" "backend Node"
call :killpid "%~dp0.llama.pid" "llama-server"

REM Sicurezza: termina anche eventuali llama-server avviati fuori dal launcher
taskkill /F /IM llama-server.exe /T >nul 2>&1

echo [DJ Loop] Arresto completato.
timeout /t 2 /nobreak >nul
exit /b 0

:killpid
if not exist "%~1" (
    echo [DJ Loop] %~2: nessun PID registrato.
    goto :eof
)
set "PID="
set /p PID=<"%~1"
if defined PID (
    taskkill /F /PID %PID% /T >nul 2>&1 && echo [DJ Loop] %~2 terminato ^(PID %PID%^).
)
del "%~1" >nul 2>&1
goto :eof