@echo off
rem Coleta diaria do DJEN (jurisprudencia do Relator, Amicus e acervo fonte). Roteiro: scripts\jurisprudencia\ROTINA.md
rem Serve ao Agendador de Tarefas do Windows ou a um agente que so execute este arquivo.
setlocal
cd /d "%~dp0..\.."
if not exist "%LOCALAPPDATA%\procs-muta" mkdir "%LOCALAPPDATA%\procs-muta"
set LOG=%LOCALAPPDATA%\procs-muta\coleta-djen.log
echo. >> "%LOG%"
echo ===== %DATE% %TIME% ===== >> "%LOG%"
where py >nul 2>nul && (set PY=py -3) || (set PY=python)
%PY% scripts\jurisprudencia\coletar_djen.py %* >> "%LOG%" 2>&1
set RC=%ERRORLEVEL%
echo codigo de saida: %RC% >> "%LOG%"
exit /b %RC%
