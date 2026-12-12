@echo off
rem HERO18810 - atualizador do PACOTE DO DESENVOLVEDOR (so do gestor). Vai no lugar do atualizar-muta.cmd
rem nesse pacote (scripts/extensao/pacote.py --gestor). O pacote do desenvolvedor nao fica no endereco publico:
rem o download abre no navegador, com o login de gestor do gabinete-cmt.com, e este arquivo espera o ZIP chegar
rem na pasta Downloads, extrai e copia por cima desta pasta (o manifest por ultimo: a extensao se recarrega sozinha).
setlocal
set "DEST=%~dp0"
echo Abrindo o download do pacote do desenvolvedor no navegador...
echo (se o site pedir, entre no gabinete-cmt.com com o login de gestor)
start "" "https://www.gabinete-cmt.com/api/acesso?pacote=gestor"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ini=(Get-Date).AddSeconds(-5); $d=Join-Path $env:USERPROFILE 'Downloads'; $f=$null; for($i=0; $i -lt 90 -and -not $f; $i++){ Start-Sleep -Seconds 2; $f=Get-ChildItem -Path $d -Filter 'HERO18810-*-desenvolvedor*.zip' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -gt $ini } | Sort-Object LastWriteTime -Descending | Select-Object -First 1 }; if(-not $f){ exit 2 }; Start-Sleep -Seconds 2; $t=Join-Path $env:TEMP 'hero-dev-novo'; if(Test-Path $t){ Remove-Item $t -Recurse -Force }; Expand-Archive -Path $f.FullName -DestinationPath $t -Force; if(-not (Test-Path (Join-Path $t 'manifest.json'))){ exit 3 }; robocopy $t ($env:DEST.TrimEnd('\')) /E /NFL /NDL /NJH /NJS /NP /XF manifest.json atualizar-muta.cmd | Out-Null; if($LASTEXITCODE -ge 8){ exit 4 }; Copy-Item (Join-Path $t 'manifest.json') (Join-Path $env:DEST 'manifest.json') -Force; Remove-Item $t -Recurse -Force; exit 0"
if errorlevel 2 goto erro
echo.
echo Pronto. Abra (ou deixe aberto) o painel do HERO18810: ele se recarrega sozinho em alguns segundos.
echo Recarregue tambem a aba do PJe.
timeout /t 6 >nul
exit /b 0
:erro
echo.
echo Nao foi possivel atualizar. Baixe o pacote do desenvolvedor no Caput (botao HERO18810) e extraia sobre esta pasta.
pause
exit /b 1
