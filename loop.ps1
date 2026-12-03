# Windows PowerShell version of loop.sh
# Run from the project root (a git repo) containing GOAL.md.
# Stop it by creating a file named STOP in this folder:  New-Item STOP -ItemType File
#
# Works directly on `main` (no branch, no PR). Commits are squashed into a single
# commit at the end of each run (on clean STOP, or recovered at the next startup
# if the machine was shut down mid-run) so main never accumulates hundreds of
# "auto: iteration N" commits.
#
# Every $ReviewEvery iterations, a higher-tier model reviews the recent work for
# correctness and UI/UX quality against GOAL.md, instead of just building the next
# backlog item.

# Change this to "--full-auto" to keep the sandbox on (then enable network_access in ~/.codex/config.toml)
$CodexFlag = "--yolo"

# Builder tier: fast, go-to coding model. Reviewer tier: next model up, for periodic quality/UI passes.
$BuilderModel = "gpt-6.2-sol"
$ReviewerModel = "gpt-6.2-astra"
$ReviewEvery = 10

$buildPrompt = "Read GOAL.md and PROGRESS.md. Pick the single most valuable unchecked backlog item. If the backlog is empty, follow the Endless improvement mode section in GOAL.md and add new items, including making the site look and feel better. Implement the item fully, write or update tests, run the tests, fix any failures, check the item off in GOAL.md, update PROGRESS.md, then stop. Never declare the project finished."

$reviewPrompt = "You are doing a periodic quality and UI/UX review pass, not picking a backlog item. Review the app as it stands now: read GOAL.md (especially the Look and feel and UI/UX quality bar sections), skim recent commits (`git log --oneline -20`) and PROGRESS.md, then actually look at the relevant source under src/. Check for: (1) correctness bugs or sloppy code the fast builder model may have introduced, (2) UI/UX quality against GOAL.md's design guidance (visual hierarchy, spacing, consistency, color contrast, responsive/mobile layout, loading and error states, motion restraint).

Also do a live check against the running app, not just the source. If nothing is listening on port 3000, start one with 'npm run dev' in the background and wait for it to respond before continuing; leaving it running when you finish is fine. Using Playwright (already a dev dependency), write and run a short script that visits the pages that work without external infrastructure (home, sign-up, sign-in, dashboard, friends, leaderboard, profile) and: asserts there are no unexpected browser console errors, asserts key elements actually render (navigation, primary buttons, headings), and saves a screenshot of each page to a scratch folder you choose. Open and actually look at those screenshots for layout, spacing, contrast and consistency problems against the UI/UX quality bar, not just the assertions. Matchmaking and live duels cannot be fully exercised since Judge0 and the matchmaking proxy are not wired up in this repo; skip those and note it in PROGRESS.md rather than treating it as a bug. Delete any scratch script or screenshots you created that are not meant to be kept as real regression tests before finishing.

If you find small, well-scoped issues (code or visual), fix them directly and add or update tests. If you find larger issues, do not attempt a big rewrite; instead add specific, well-scoped backlog items to GOAL.md describing exactly what's wrong and what 'fixed' looks like, so the builder model can pick them up next. Update PROGRESS.md with what you reviewed and what you found, then stop."

$sessionBaseFile = ".loop-session-base"
$CodexTimeoutMinutes = 30
# Review iterations now also start a dev server and drive it with Playwright, so give
# them more room than a plain build iteration before treating them as hung.
$ReviewCodexTimeoutMinutes = 45
$TestTimeoutMinutes = 15

# Run a command with a hard wall-clock timeout, streaming its output into this
# script's own log once it finishes. "-NoNewWindow" can't be used here: it throws
# when the parent (this script) has no attached console, which is exactly how it
# runs when launched detached. "-WindowStyle Hidden" + redirection avoids that.
function Invoke-WithTimeout([string]$FilePath, [string[]]$ArgList, [int]$TimeoutMinutes) {
    $outFile = [System.IO.Path]::GetTempFileName()
    $errFile = [System.IO.Path]::GetTempFileName()
    try {
        # codex/npm resolve to .cmd shims on Windows, so this goes through cmd.exe (a real
        # .exe) rather than the PowerShell Start-Process cmdlet, which both throws on
        # "-NoNewWindow" without an attached console (true when launched detached) and
        # fails outright on .cmd targets when redirection forces raw CreateProcess. File
        # redirection (>/2>) is done by cmd.exe itself, not via .NET pipes, so a verbose
        # child can't deadlock us by filling a pipe buffer we're not draining.
        $quotedArgs = ($ArgList | ForEach-Object { if ($_ -match '[\s"]') { '"' + ($_ -replace '"', '\"') + '"' } else { $_ } }) -join ' '
        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = "cmd.exe"
        $psi.Arguments = "/c $FilePath $quotedArgs > `"$outFile`" 2> `"$errFile`""
        $psi.UseShellExecute = $false
        $psi.CreateNoWindow = $true
        $proc = [System.Diagnostics.Process]::Start($psi)
        $exited = $proc.WaitForExit($TimeoutMinutes * 60 * 1000)
        if (-not $exited) {
            Write-Host "$FilePath exceeded $TimeoutMinutes minutes, killing it."
            taskkill /PID $proc.Id /T /F 2>$null | Out-Null
            $status = 124
        } else {
            $status = $proc.ExitCode
        }
        Get-Content $outFile -ErrorAction SilentlyContinue | Write-Host
        Get-Content $errFile -ErrorAction SilentlyContinue | Write-Host
        return $status
    } finally {
        Remove-Item $outFile, $errFile -Force -ErrorAction SilentlyContinue
    }
}

function Invoke-CodexWithTimeout([string[]]$CodexArgs, [int]$TimeoutMinutes = $CodexTimeoutMinutes) {
    return Invoke-WithTimeout "codex" $CodexArgs $TimeoutMinutes
}

function Invoke-NpmTestWithTimeout() {
    return (Invoke-WithTimeout "npm" @("test") $TestTimeoutMinutes) -eq 0
}

function Squash-SessionCommits($baseSha, $label) {
    $head = git rev-parse HEAD
    if ($head -eq $baseSha) {
        return # nothing to squash
    }
    $count = (git rev-list --count "$baseSha..HEAD").Trim()
    git reset --soft $baseSha
    git commit -m "auto: $label ($count iterations)"
    Write-Host "Squashed $count commits into one commit on main ($label)."
}

# True only if every commit between $baseSha and HEAD is one of this script's own
# "auto: iteration N" / "auto: review iteration N" commits, never a human one.
function Test-OnlyAutoCommits($baseSha) {
    $head = (git rev-parse HEAD).Trim()
    if ($head -eq $baseSha) {
        return $true
    }
    $subjects = git log --format=%s "$baseSha..HEAD"
    foreach ($subject in $subjects) {
        if ($subject -notmatch '^auto: (review )?iteration \d+$') {
            return $false
        }
    }
    return $true
}

New-Item -ItemType Directory -Force -Path logs | Out-Null
if (-not (Test-Path PROGRESS.md)) { New-Item PROGRESS.md -ItemType File | Out-Null }

# Recover from an unclean shutdown: a previous run left small auto-commits unsquashed.
# Only squash if every commit since that marker is one of ours - if a human committed
# something in between (e.g. while the loop was stopped), leave history alone.
if (Test-Path $sessionBaseFile) {
    $recoveredBase = Get-Content $sessionBaseFile -Raw
    $recoveredBase = $recoveredBase.Trim()
    if ($recoveredBase -and $(git cat-file -e "$recoveredBase^{commit}" 2>$null; $LASTEXITCODE -eq 0)) {
        if (Test-OnlyAutoCommits $recoveredBase) {
            Squash-SessionCommits $recoveredBase "recovered session"
        } else {
            Write-Host "Skipping recovery squash: a non-auto commit exists since the last session marker, leaving history as-is."
        }
    }
    Remove-Item $sessionBaseFile -Force
}

$sessionBase = (git rev-parse HEAD).Trim()
Set-Content -Path $sessionBaseFile -Value $sessionBase -NoNewline

$i = 0
while ($true) {
    if (Test-Path STOP) {
        Write-Host "STOP file found, exiting."
        break
    }

    $i++
    $isReview = (($i % $ReviewEvery) -eq 0)
    if ($isReview) {
        Write-Host "=== Iteration $i (quality/UI review, $ReviewerModel) started $(Get-Date) ==="
        $status = Invoke-CodexWithTimeout @("exec", $CodexFlag, "-m", $ReviewerModel, $reviewPrompt, "-o", "logs\run_$i.txt") $ReviewCodexTimeoutMinutes
    } else {
        Write-Host "=== Iteration $i (build, $BuilderModel) started $(Get-Date) ==="
        $status = Invoke-CodexWithTimeout @("exec", $CodexFlag, "-m", $BuilderModel, $buildPrompt, "-o", "logs\run_$i.txt")
    }

    if ($status -ne 0) {
        # network drop, usage limit, rate limit, or a timeout kill (status 124): wait, then retry
        Add-Content logs\errors.txt "codex failed at iteration $i (exit $status) at $(Get-Date), sleeping 10 minutes"
        Write-Host "Codex failed (exit $status). Sleeping 10 minutes, then retrying."
        Start-Sleep -Seconds 600
        continue
    }

    # before the scaffold exists there is no package.json, so keep the work
    $testsOk = $true
    if (Test-Path package.json) {
        $testsOk = Invoke-NpmTestWithTimeout
    }

    if ($testsOk) {
        git add -A
        $label = if ($isReview) { "review iteration $i" } else { "iteration $i" }
        git commit -m "auto: $label"
    } else {
        Add-Content logs\errors.txt "tests failed at iteration $i at $(Get-Date), discarding"
        git reset --hard
        git clean -fd
    }

    Start-Sleep -Seconds 30
}

Squash-SessionCommits $sessionBase "overnight session"
Remove-Item $sessionBaseFile -Force -ErrorAction SilentlyContinue
