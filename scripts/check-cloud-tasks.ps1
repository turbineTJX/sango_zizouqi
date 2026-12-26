# A manual pass is read-only. Windows Task Scheduler uses -Scheduled for guarded recovery.
[CmdletBinding(DefaultParameterSetName='Manual')]
param(
    [Parameter(ParameterSetName='Manual')][guid]$ResumeThread = [guid]::Empty,
    [Parameter(ParameterSetName='Scheduled')][switch]$Scheduled
)
$ErrorActionPreference = 'Stop'
$root = Join-Path (Split-Path $PSScriptRoot -Parent) '.local'
if (!(Test-Path -LiteralPath $root)) { return }
$watch = Join-Path $root 'cloud-watch'
[void][IO.Directory]::CreateDirectory($watch)
$now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$uuid = '[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}'

function Read-TaskRecord($file) {
    if (Test-Path -LiteralPath $file -PathType Leaf) {
        Get-Content -LiteralPath $file -Raw -Encoding utf8 | ConvertFrom-Json -AsHashtable
    } else { @{} }
}

function Save-WatchRecord($file,$row) {
    $row | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath "$file.tmp" -Encoding utf8
    [IO.File]::Move("$file.tmp",$file,$true)
}

function Initialize-CloudTools {
    # Explorer and Task Scheduler do not inherit the desktop app's private PATH.
    $runtime = Read-TaskRecord (Join-Path $watch 'progress-runtime.json')
    # A long-lived parent can still have the previous Store version on PATH.
    $installed = if (Get-Command Get-AppxPackage -ErrorAction SilentlyContinue) {
        Get-AppxPackage -Name OpenAI.Codex -ErrorAction SilentlyContinue | Select-Object -First 1
    }
    if ($installed -and (Test-Path -LiteralPath (Join-Path $installed.InstallLocation 'app\resources\codex.exe') -PathType Leaf)) {
        $env:PATH = (Join-Path $installed.InstallLocation 'app\resources') + ';' + $env:PATH
    } elseif (!(Get-Command codex.exe -CommandType Application -ErrorAction SilentlyContinue)) {
        $cli = $runtime.codex
        if (!$cli -or !(Test-Path -LiteralPath $cli -PathType Leaf)) {
            $package = Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1
            if (!$package) {throw 'Codex CLI is not installed for this Windows user.'}
            $cli = Join-Path $package.InstallLocation 'app\resources\codex.exe'
        }
        if (!(Test-Path -LiteralPath $cli -PathType Leaf)) {throw 'Cannot locate codex.exe.'}
        $env:PATH = (Split-Path $cli -Parent) + ';' + $env:PATH
    }
    if ($runtime.python -and (Test-Path -LiteralPath $runtime.python -PathType Leaf)) {
        $env:PATH = (Split-Path $runtime.python -Parent) + ';' + $env:PATH
    }
}

function Get-CloudProcesses {
    Get-CimInstance Win32_Process -Filter "Name='codex.exe' OR Name='pwsh.exe' OR Name='powershell.exe'" |
        Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine } |
        ForEach-Object {
            $line = $_.CommandLine.Replace('\','/')
            if ($_.Name -eq 'codex.exe' -and $line -match '(?:^|\s)--cloud(?:\s|$)') {
                $id = if ($line -match "(?i)\bresume\b.*?\b($uuid)\b") { $Matches[1] }
                [pscustomobject]@{id=$id; process=$_.ProcessId; script=''}
            } elseif ($line -match '(?i)\s-File\s+"?([^"]+?\.ps1)"?(?:\s|$)') {
                $file = $Matches[1]
                $owner = if ($line -match '(?i)\s-ControllerId\s+(\d+)\b') { [int]$Matches[1] }
                [pscustomobject]@{id=''; process=$_.ProcessId; script=$file; controller=$owner}
            }
        }
}

function Test-TaskBusy($dir, $id, $processes) {
    $file = (Join-Path $dir 'continue.ps1').Replace('\','/')
    if ($processes | Where-Object { $_.id -eq $id -or $_.script -eq $file }) { return $true }
    $lock = Join-Path $dir 'run.lock'
    if (Test-Path -LiteralPath $lock) {
        try { [IO.File]::Open($lock,'Open','Read','None').Dispose() }
        catch [IO.IOException] { return $true }
    }
    return $false
}

function Get-TaskDecision($state,$busy,$previous,$key,$advanced,$reason,$total,$count,$handoff) {
    if ($busy) { return 'running' }
    if ($reason -match 'quota|limit exceeded|usage limit|rate limit|unauth|permission|cancel[le]+d|no space|insufficient|billing|forbidden|\b(401|403|429)\b|额度|权限不足|用户暂停|空间不足') {return 'blocked'}
    if (($total -gt 0 -and $count -ge $total) -or $state.phase -in 'review-final-status','check-count','finished','completed','done','delivering') {return 'review-delivery'}
    if ($state.phase -notin 'working','checkpoint','interrupted','cloud-active','reconnecting','waiting-existing-cloud-call') {return 'needs-review'}
    if ($state.retryAt -and [DateTimeOffset]::Parse($state.retryAt) -gt [DateTimeOffset]::UtcNow) {return 'retry-pending'}
    if ($advanced) {return 'cloud-progress'}
    if ($previous.attempt -eq "$($state.thread)/$count") {return 'recovery-unconfirmed'}
    if ($previous.key -ne $key -or !$previous.absentSince -or ($now-$previous.absentSince) -lt 480) {return 'observe-again'}
    if ($reason -match 'do not automatically retry') {return 'verify-remote-outcome'}
    if ($reason -match 'outcome (may be )?unknown') {
        if (!$handoff -or $reason -notmatch 'thread/items/list failed during turn completion') {
            return 'verify-remote-outcome'
        }
    }
    return 'resume-candidate'
}

function Measure-CloudTask($dir,$id,$config,$processes) {
    $stateFile = Join-Path $dir 'state.json'
    $state = Read-TaskRecord $stateFile
    $record = Join-Path $watch "$id.json"
    $prev = Read-TaskRecord $record
    $row = [ordered]@{thread=$id; name=$config.name; folder=(Split-Path $dir -Leaf); phase=$state.phase; checked=$now}
    if ($state.thread -ne $id -or $config.thread -ne $id) {
        $row.status='verify-registration'
        Save-WatchRecord $record $row
        return $row
    }
    $pause = Join-Path $dir 'watch.pause'
    $receipt = Join-Path $dir 'delivered.json'
    if (Test-Path -LiteralPath $receipt) {
        # Use the manager's local check. Never probe or restart a returned job.
        $proof = & python.exe -X utf8 (Join-Path $PSScriptRoot 'cloud-progress.pyw') --verify-delivery $dir $id
        if ($LASTEXITCODE -ne 0) {throw 'Local delivery verification failed.'}
        if ($proof -eq 'verified') {
            if ($Scheduled -and !(Test-TaskBusy $dir $id $processes)) {
                # Retire only the registration. Keep the receipt, logs and package in place.
                [IO.File]::Move((Join-Path $dir 'cloud-watch.json'),(Join-Path $dir 'cloud-watch.archived.json'))
                Save-WatchRecord $record ($row + @{status='delivered'})
            }
            return
        }
        $row.status='verify-return'
    } elseif (Test-Path -LiteralPath (Join-Path $dir 'awaiting-local-review.json')) {
        $row.status='review-delivery'
    } elseif ($config.paused -or (Test-Path -LiteralPath $pause) -or $state.phase -match 'paused|cancel|stop|blocked|quota|limit|denied') {
        $row.status='on-hold'
    } else {
        $busy = Test-TaskBusy $dir $id $processes
        $row.localActive = $busy
        if ($config.archive) {
            $accept = (Join-Path $dir 'accept-final.ps1').Replace('\','/')
            $row.deliveryBound = [bool]($processes | Where-Object { $_.script -in $accept,'./accept-final.ps1' -and $_.controller -eq $state.pid })
        }
        $probe = Join-Path $dir 'watch-probe.py'
        $controller = Join-Path $dir 'continue.ps1'
        $log = Join-Path $dir 'run.jsonl'
        $row.checkpoint = $state.checkpoint
        $row.total = $config.total
        if ($config.probeSha256 -and (Get-FileHash -LiteralPath $probe).Hash -eq $config.probeSha256) {
            $probeOutput = & python.exe -X utf8 $probe --fetch 2>&1
            if ($LASTEXITCODE -ne 0) {
                if (!$busy -or $LASTEXITCODE -notin 75,76) { throw 'Cloud progress probe failed. No restart.' }
                # Preserve the recovery budget but never treat a checkpoint as a live reading.
                $row.status = 'running-local-only'
                $row.reason = 'Cloud progress unavailable. Local controller or client active.'
                if ($LASTEXITCODE -eq 76) { $row.reason = 'SSH host key changed. Verify independently before transfer.' }
                $row.attempt = $prev.attempt
                Save-WatchRecord $record $row
                return $row
            }
            $live = $probeOutput | ConvertFrom-Json -AsHashtable
            if ($null -eq $live.approved -or !$live.mtime -or $live.approved -lt $state.checkpoint -or
                ($config.total -and $live.approved -gt $config.total) -or ($config.manifest -and $live.manifest -ne $config.manifest)) {
                throw 'Inconsistent progress. No restart.'
            }
            $row.approved = $live.approved
            if ($live.parts) { $row.parts = $live.parts }
            if ($null -ne $live.complete) { $row.complete = $live.complete }
            $row.remoteUpdate = $live.mtime
            $row.key = "$id/$($live.approved)/$($live.mtime)"
            # Only the registered, pinned probe may corroborate an interrupted final reply.
            # A cached count, a nearly finished turn or a different handoff breaks the streak.
            $portrait = $config.portraitQueue -in 'sango','sp11'
            $handoff = $portrait -and !$busy -and $state.phase -eq 'interrupted' -and
                $live.thread -eq $id -and $live.status -eq 'idle' -and $live.parts.source -eq 'private-progress' -and
                $live.approved -gt $state.checkpoint -and $live.approved -lt $config.total -and
                $live.handoff -cmatch '^[0-9a-f]{64}$'
            if ($handoff) {
                $row.handoff = $live.handoff
                $row.key += "/$($state.turn)/$($live.handoff)"
            }
            # A timestamp alone can change on reconnect. Limit recovery by completed work.
            $progressKey = "$id/$($live.approved)"
            $row.attempt = if ($prev.attempt -eq $progressKey) { $prev.attempt }
            $recent = @()
            $client = Join-Path $dir 'client.err'
            if (Test-Path -LiteralPath $log) {
                $tail = Get-Content -LiteralPath $log -Tail 5 -Encoding utf8
                foreach ($line in $tail) {
                    if ($line -match '"type"\s*:\s*"thread.started"') { $recent = @() }
                    if ($line -match '"type"\s*:\s*"(error|turn.failed)"|"phase"\s*:\s*"final_answer"') { $recent += $line }
                }
            }
            if (Test-Path -LiteralPath $client) { $recent += Get-Content -LiteralPath $client -Tail 5 -Encoding utf8 }
            $advanced = $null -ne $prev.remoteUpdate -and $live.mtime -gt $prev.remoteUpdate
            $row.status = Get-TaskDecision $state $busy $prev $row.key $advanced ($recent -join ' ') $config.total $live.approved $handoff
            if ($live.status -in 'active','running','queued') { $row.status='cloud-active' }
            elseif (!$busy -and $state.phase -eq 'interrupted' -and $row.status -notin 'blocked','review-delivery','recovery-unconfirmed' -and
                (($portrait -and !$handoff) -or ($live.status -eq 'stream-only' -and ($recent -join ' ') -match 'outcome (may be )?unknown|do not automatically retry'))) {
                # A final message can survive a disconnected client. It does not prove the remote turn ended.
                $row.status='verify-remote-outcome'
            }
            elseif ($live.status -and $live.status -notin 'idle','interrupted' -and $row.status -notin 'blocked','review-delivery','recovery-unconfirmed') { $row.status='needs-review' }
            if ($row.status -in 'observe-again','resume-candidate','verify-remote-outcome' -or ($handoff -and $row.status -eq 'cloud-progress')) {
                $row.absentSince = if ($prev.key -eq $row.key -and $prev.absentSince) { $prev.absentSince } else { $now }
            }
            if ($busy -and ($now - $live.mtime) -gt 3600) {
                $started = if ($state.time) { ([DateTimeOffset]$state.time).ToUnixTimeSeconds() } else { 0 }
                if (($now - $started) -gt 3600) { $row.status='check-stall' }
            }
            if ($row.status -eq 'resume-candidate') {
                if (!$config.controllerSha256 -or (Get-FileHash -LiteralPath $controller).Hash -ne $config.controllerSha256) {
                    $row.status = 'verify-controller'
                } elseif ($config.acceptSha256 -and (!$config.archive -or (Get-FileHash -LiteralPath $accept).Hash -ne $config.acceptSha256)) {
                    $row.status = 'verify-delivery-script'
                } elseif ($Scheduled -or $ResumeThread -ne [guid]::Empty) {
                    # Check again after the remote call. The controller also owns an exclusive run.lock.
                    $fresh = Read-TaskRecord $stateFile
                    $reg = Read-TaskRecord (Join-Path $dir 'cloud-watch.json')
                    if ($fresh.thread -ne $id -or $fresh.phase -ne $state.phase -or $fresh.time -ne $state.time -or
                        $fresh.pid -ne $state.pid -or $fresh.checkpoint -ne $state.checkpoint -or
                        $reg.thread -ne $id -or $reg.paused -or $reg.controllerSha256 -ne $config.controllerSha256 -or
                        $reg.portraitQueue -ne $config.portraitQueue -or $reg.environmentId -cne $config.environmentId -or
                        $reg.rosterSha256 -ne $config.rosterSha256 -or $fresh.turn -ne $state.turn -or
                        $reg.probeSha256 -ne $config.probeSha256 -or $reg.archive -ne $config.archive -or
                        $reg.total -ne $config.total -or $reg.manifest -ne $config.manifest -or
                        $reg.acceptSha256 -ne $config.acceptSha256 -or (Test-Path -LiteralPath $pause) -or
                        (Test-Path -LiteralPath $receipt) -or (Test-Path -LiteralPath (Join-Path $dir 'awaiting-local-review.json')) -or
                        (Test-TaskBusy $dir $id @(Get-CloudProcesses))) {
                        throw 'State changed during inspection. No restart.'
                    }
                    $argsList = @('-NoProfile','-NonInteractive','-File',('"' + $controller + '"'))
                    $p = Start-Process -FilePath (Join-Path $PSHOME 'pwsh.exe') -WindowStyle Hidden -ArgumentList $argsList -WorkingDirectory $dir -PassThru -RedirectStandardOutput (Join-Path $dir "watch-$now.out") -RedirectStandardError (Join-Path $dir "watch-$now.err")
                    $row.attempt = $progressKey
                    $row.startedPid = $p.Id
                    $row.status = 'resume-started'
                    # Persist the attempt before any later failure can cause a second launch.
                    Save-WatchRecord $record $row
                    for ($i=0; $i -lt 40; $i++) {
                        Start-Sleep -Milliseconds 250
                        $bound = Read-TaskRecord $stateFile
                        if ($bound.pid -eq $p.Id -or $p.HasExited) { break }
                    }
                    $row.localActive = $bound.thread -eq $id -and $bound.pid -eq $p.Id -and !$p.HasExited
                    if (!$row.localActive) { $row.status = 'recovery-unconfirmed' }
                    elseif ($config.acceptSha256) {
                        if ($bound.phase -eq 'working' -and !(Test-Path -LiteralPath $pause) -and !(Test-Path -LiteralPath $receipt)) {
                            $acceptArgs = @('-NoProfile','-NonInteractive','-File',('"' + $accept + '"'),'-ControllerId',$p.Id)
                            $waiter = Start-Process -FilePath (Join-Path $PSHOME 'pwsh.exe') -WindowStyle Hidden -ArgumentList $acceptArgs -WorkingDirectory $dir -PassThru -RedirectStandardOutput (Join-Path $dir "delivery-$now.out") -RedirectStandardError (Join-Path $dir "delivery-$now.err")
                            $row.deliveryPid = $waiter.Id
                            $row.deliveryBound = !$waiter.HasExited
                        }
                    }
                }
            }
        } else {
            $row.status = if ($config.probeSha256) { 'verify-probe' } elseif ($busy) { 'running-local-only' } else { 'needs-review' }
        }
    }
    if ($row.status -eq 'on-hold' -and $prev.status -eq $row.status) { return }
    Save-WatchRecord $record $row
    return $row
}

$guard = [IO.File]::Open((Join-Path $watch 'scan.lock'),'OpenOrCreate','ReadWrite','None')
try {
    Initialize-CloudTools
    $processes = @(Get-CloudProcesses)
    $jobs = foreach ($entry in Get-ChildItem -LiteralPath $root -Directory) {
        if ($entry.LinkType) {continue}
        $dir = $entry.FullName
        $registration = Join-Path $dir 'cloud-watch.json'
        # Archived jobs still have their original scripts and task text.
        if (!(Test-Path -LiteralPath $registration) -and (Test-Path -LiteralPath (Join-Path $dir 'cloud-watch.archived.json'))) {continue}
        if (!(Test-Path -LiteralPath $registration) -and !(Test-Path -LiteralPath (Join-Path $dir 'cloud-task.txt')) -and
            !(Test-Path -LiteralPath (Join-Path $dir 'continue.ps1'))) {continue}
        try {
            $config = Read-TaskRecord $registration
            $id = $config.thread
            if (!$id) { $id = (Read-TaskRecord (Join-Path $dir 'state.json')).thread }
            if ($id -notmatch "^$uuid$") {throw 'Missing cloud thread ID'}
            [pscustomobject]@{id=$id; folder=$dir; config=$config}
        } catch {Write-Warning "$($entry.Name): $($_.Exception.Message)"}
    }
    $results = @(
        foreach ($group in $jobs | Group-Object id) {
            $id = $group.Name
            if ($ResumeThread -ne [guid]::Empty -and $id -ne $ResumeThread.ToString()) {continue}
            $job = $group.Group[0]
            try {
                if ($group.Count -gt 1) { throw 'duplicate-registration' }
                Measure-CloudTask $job.folder $id $job.config $processes
            } catch {
                # A failed observation breaks the streak needed for recovery.
                $failure = if ($group.Count -gt 1) { 'duplicate-registration' } else { 'check-failed' }
                $problem = @{thread=$id; status=$failure; reason=$_.Exception.Message; checked=$now}
                $record = Join-Path $watch "$id.json"
                try {
                    $problem.attempt = (Read-TaskRecord $record).attempt
                    Save-WatchRecord $record $problem
                } catch { Write-Warning "Unable to record failure for $id" }
                $problem
            }
        }
        if ($ResumeThread -eq [guid]::Empty) {
            foreach ($process in $processes) {
                if (!$process.script -and (!$process.id -or $process.id -notin $jobs.id)) {
                    @{thread=$process.id; process=$process.process; status='unassigned-cloud-client'}
                }
            }
        }
    )
    if ($Scheduled) {
        $failed = @($results | Where-Object { $_.status -in 'check-failed','duplicate-registration','recovery-unconfirmed','verify-controller','verify-probe','verify-delivery-script','verify-registration' })
        Save-WatchRecord (Join-Path $watch 'last-scheduled.json') ([ordered]@{
            time=(Get-Date).ToString('o'); checked=$now; failures=$failed.Count; tasks=$results
        })
        if ($failed.Count) { exit 1 }
    } else {
        ConvertTo-Json -InputObject $results -Depth 4 -Compress
    }
} catch {
    if ($Scheduled) {
        Save-WatchRecord (Join-Path $watch 'last-scheduled.json') @{checked=$now; failures=1; reason=$_.Exception.Message}
    }
    throw
} finally { $guard.Dispose() }
