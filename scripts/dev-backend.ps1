<#
.SYNOPSIS
    Start the FastAPI back end with auto-reload on http://127.0.0.1:8000 (API docs at /docs).
.PARAMETER Port
    Port to listen on. Defaults to 8000.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\dev-backend.ps1
#>
param([int]$Port = 8000)
$ErrorActionPreference = 'Stop'

Set-Location (Join-Path (Split-Path -Parent $PSScriptRoot) 'backend')

# Use the project venv when it exists; otherwise fall back to the active Python (e.g. conda).
$python = Join-Path (Get-Location) '.venv\Scripts\python.exe'
if (-not (Test-Path $python)) {
    Write-Warning 'backend\.venv not found; using python on PATH. Run scripts\setup.ps1 to create it.'
    $python = 'python'
}

& $python -m uvicorn app.main:app --reload --host 127.0.0.1 --port $Port
