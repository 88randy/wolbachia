# PowerShell entry point for scripts/gate/gate.sh (issue 464): runs it with Git Bash.
#   powershell -File scripts/gate/gate.ps1 [--all] [--base <ref>]
# Set $env:GATE_BASH to use another bash.exe. Exit code is the gate's (0 green, 1 failed).
$ErrorActionPreference = 'Stop'
$bash = if ($env:GATE_BASH) { $env:GATE_BASH } else { 'C:\Program Files\Git\bin\bash.exe' }
if (-not (Test-Path $bash)) { Write-Output "Git Bash not found at $bash (set GATE_BASH)"; exit 64 }
$script = (Join-Path $PSScriptRoot 'gate.sh').Replace('\', '/')
# bash runs the script file directly (not -c, not a login shell, whose logout clears the screen):
# no command string to quote, since Windows PowerShell 5.1 mangles double quotes in native arguments.
& $bash $script @args
exit $LASTEXITCODE
