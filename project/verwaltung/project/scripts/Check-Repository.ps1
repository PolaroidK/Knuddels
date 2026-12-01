[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$workspaceRoot = (Resolve-Path (Join-Path $repositoryRoot '../..')).Path
foreach ($script in Get-ChildItem -LiteralPath $PSScriptRoot -File -Filter '*.ps1') {
    $tokens = $null; $errors = $null
    $null = [System.Management.Automation.Language.Parser]::ParseFile($script.FullName, [ref]$tokens, [ref]$errors)
    if ($errors.Count -gt 0) { throw "PowerShell-Syntaxfehler: $($script.Name): $($errors[0].Message)" }
}
function Assert-UniqueJsonKeys([System.Text.Json.JsonElement]$Element) {
    if ($Element.ValueKind -eq [System.Text.Json.JsonValueKind]::Object) {
        $keys = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
        foreach ($property in $Element.EnumerateObject()) {
            if (!$keys.Add($property.Name)) { throw "Doppelter JSON-Schlüssel: $($property.Name)" }
            Assert-UniqueJsonKeys $property.Value
        }
    } elseif ($Element.ValueKind -eq [System.Text.Json.JsonValueKind]::Array) {
        foreach ($item in $Element.EnumerateArray()) { Assert-UniqueJsonKeys $item }
    }
}
$jsonFiles = @(Get-Item -LiteralPath (Join-Path $workspaceRoot 'agent-rules.json')) + @(Get-ChildItem -LiteralPath (Join-Path $repositoryRoot 'project') -Recurse -File -Filter '*.json')
foreach ($file in $jsonFiles) {
    $document = [System.Text.Json.JsonDocument]::Parse([IO.File]::ReadAllText($file.FullName))
    try { Assert-UniqueJsonKeys $document.RootElement } finally { $document.Dispose() }
}
$documents = @(Get-Item -LiteralPath (Join-Path $repositoryRoot 'UEBERBLICK.md'), (Join-Path $repositoryRoot 'CHANGELOG.md'), (Join-Path $repositoryRoot 'THIRD_PARTY_NOTICES.md')) + @(Get-ChildItem -LiteralPath (Join-Path $repositoryRoot 'project/docs') -Recurse -File -Filter '*.md')
foreach ($file in $documents) {
    $text = [IO.File]::ReadAllText($file.FullName)
    foreach ($match in [regex]::Matches($text, '\]\(([^)]+)\)')) {
        $target = $match.Groups[1].Value
        if ($target -match '^https?://') { continue }
        $target = ($target -split '#',2)[0]
        if ($target -and !(Test-Path -LiteralPath (Join-Path $file.DirectoryName $target))) { throw "Defekter Dokumentationsverweis: $($file.Name): $target" }
    }
}
$rules = Get-Content -LiteralPath (Join-Path $workspaceRoot 'agent-rules.json') -Raw | ConvertFrom-Json
foreach ($area in @($rules.repository_rules) + @($rules.area_rules)) {
    if ($area.scope -ne '.' -and ($area.scope -match '(^[/\\]|:|(^|/)\.\.(/|$)|\\)' -or !$area.scope)) { throw 'Ungültiger relativer Regelgeltungsbereich.' }
}
$forbidden = @(Get-ChildItem -LiteralPath (Join-Path $repositoryRoot 'project') -Recurse -File | Where-Object { $_.Name -in @('firebase-client.json','firebase-config.json','session.bin') -or $_.Extension -in @('.pfx','.pem') })
if ($forbidden.Count -gt 0) { throw 'Private Laufzeit- oder Geheimnisdateien in den Projektquellen gefunden.' }
Write-Output 'JSON-Schlüssel, relative Regeln, Dokumentationsverweise und sensible Dateigrenzen geprüft.'
