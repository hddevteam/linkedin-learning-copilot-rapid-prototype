$ErrorActionPreference = 'Stop'

$repositoryRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..\..')).TrimEnd('\')
$ports = @(5173, 3001)
$targets = @{}
$unverified = @()

foreach ($port in $ports) {
    $listeners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
    foreach ($listener in $listeners) {
        $processId = [int]$listener.OwningProcess
        $process = Get-CimInstance Win32_Process -Filter "ProcessId = $processId"
        if ($null -eq $process) {
            $unverified += "Port $port is owned by PID $processId, but its process details are unavailable."
            continue
        }

        $identity = "$($process.ExecutablePath) $($process.CommandLine)" -replace '/', '\'
        $belongsToRepository = $identity.IndexOf($repositoryRoot, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
        $isVite = $identity -match '(?i)(?:^|[\\/\s])vite(?:\.js)?(?:[\\/\s]|$)'
        $isApi = $identity -match '(?i)tsx.*src[\\/]server[\\/]index\.ts'

        if (-not $belongsToRepository -or -not ($isVite -or $isApi)) {
            $unverified += "Port $port is owned by PID $processId, which could not be verified as this repository's dev server."
            continue
        }

        if (-not $targets.ContainsKey($processId)) {
            $targets[$processId] = @()
        }
        $targets[$processId] += $port
    }
}

if ($unverified.Count -gt 0) {
    throw ($unverified -join [Environment]::NewLine)
}

if ($targets.Count -eq 0) {
    Write-Output 'No website or API development servers are listening on ports 5173 or 3001.'
    return
}

foreach ($processId in $targets.Keys) {
    Stop-Process -Id $processId
    Write-Output "Stopped repository dev-server PID $processId (port(s): $($targets[$processId] -join ', '))."
}

$deadline = (Get-Date).AddSeconds(10)
do {
    $remainingPorts = @(
        foreach ($port in $ports) {
            if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
                $port
            }
        }
    )
    if ($remainingPorts.Count -eq 0) {
        Write-Output 'Verified: ports 5173 and 3001 are no longer listening.'
        return
    }
    Start-Sleep -Milliseconds 250
} while ((Get-Date) -lt $deadline)

throw "Development server(s) are still listening on port(s): $($remainingPorts -join ', ')."
