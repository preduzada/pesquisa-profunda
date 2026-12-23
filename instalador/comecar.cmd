@echo off
rem Prepara um Python so desta ferramenta, na pasta do usuario. Nao pede administrador e nao mexe no Python que ja existir.
setlocal
set "BASE=%~dp0..\.."
for %%I in ("%BASE%") do set "BASE=%%~fI"
set "UV_VERSAO=0.14.0"
set "ARQ=x86_64"
set "SOMA=4599e5fcab7f4eb1c1524c2ead0a95f825971b5d32015cdc22477193b4b7e27f"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "ARQ=aarch64"
if "%ARQ%"=="aarch64" set "SOMA=8499027486706f43a068b484e8ff22cc2eafe84d9207da46de848832544ff404"
set "UV_PYTHON_INSTALL_DIR=%BASE%\python"
set "UV_CACHE_DIR=%BASE%\cache"
set "UV_PYTHON_PREFERENCE=only-managed"
set "UV_NO_CONFIG=1"
set "UV_SYSTEM_CERTS=1"
set "UV_NATIVE_TLS=1"
set "PYTHONUTF8=1"
if not exist "%BASE%\venv\Scripts\python.exe" goto preparar
"%BASE%\venv\Scripts\python.exe" -c "print('Python pronto')" 2>nul
if "%errorlevel%"=="0" exit /b 0
rem o Python guardado estragou: refaz
rmdir /s /q "%BASE%\venv" 2>nul
:preparar
if exist "%BASE%\uv\uv.exe" goto python
echo Baixando o preparador do Python...
mkdir "%BASE%\uv" 2>nul
"%SystemRoot%\System32\curl.exe" -fsSL --retry 3 -o "%BASE%\uv\uv.zip" "https://github.com/astral-sh/uv/releases/download/%UV_VERSAO%/uv-%ARQ%-pc-windows-msvc.zip"
if not "%errorlevel%"=="0" (echo ERRO REDE: nao consegui baixar do github.com& exit /b 11)
"%SystemRoot%\System32\certutil.exe" -hashfile "%BASE%\uv\uv.zip" SHA256 | "%SystemRoot%\System32\findstr.exe" /i "%SOMA%" >nul
if not "%errorlevel%"=="0" (echo ERRO ARQUIVO: a conferencia do arquivo baixado falhou& del "%BASE%\uv\uv.zip"& exit /b 12)
"%SystemRoot%\System32\tar.exe" -xf "%BASE%\uv\uv.zip" -C "%BASE%\uv"
if not "%errorlevel%"=="0" (echo ERRO ARQUIVO: nao consegui abrir o zip& exit /b 12)
del "%BASE%\uv\uv.zip"
:python
"%BASE%\uv\uv.exe" --version >nul 2>&1
if not "%errorlevel%"=="0" (echo ERRO BLOQUEIO: o Windows deste PC nao deixou rodar um programa da pasta do usuario& exit /b 13)
echo Preparando o Python...
"%BASE%\uv\uv.exe" venv --quiet --python 3.12 "%BASE%\venv"
if not "%errorlevel%"=="0" (echo ERRO PYTHON: nao consegui preparar o Python& exit /b 14)
"%BASE%\venv\Scripts\python.exe" -c "print('Python pronto')"
if not "%errorlevel%"=="0" (echo ERRO BLOQUEIO: o Windows deste PC nao deixou rodar o Python& exit /b 13)
exit /b 0
