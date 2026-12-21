<#
.SYNOPSIS
  同步引擎：把仓库中的全局规则与 skills 复制到本机各 AI 工具（Claude / Codex / Trae）的入口位置，或检查是否已同步。
  日常不要直接调用本脚本，双击仓库根目录的 install.bat（安装/更新）或 check.bat（检查）即可。

.DESCRIPTION
  入口位置放的是仓库内容的「独立副本」（不是链接，也不是引用）。仓库是唯一数据源：
  修改规则或 skill 请改仓库里的文件，然后双击 install.bat 把副本更新到各工具。

  用法（install.bat / check.bat 就是对本脚本的封装）：
    .\sync.ps1 -Check          只读检查：对比每个入口与仓库是否一致，不改任何文件。全部一致退出码为 0，有不一致为 1。
    .\sync.ps1                 不带参数时等同 -Check。
    .\sync.ps1 -Apply          安装：把不一致的入口更新为仓库内容。
    .\sync.ps1 -Apply -Pull    安装前先 git pull --ff-only 拉取最新仓库内容（install.bat 使用）；拉取失败时只警告，继续使用本地仓库内容。

  安全措施（-Apply）：
    1. 先把新内容复制到入口同目录下的临时位置，读回校验与仓库一致后才动旧入口。
    2. 旧入口整体移到 %USERPROFILE%\.ai-config-backup\<时间戳>\ ，不直接删除；旧入口若是符号链接/联接，只摘除链接本身。
    3. 换上新内容后再读回一次，与仓库逐文件比对；不一致则自动回滚到旧入口。
    4. 全程写日志（终端 + %USERPROFILE%\.ai-config-logs\），任何入口失败时退出码为 1。

  只处理本仓库 skills\ 下列出的 skill，不触碰入口目录里的其他 skill（如 Codex 的 .system、playwright）。
  入口的父目录不存在（该设备没装对应工具）时自动跳过。
  已打开的工具会话不会实时更新，需要新开会话才会读到新内容。

.PARAMETER Check
  只读检查，不改任何文件。

.PARAMETER Apply
  执行安装；缺省为只读检查。

.PARAMETER Pull
  与 -Apply 配合：安装前先 git pull --ff-only。拉取失败（离线、有冲突等）只警告，不中止。

.PARAMETER LogDir
  日志目录，默认 %USERPROFILE%\.ai-config-logs。

.PARAMETER BackupDir
  备份根目录，默认 %USERPROFILE%\.ai-config-backup。

.EXAMPLE
  .\scripts\sync.ps1 -Check
  .\scripts\sync.ps1 -Apply -Pull
#>
[CmdletBinding()]
param(
    [switch]$Check,
    [switch]$Apply,
    [switch]$Pull,
    [string]$LogDir = (Join-Path $env:USERPROFILE '.ai-config-logs'),
    [string]$BackupDir = (Join-Path $env:USERPROFILE '.ai-config-backup')
)

$ErrorActionPreference = 'Stop'

if ($Check -and $Apply) { throw '-Check 与 -Apply 不能同时使用。' }
if ($Pull -and -not $Apply) { throw '-Pull 只能与 -Apply 一起使用（检查模式不改动仓库）。' }

# 仓库根目录（本脚本位于 <repo>\scripts\）
$repoRoot = Split-Path -Parent $PSScriptRoot
$userHome = $env:USERPROFILE
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupRoot = Join-Path $BackupDir $stamp
$logFile = Join-Path $LogDir ('{0}-{1}.log' -f $(if ($Apply) { 'install' } else { 'check' }), $stamp)

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

# ---------------------------------------------------------------------------
# 日志：同时输出到终端和日志文件
# ---------------------------------------------------------------------------
function Write-Log([string]$Message, [string]$Level = 'INFO') {
    $line = '{0} [{1,-5}] {2}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $Message
    Add-Content -LiteralPath $script:logFile -Value $line -Encoding UTF8
    $color = switch ($Level) {
        'OK'    { 'Green' }
        'WARN'  { 'Yellow' }
        'ERROR' { 'Red' }
        'SKIP'  { 'DarkGray' }
        default { 'Gray' }
    }
    Write-Host $line -ForegroundColor $color
}

# ---------------------------------------------------------------------------
# 内容指纹：文件取 SHA256；目录取「相对路径|文件哈希」清单再整体哈希。两边指纹相同即内容逐文件一致。
# ---------------------------------------------------------------------------
function Get-TreeSignature([string]$Dir) {
    $base = (Resolve-Path -LiteralPath $Dir).ProviderPath.TrimEnd('\')
    Get-ChildItem -LiteralPath $base -Recurse -File -Force | ForEach-Object {
        $_.FullName.Substring($base.Length).ToLowerInvariant() + '|' + (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash
    } | Sort-Object -CaseSensitive
}

function Get-ContentId([string]$Path, [bool]$IsDir) {
    if (-not $IsDir) {
        return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash
    }
    $signature = @(Get-TreeSignature $Path)
    $sha = [Security.Cryptography.SHA256]::Create()
    $bytes = [Text.Encoding]::UTF8.GetBytes(($signature -join "`n"))
    $hash = ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-', '')
    return ('{0} 个文件 / {1}' -f $signature.Count, $hash)
}

# 入口是否存在：用 Get-Item 而不是 Test-Path，这样悬空的符号链接也能被识别为「存在」
function Test-EntryExists([string]$Path) {
    return $null -ne (Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue)
}

# ---------------------------------------------------------------------------
# 入口状态判定
#   UpToDate  普通文件/目录，且内容与仓库一致
#   Missing   不存在
#   Stale     普通文件/目录，但内容与仓库不一致
#   Link      是符号链接/联接/硬链接：内容可能一致，但不是独立副本，统一替换为真实副本
#   TypeMismatch  文件与目录类型不符
# ---------------------------------------------------------------------------
function Get-EntryState([hashtable]$Spec) {
    if (-not (Test-EntryExists $Spec.Entry)) { return @{ State = 'Missing'; Detail = '入口不存在' } }

    $item = Get-Item -LiteralPath $Spec.Entry -Force
    if ($item.LinkType) {
        $target = @($item.Target)[0]
        return @{ State = 'Link'; Detail = ('当前是 {0}{1}' -f $item.LinkType, $(if ($target) { " -> $target" } else { '' })) }
    }
    if ($item.PSIsContainer -ne $Spec.IsDir) {
        return @{ State = 'TypeMismatch'; Detail = '入口的文件/目录类型与仓库不符' }
    }

    $entryId = Get-ContentId $Spec.Entry $Spec.IsDir
    if ($entryId -eq $Spec.SourceId) { return @{ State = 'UpToDate'; Detail = '内容与仓库一致' } }
    return @{ State = 'Stale'; Detail = ('内容与仓库不一致（入口 {0}；仓库 {1}）' -f $entryId, $Spec.SourceId) }
}

# ---------------------------------------------------------------------------
# 安全替换单个入口，返回 $true / $false
# ---------------------------------------------------------------------------
function Update-Entry([hashtable]$Spec) {
    $entry = $Spec.Entry
    $parent = Split-Path -Parent $entry
    $staging = Join-Path $parent ('.ai-config-new-{0}-{1}' -f $stamp, (Split-Path -Leaf $entry))

    $backupPath = $null          # 旧入口被移到的备份位置
    $removedLink = $null         # 被摘除的旧链接信息，回滚时用于重建
    $replaced = $false           # 新内容是否已经放到入口位置

    try {
        # 1. 复制到临时位置并读回校验，通过后才动旧入口
        Copy-Item -LiteralPath $Spec.Source -Destination $staging -Recurse -Force
        $stagingId = Get-ContentId $staging $Spec.IsDir
        if ($stagingId -ne $Spec.SourceId) { throw '临时副本与仓库内容不一致' }
        Write-Log "  临时副本已就绪并校验一致：$staging"

        # 2. 处理旧入口：链接只摘除链接本身；其余整体移到备份目录
        if (Test-EntryExists $entry) {
            $item = Get-Item -LiteralPath $entry -Force
            if ($item.LinkType -in @('SymbolicLink', 'Junction')) {
                $removedLink = @{ Type = $item.LinkType; Target = @($item.Target)[0]; IsDir = [bool]$item.PSIsContainer }
                Write-Log ("  旧入口是 {0}，指向 {1}，仅摘除链接本身（不影响指向的内容）" -f $removedLink.Type, $removedLink.Target)
                # 用非递归的 .NET 删除：避免 PowerShell 5.1 对联接做 -Recurse 时误删被指向的真实内容
                if ($removedLink.IsDir) { [IO.Directory]::Delete($entry) } else { [IO.File]::Delete($entry) }
            } else {
                $backupPath = Join-Path $backupRoot (Join-Path $Spec.Tool (Split-Path -Leaf $entry))
                New-Item -ItemType Directory -Force -Path (Split-Path -Parent $backupPath) | Out-Null
                Move-Item -LiteralPath $entry -Destination $backupPath
                Write-Log "  旧入口已备份：$backupPath"
            }
        }

        # 3. 换上新内容（同目录内重命名，几乎是瞬间完成）
        Move-Item -LiteralPath $staging -Destination $entry
        $replaced = $true

        # 4. 读回校验：入口必须是普通文件/目录且与仓库逐文件一致
        $after = Get-EntryState $Spec
        if ($after.State -ne 'UpToDate') { throw ('替换后读回校验未通过：' + $after.Detail) }
        Write-Log ('  读回校验一致：' + $Spec.SourceId) 'OK'
        return $true
    }
    catch {
        Write-Log ('  失败：' + $_.Exception.Message) 'ERROR'
        Undo-Entry $Spec $staging $backupPath $removedLink $replaced
        return $false
    }
}

# 回滚：清理临时副本，尽量把入口恢复成替换前的样子
function Undo-Entry([hashtable]$Spec, [string]$Staging, $BackupPath, $RemovedLink, [bool]$Replaced) {
    $entry = $Spec.Entry
    try {
        if (Test-Path -LiteralPath $Staging) { Remove-Item -LiteralPath $Staging -Recurse -Force }

        # 新内容已放到入口但校验没过：先撤掉它，再恢复旧入口
        if ($Replaced -and (Test-EntryExists $entry)) { Remove-Item -LiteralPath $entry -Recurse -Force }

        if ($BackupPath -and (Test-Path -LiteralPath $BackupPath) -and -not (Test-EntryExists $entry)) {
            Move-Item -LiteralPath $BackupPath -Destination $entry
            Write-Log "  已回滚：旧入口已从备份恢复到 $entry" 'WARN'
        }
        elseif ($RemovedLink -and -not (Test-EntryExists $entry)) {
            if ($RemovedLink.IsDir) { cmd /c mklink /J "$entry" "$($RemovedLink.Target)" | Out-Null }
            else { cmd /c mklink "$entry" "$($RemovedLink.Target)" | Out-Null }
            Write-Log "  已回滚：旧链接已重建 $entry -> $($RemovedLink.Target)" 'WARN'
        }
        else {
            Write-Log '  回滚：入口保持替换前的状态，无需恢复' 'WARN'
        }
    }
    catch {
        Write-Log ('  回滚本身也失败，请手动检查入口与备份：' + $_.Exception.Message) 'ERROR'
        if ($BackupPath) { Write-Log "  旧内容备份位于：$BackupPath" 'ERROR' }
    }
}

# ---------------------------------------------------------------------------
# 入口清单
# ---------------------------------------------------------------------------
$ruleSource = Join-Path $repoRoot 'rules\global.md'
$skillsSource = Join-Path $repoRoot 'skills'

if (-not (Test-Path -LiteralPath $ruleSource)) { throw "找不到规则源文件：$ruleSource" }
if (-not (Test-Path -LiteralPath $skillsSource)) { throw "找不到 skills 目录：$skillsSource" }

# 全局规则：同一份 rules\global.md 对应三个工具各自的入口文件名
$ruleTargets = @(
    @{ Tool = 'Claude'; Path = Join-Path $userHome '.claude\CLAUDE.md' },
    @{ Tool = 'Codex';  Path = Join-Path $userHome '.codex\AGENTS.md' },
    @{ Tool = 'Trae';   Path = Join-Path $userHome '.trae-cn\user_rules\collaboration.md' }
)

# skills：每个工具的 skills 根目录；仓库 skills\ 下的每个子目录都会放进去
$skillRoots = @(
    @{ Tool = 'Claude'; Path = Join-Path $userHome '.claude\skills' },
    @{ Tool = 'Codex';  Path = Join-Path $userHome '.codex\skills' },
    @{ Tool = 'Trae';   Path = Join-Path $userHome '.trae-cn\skills' }
)

# ---------------------------------------------------------------------------
# 主流程
# ---------------------------------------------------------------------------
$modeText = if ($Apply) { '执行安装（-Apply）' } else { '只读检查（-Check）' }

Write-Log "开始：$modeText"
Write-Log "仓库：$repoRoot"
Write-Log ("环境：PowerShell {0}，用户 {1}" -f $PSVersionTable.PSVersion, $env:USERNAME)

# 安装前先拉取最新仓库内容：只允许快进合并，不会覆盖本地改动；失败（离线、有冲突、有分叉）只警告并继续使用本地内容
if ($Pull) {
    # Windows PowerShell 5.1 在 'Stop' 下会把 git 写到 stderr 的正常进度信息当成异常，这里临时放宽，只看退出码
    $savedPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $pullOutput = (git -C $repoRoot pull --ff-only 2>&1 | Out-String).Trim()
        $pullExit = $LASTEXITCODE
        $ErrorActionPreference = $savedPreference
        if ($pullExit -eq 0) {
            Write-Log ('已拉取最新仓库内容：' + ($pullOutput -replace '\s+', ' ')) 'OK'
        } else {
            Write-Log ('git pull 失败，本次将使用本地仓库内容继续安装（可能不是最新）：' + ($pullOutput -replace '\s+', ' ')) 'WARN'
        }
    } catch {
        $ErrorActionPreference = $savedPreference
        Write-Log ('无法执行 git pull，本次将使用本地仓库内容继续安装（可能不是最新）：' + $_.Exception.Message) 'WARN'
    }
}

# 记录仓库版本；工作区有未提交改动时提示：安装的是工作区当前内容，而非某个提交
try {
    $head = (git -C $repoRoot rev-parse --short HEAD 2>$null)
    $dirtyCount = @(git -C $repoRoot status --porcelain 2>$null).Count
    if ($head) { Write-Log ("仓库版本：{0}，未提交改动文件数：{1}" -f $head, $dirtyCount) }
    if ($dirtyCount -gt 0) { Write-Log '仓库工作区有未提交改动，将以工作区当前内容为准' 'WARN' }
} catch {
    Write-Log '未能读取仓库的 Git 版本信息（可能未安装 git），不影响检查与安装' 'WARN'
}

# 组装所有入口
$specs = New-Object System.Collections.ArrayList
$skillDirs = @(Get-ChildItem -LiteralPath $skillsSource -Directory)

foreach ($t in $ruleTargets) {
    if (-not (Test-Path -LiteralPath (Split-Path -Parent $t.Path))) {
        Write-Log ("跳过（未安装 {0}）：{1}" -f $t.Tool, $t.Path) 'SKIP'
        continue
    }
    [void]$specs.Add(@{ Tool = $t.Tool; Kind = '规则'; Entry = $t.Path; Source = $ruleSource; IsDir = $false })
}
foreach ($root in $skillRoots) {
    if (-not (Test-Path -LiteralPath $root.Path)) {
        Write-Log ("跳过（未安装 {0}）：{1}" -f $root.Tool, $root.Path) 'SKIP'
        continue
    }
    foreach ($skill in $skillDirs) {
        [void]$specs.Add(@{ Tool = $root.Tool; Kind = 'skill'; Entry = (Join-Path $root.Path $skill.Name); Source = $skill.FullName; IsDir = $true })
    }
}

# 逐个入口：先算仓库指纹，再判定状态，需要时替换
$counts = @{ UpToDate = 0; Updated = 0; NeedUpdate = 0; Failed = 0 }
$problems = New-Object System.Collections.ArrayList

foreach ($spec in $specs) {
    $spec.SourceId = Get-ContentId $spec.Source $spec.IsDir
    $label = '[{0}] {1} {2}' -f $spec.Tool, $spec.Kind, $spec.Entry
    $state = Get-EntryState $spec

    if ($state.State -eq 'UpToDate') {
        $counts.UpToDate++
        Write-Log ("已同步  $label") 'OK'
        continue
    }

    Write-Log ("未同步  $label  —— " + $state.Detail) 'WARN'

    if (-not $Apply) {
        $counts.NeedUpdate++
        [void]$problems.Add($label)
        continue
    }

    Write-Log '  开始替换...'
    if (Update-Entry $spec) {
        $counts.Updated++
    } else {
        $counts.Failed++
        [void]$problems.Add($label)
    }
}

# ---------------------------------------------------------------------------
# 汇总与退出码
# ---------------------------------------------------------------------------
$total = $specs.Count
Write-Log ('汇总：共 {0} 个入口，已同步 {1}，本次更新 {2}，待更新 {3}，失败 {4}' -f $total, $counts.UpToDate, $counts.Updated, $counts.NeedUpdate, $counts.Failed)

if (Test-Path -LiteralPath $backupRoot) { Write-Log "旧入口备份目录：$backupRoot（确认无误后可自行删除）" }
Write-Log "日志文件：$logFile"

# 只保留最近 30 份日志，避免无限增长
Get-ChildItem -LiteralPath $LogDir -Filter '*.log' | Sort-Object LastWriteTime -Descending | Select-Object -Skip 30 | Remove-Item -Force -ErrorAction SilentlyContinue

if ($Apply) {
    if ($counts.Failed -gt 0) {
        Write-Log '结论：有入口更新失败，请查看上方 ERROR 行，修复后重新运行。' 'ERROR'
        exit 1
    }
    Write-Log '结论：全部入口已与仓库一致。已打开的工具会话需要新开才会读到新内容。' 'OK'
    exit 0
}

if ($counts.NeedUpdate -gt 0) {
    Write-Log '结论：有入口未与仓库同步。双击 install.bat 即可更新。' 'WARN'
    exit 1
}
Write-Log '结论：全部入口已与仓库同步。' 'OK'
exit 0
