# Dot-source this file to configure the current PowerShell session.
$runtime = Join-Path $PSScriptRoot '../.tools/node-v24.22.3-win-x64'
$envFile = Join-Path $PSScriptRoot '../.env.local'
if (-not (Test-Path -LiteralPath (Join-Path $runtime 'node.exe'))) { throw 'Local Node runtime is missing.' }
if (-not (Test-Path -LiteralPath $envFile)) { throw 'Local database environment file is missing.' }
$env:PATH = "$runtime;$env:PATH"
foreach ($line in Get-Content -LiteralPath $envFile) {
    if ($line -match '^(PGHOST|PGPORT|PGDATABASE|PGUSER|PGPASSWORD|PGSSLMODE|LEGACY_AUTH_SECRET)=(.*)$') {
        [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process')
    }
}
