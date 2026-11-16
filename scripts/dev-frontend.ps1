<#
.SYNOPSIS
    Start the Vite dev server on http://localhost:5173. It proxies /api to the back end.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\dev-frontend.ps1
#>
$ErrorActionPreference = 'Stop'

Set-Location (Join-Path (Split-Path -Parent $PSScriptRoot) 'frontend')

# Install packages on first run so the script also works in a fresh clone or worktree.
if (-not (Test-Path 'node_modules')) {
    & npm ci
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
}

& npm run dev
