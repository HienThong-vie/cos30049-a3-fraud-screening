<#
.SYNOPSIS
    Start the FastAPI back end on http://127.0.0.1:8000 (API docs at /docs).
.DESCRIPTION
    Template mode (the default) runs with auto-reload. With -FraudLM the chat uses the GPT-2 XL FraudLM
    model: it loads in the background after start-up (watch GET /api/health for fraudlm_status "ready"),
    needs requirements-fraudlm.txt and about 9 GB of RAM once loaded (15 GB briefly while loading), and runs without auto-reload so a code
    change does not reload the 6 GB model.
.PARAMETER Port
    Port to listen on. Defaults to 8000.
.PARAMETER FraudLM
    Turn FraudLM model mode on (FRAUDLM_ENABLED=true).
.PARAMETER FraudLMDir
    Folder with the FraudLM files. Defaults to the .models\fraudlm folder next to the repository.
.PARAMETER Threads
    PyTorch CPU threads for generation; 0 keeps the PyTorch default.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\dev-backend.ps1
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\dev-backend.ps1 -FraudLM
#>
param(
    [int]$Port = 8000,
    [switch]$FraudLM,
    [string]$FraudLMDir = '',
    [int]$Threads = 0
)
$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
Set-Location (Join-Path $repo 'backend')

# Use the project venv when it exists; otherwise fall back to the active Python (e.g. conda).
$python = Join-Path (Get-Location) '.venv\Scripts\python.exe'
if (-not (Test-Path $python)) {
    Write-Warning 'backend\.venv not found; using python on PATH. Run scripts\setup.ps1 to create it.'
    $python = 'python'
}

# One OpenBLAS thread keeps CatBoost scoring from competing with itself for cores.
$env:OPENBLAS_NUM_THREADS = '1'

if ($FraudLM) {
    if (-not $FraudLMDir) {
        # The weights live outside the git repository, in .models\fraudlm beside it.
        $FraudLMDir = Join-Path (Split-Path -Parent $repo) '.models\fraudlm'
    }
    $env:FRAUDLM_ENABLED = 'true'
    $env:FRAUDLM_DIR = $FraudLMDir
    $env:FRAUDLM_THREADS = "$Threads"
    Write-Host "FraudLM model mode on; loading from $FraudLMDir in the background."
    & $python -m uvicorn app.main:app --host 127.0.0.1 --port $Port
}
else {
    & $python -m uvicorn app.main:app --reload --host 127.0.0.1 --port $Port
}
