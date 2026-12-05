param([string]$BackendPath = (Join-Path $PSScriptRoot '../../awa-be'))

$ErrorActionPreference = 'Stop'
$backend = (Resolve-Path -LiteralPath $BackendPath).Path
$output = Join-Path $PSScriptRoot '../docs/generated'
New-Item -ItemType Directory -Path $output -Force | Out-Null
$policies = @()
$lineNumber = 0
foreach ($line in Get-Content -Encoding UTF8 (Join-Path $backend 'config/policies.js')) {
    $lineNumber++
    if ($line -match "^\s*'([^']+)'\s*:\s*(.+?)\s*,?\s*$") {
        $pattern = $Matches[1]
        $value = $Matches[2].TrimEnd(',').Trim()
        if ($value -notmatch "^(?:'[^']+'|\[(?:\s*'[^']+'\s*,?)+\]|true|false)$") { throw "Unsupported policy value at line $lineNumber" }
        $policies += [pscustomobject]@{ line = $lineNumber; pattern = $pattern; value = $value }
    } elseif ($line -match '^\s*[''"\w]+\s*:') { throw "Unsupported policy at line $lineNumber" }
}
$routes = @()
$lineNumber = 0
foreach ($line in Get-Content -Encoding UTF8 (Join-Path $backend 'config/routes.js')) {
    $lineNumber++
    if ($line -match "^\s*'([^']+)'\s*:\s*\{\s*action\s*:\s*'([^']+)'\s*\}\s*,?\s*$") {
        $route = $Matches[1] -replace '\s+', ' '
        $action = $Matches[2]
        $matchesPolicy = @($policies | Where-Object {
            $_.pattern -eq $action -or ($_.pattern.EndsWith('/*') -and $action.StartsWith($_.pattern.Substring(0, $_.pattern.Length - 1), [System.StringComparison]::OrdinalIgnoreCase))
        })
        $controller = 'api/controllers/' + $action + '.js'
        $routes += [pscustomobject]@{
            line = $lineNumber; route = $route; action = $action; controller = $controller
            controller_exists = Test-Path -LiteralPath (Join-Path $backend $controller)
            matching_policy_patterns = ($matchesPolicy.pattern -join ' | ')
            matching_policy_values = ($matchesPolicy.value -join ' | ')
        }
    } elseif ($line -match '^\s*[''"\w]+\s*:') { throw "Unsupported route at line $lineNumber" }
}
if (!$routes.Count -or !$policies.Count) { throw 'No routes or policies found' }
$routes | Export-Csv -LiteralPath (Join-Path $output 'ROUTE_INVENTORY.csv') -NoTypeInformation -Encoding UTF8
$policies | Export-Csv -LiteralPath (Join-Path $output 'POLICY_INVENTORY.csv') -NoTypeInformation -Encoding UTF8
$controllerRoot = Join-Path $backend 'api/controllers'
$actions = Get-ChildItem -LiteralPath $controllerRoot -Recurse -File -Filter '*.js' | ForEach-Object {
    $relative = $_.FullName.Substring($controllerRoot.Length + 1).Replace('\', '/')
    $identity = $relative.Substring(0, $relative.Length - 3)
    [pscustomobject]@{ candidate_action = $identity; controller = 'api/controllers/' + $relative; explicit_route_count = @($routes | Where-Object { $_.action -eq $identity }).Count }
}
$actions | Export-Csv -LiteralPath (Join-Path $output 'ACTION_CANDIDATES.csv') -NoTypeInformation -Encoding UTF8
$policyFiles = Get-ChildItem -LiteralPath (Join-Path $backend 'api/policies') -File -Filter '*.js' | ForEach-Object {
    $name = $_.BaseName
    [pscustomobject]@{ file = 'api/policies/' + $_.Name; name = $name; mentioned_in_mapping = [bool]@($policies | Where-Object { $_.value -match ("'" + [regex]::Escape($name) + "'") }).Count }
}
$policyFiles | Export-Csv -LiteralPath (Join-Path $output 'POLICY_FILES.csv') -NoTypeInformation -Encoding UTF8
Write-Output "Routes: $($routes.Count); policies: $($policies.Count); routes without matching patterns: $(@($routes | Where-Object { !$_.matching_policy_patterns }).Count); missing controller files: $(@($routes | Where-Object { !$_.controller_exists }).Count)"
Write-Output "Duplicate route keys: $(@($routes | Group-Object route | Where-Object Count -gt 1).Count); duplicate policy keys: $(@($policies | Group-Object pattern | Where-Object Count -gt 1).Count)"
Write-Output "Controller files: $($actions.Count); files without explicit route: $(@($actions | Where-Object { $_.explicit_route_count -eq 0 }).Count); policy files: $($policyFiles.Count)"
