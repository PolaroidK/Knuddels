[CmdletBinding()]
param([string]$ProjectId = 'radio-mischwerk', [switch]$RepairStoragePermissions)
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$rulesToken = (& gcloud auth print-access-token).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Der angemeldete Google-Zugang ist nicht verfügbar.' }
$headers = @{ Authorization = "Bearer $rulesToken"; 'x-goog-user-project' = $ProjectId }
$project = Invoke-RestMethod -Uri "https://cloudresourcemanager.googleapis.com/v1/projects/$ProjectId" -Headers $headers
$storageAgent = "serviceAccount:service-$($project.projectNumber)@gcp-sa-firebasestorage.iam.gserviceaccount.com"
$crossServiceRole = 'roles/firebaserules.firestoreServiceAgent'
function Test-CrossServicePermission {
    $policy = Invoke-RestMethod -Uri "https://cloudresourcemanager.googleapis.com/v1/projects/${ProjectId}:getIamPolicy" -Method Post -Headers $headers -ContentType 'application/json' -Body '{}'
    @($policy.bindings | Where-Object { $_.role -eq $crossServiceRole -and !$_.condition -and $storageAgent -in $_.members }).Count -gt 0
}
if (!(Test-CrossServicePermission) -and $RepairStoragePermissions) {
    # Ausschließlich dem Firebase-Storage-Dienstkonto den benötigten Firestore-Regelzugriff geben.
    & gcloud projects add-iam-policy-binding $ProjectId "--member=$storageAgent" "--role=$crossServiceRole" --condition=None --quiet --format=none
    if ($LASTEXITCODE -ne 0) { throw 'Die gezielte Storage-Dienstberechtigung konnte nicht gesetzt werden.' }
}
if (!(Test-CrossServicePermission)) {
    throw 'Dem Firebase-Storage-Dienstkonto fehlt der Firestore-Regelzugriff. Nach ausdrücklicher Freigabe mit -RepairStoragePermissions ergänzen; keine Speicherregeln öffnen.'
}
Write-Output 'Firebase Storage darf die geschützten Firestore-Rollenprofile für seine Regeln auswerten.'
New-Item -ItemType Directory -Path (Join-Path $repositoryRoot '../../build/musikredaktion') -Force | Out-Null
$results = @()
foreach ($kind in @('firestore', 'storage')) {
    $tests = [Collections.Generic.List[object]]::new()
    $hash = 'a' * 64
    foreach ($role in @('editor', 'requester', 'presenter', '')) {
        $prefix = if ($kind -eq 'firestore') { '/databases/(default)/documents/musikredaktion_catalog/test-title' } else { "/b/test-bucket/o/musikredaktion_downloads/test-title/$hash" }
        $mockPrefix = if ($kind -eq 'firestore') { '' } else { 'firestore.' }
        $mocks = @(
            @{ function = $mockPrefix + 'exists'; args = @(@{ anyValue = @{} }); result = @{ value = $true } },
            @{ function = $mockPrefix + 'get'; args = @(@{ anyValue = @{} }); result = @{ value = @{ data = @{ role = $role } } } }
        )
        $tests.Add(@{ expectation = $(if ($role) { 'ALLOW' } else { 'DENY' }); request = @{ auth = @{ uid = 'test-member'; token = @{} }; method = 'get'; path = $prefix }; functionMocks = $mocks })
        if ($kind -eq 'firestore') {
            $tests.Add(@{ expectation = $(if ($role -eq 'editor') { 'ALLOW' } else { 'DENY' }); request = @{ auth = @{ uid = 'test-member'; token = @{} }; method = 'get'; path = '/databases/(default)/documents/users/another-person/profiles/account/djAccess/server' }; functionMocks = $mocks })
        } else {
            $tests.Add(@{ expectation = $(if ($role) { 'ALLOW' } else { 'DENY' }); request = @{ auth = @{ uid = 'test-member'; token = @{} }; method = 'create'; path = $prefix; resource = @{ size = 1000; contentType = 'audio/mpeg'; metadata = @{ sha256 = $hash } } }; functionMocks = $mocks })
        }
    }
    $tests.Add(@{ expectation = 'DENY'; request = @{ method = 'get'; path = $prefix; auth = $null } })
    if ($kind -eq 'storage') {
        $member = @{ uid = 'test-member'; token = @{} }
        $roleMocks = @(
            @{ function = 'firestore.exists'; args = @(@{ anyValue = @{} }); result = @{ value = $true } },
            @{ function = 'firestore.get'; args = @(@{ anyValue = @{} }); result = @{ value = @{ data = @{ role = 'editor' } } } }
        )
        foreach ($resource in @(
            @{ size = 5368709121; contentType = 'audio/mpeg'; metadata = @{ sha256 = $hash } },
            @{ size = 1000; contentType = 'image/png'; metadata = @{ sha256 = $hash } },
            @{ size = 1000; contentType = 'audio/mpeg'; metadata = @{ sha256 = ('b' * 64) } }
        )) {
            $tests.Add(@{ expectation = 'DENY'; request = @{ auth = $member; method = 'create'; path = $prefix; resource = $resource }; functionMocks = $roleMocks })
        }
        $tests.Add(@{ expectation = 'DENY'; request = @{ auth = $member; method = 'delete'; path = $prefix }; functionMocks = $roleMocks })
        $tests.Add(@{ expectation = 'DENY'; request = @{ auth = $member; method = 'get'; path = '/b/test-bucket/o/anderer-bereich/datei' }; functionMocks = $roleMocks })
        $tests.Add(@{ expectation = 'DENY'; request = @{ auth = $null; method = 'create'; path = $prefix; resource = @{ size = 1000; contentType = 'audio/mpeg'; metadata = @{ sha256 = $hash } } } })
    }
    if ($kind -eq 'storage') {
        foreach ($scenario in @(
            @{ Owner=$true; Removed=$true; Method='list'; Expected='ALLOW' },
            @{ Owner=$false; Removed=$false; Method='list'; Expected='DENY' },
            @{ Owner=$true; Removed=$true; Method='delete'; Expected='ALLOW' },
            @{ Owner=$false; Removed=$true; Method='delete'; Expected='DENY' },
            @{ Owner=$false; Removed=$true; Method='get'; Expected='DENY' },
            @{ Owner=$false; Removed=$true; Method='create'; Expected='DENY' },
            @{ Owner=$true; Removed=$true; Method='create'; Expected='ALLOW' },
            @{ Owner=$true; Removed=$false; Method='delete'; Expected='DENY' },
            @{ Owner=$false; Removed=$false; Method='delete'; Expected='DENY' }
        )) {
            $mocks = @(
                @{ function='firestore.exists'; args=@(@{anyValue=@{}}); result=@{value=$true} },
                @{ function='firestore.get'; args=@(@{anyValue=@{}}); result=@{value=@{data=@{role='presenter';libraryOwner=$scenario.Owner;removed=$scenario.Removed;downloadSha256=$hash;downloadObject="musikredaktion_downloads/test-title/$hash"}}} }
            )
            $tests.Add(@{expectation=$scenario.Expected;request=@{auth=@{uid='synthetisches-konto';token=@{}};method=$scenario.Method;path="/b/test-bucket/o/musikredaktion_downloads/test-title/$hash";resource=@{size=1000;contentType='audio/mpeg';metadata=@{sha256=$hash}}};functionMocks=$mocks})
        }
        $staleMocks = @(
            @{function='firestore.exists';args=@(@{anyValue=@{}});result=@{value=$true}},
            @{function='firestore.get';args=@(@{anyValue=@{}});result=@{value=@{data=@{role='presenter';libraryOwner=$false;removed=$false;downloadSha256=('b'*64)}}}}
        )
        $tests.Add(@{expectation='ALLOW';request=@{auth=@{uid='synthetisches-konto';token=@{}};method='delete';path="/b/test-bucket/o/musikredaktion_downloads/test-title/$hash"};functionMocks=$staleMocks})
    }
    # Dieselben Fachfälle verwenden nun ausdrücklich zugewiesene zentrale Rechte.
    foreach ($case in $tests) {
        foreach ($mock in @($case.functionMocks)) {
            $data = $mock.result.value.data
            if ($data -is [Collections.IDictionary] -and $data.Contains('role')) {
                $data.version = 1; $data.revision = 1; $data.enabled = $true; $data.ownerProtected = ([bool]$data.libraryOwner -or $data.role -eq 'editor')
                $data.permissions = @{musicUse=[bool]$data.role;musicManage=($data.role -eq 'editor');libraryAuthority=([bool]$data.libraryOwner);djBroadcast=$true}
            }
        }
    }
    foreach ($state in @(@{role='editor';libraryOwner=$true}, @{version=1;revision=1;enabled=$false;permissions=@{musicUse=$true;musicManage=$true;libraryAuthority=$true}})) {
        $prefixMock = if($kind -eq 'storage'){'firestore.'}else{''}
        $tests.Add(@{expectation='DENY';request=@{auth=@{uid='synthetisches-konto';token=@{role='admin'}};method='get';path=$prefix};functionMocks=@(
            @{function=$prefixMock+'exists';args=@(@{anyValue=@{}});result=@{value=$true}},
            @{function=$prefixMock+'get';args=@(@{anyValue=@{}});result=@{value=@{data=$state}}}
        )})
    }
    $source = @{ files = @(@{ name = "$kind.rules"; content = Get-Content -LiteralPath (Join-Path $repositoryRoot "../android-radio/project/firebase/$kind.rules") -Raw }) }
    $body = @{ source = $source; testSuite = @{ testCases = @($tests.ToArray()) } } | ConvertTo-Json -Depth 40
    $result = Invoke-RestMethod -Uri "https://firebaserules.googleapis.com/v1/projects/${ProjectId}:test" -Method Post -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $body
    $result | ConvertTo-Json -Depth 50 | Set-Content -LiteralPath (Join-Path $repositoryRoot "../../build/musikredaktion/$kind-rule-tests.json") -Encoding utf8
    if (@($result.issues | Where-Object severity -eq 'ERROR').Count -gt 0 -or @($result.testResults | Where-Object state -ne 'SUCCESS').Count -gt 0) { throw "Regelprüfung für $kind fehlgeschlagen; Details unter build/$kind-rule-tests.json" }
    $results += "$kind`: $($tests.Count) Regelprüfungen erfolgreich"
}
$results
