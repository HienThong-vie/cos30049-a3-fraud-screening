<#
.SYNOPSIS
    One-time setup on Windows: creates backend\.venv, installs the pinned Python packages and
    installs the front-end packages from package-lock.json.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
#>
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

Write-Host 'Creating backend virtual environment...'
Push-Location (Join-Path $root 'backend')
try {
    # Use the Python launcher for 3.12 when it is installed; otherwise use python on PATH.
    $hasPy312 = $false
    if (Get-Command py -ErrorAction SilentlyContinue) {
        & py -3.12 --version *> $null
        $hasPy312 = ($LASTEXITCODE -eq 0)
    }
    if ($hasPy312) { & py -3.12 -m venv .venv } else { & python -m venv .venv }
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the virtual environment.' }

    $venvPython = Join-Path (Get-Location) '.venv\Scripts\python.exe'
    & $venvPython -m pip install --upgrade pip
    & $venvPython -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { throw 'pip install failed.' }
}
finally {
    Pop-Location
}

Write-Host 'Installing front-end packages...'
Push-Location (Join-Path $root 'frontend')
try {
    & npm ci
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
}
finally {
    Pop-Location
}

Write-Host 'Setup complete. Start the servers with scripts\dev-backend.ps1 and scripts\dev-frontend.ps1.'
