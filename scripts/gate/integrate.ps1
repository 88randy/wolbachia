# PowerShell entry point for scripts/gate/integrate.sh (issue 464): runs it with Git Bash.
#   powershell -File scripts/gate/integrate.ps1 <agent-worktree> <branch> "<merge message>" [--no-push] [--all]
# Set $env:GATE_BASH to use another bash.exe and $env:GATE_INT_WORKTREE for another integration
# worktree. Exit code is the wrapper's (0 green, 1 check failure, 2 merge conflict).
# Windows PowerShell 5.1 drops embedded double quotes from native arguments: keep them out of
# the merge message.
$ErrorActionPreference = 'Stop'
$bash = if ($env:GATE_BASH) { $env:GATE_BASH } else { 'C:\Program Files\Git\bin\bash.exe' }
if (-not (Test-Path $bash)) { Write-Output "Git Bash not found at $bash (set GATE_BASH)"; exit 64 }
$script = (Join-Path $PSScriptRoot 'integrate.sh').Replace('\', '/')
$forwarded = @($args | ForEach-Object { if ($_ -match '^[A-Za-z]:\\') { $_.Replace('\', '/') } else { $_ } })
# bash runs the script file directly (not -c, not a login shell, whose logout clears the screen):
# no command string to quote, since Windows PowerShell 5.1 mangles double quotes in native arguments.
& $bash $script @forwarded
exit $LASTEXITCODE
