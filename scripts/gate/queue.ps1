# PowerShell entry point for scripts/gate/queue.sh (issue 467): runs it with Git Bash.
#   powershell -File scripts/gate/queue.ps1 <branch1> [<branch2> [<branch3>]] [--no-push] [--all]
# Set $env:GATE_BASH to use another bash.exe and $env:GATE_INT_WORKTREE for another integration
# worktree. Exit code is the queue's (0 landed, 1 gate failure or split, 2 conflicts, 64 usage).
$ErrorActionPreference = 'Stop'
$bash = if ($env:GATE_BASH) { $env:GATE_BASH } else { 'C:\Program Files\Git\bin\bash.exe' }
if (-not (Test-Path $bash)) { Write-Output "Git Bash not found at $bash (set GATE_BASH)"; exit 64 }
$script = (Join-Path $PSScriptRoot 'queue.sh').Replace('\', '/')
# bash runs the script file directly (not -c, not a login shell, whose logout clears the screen):
# no command string to quote, since Windows PowerShell 5.1 mangles double quotes in native arguments.
& $bash $script @args
exit $LASTEXITCODE
