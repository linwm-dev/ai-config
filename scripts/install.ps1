<#
.SYNOPSIS
  把仓库中的全局规则与 skills 链接到本机各 AI 工具（Claude / Codex / Trae）的入口位置。

.DESCRIPTION
  - 默认只「预览」：打印每个入口当前状态与将执行的动作，不改动任何文件。
  - 加 -Apply 才真正执行。
  - 入口位置已有「非本仓库」的文件/目录时，先整体移动到 %USERPROFILE%\.ai-config-backup\<时间戳>\ 再建立链接，
    不会直接删除；入口已经指向本仓库时自动跳过，可重复执行。
  - 只处理本仓库 skills\ 下列出的 skill，不触碰入口目录里的其他 skill（如 Codex 的 .system、playwright）。
  - 入口的父目录不存在（该设备没装对应工具）时自动跳过。

.PARAMETER Apply
  真正执行；缺省仅预览。

.PARAMETER Mode
  Link（默认）：规则用文件符号链接、skills 用目录联接（junction）。仓库 git pull 后各入口自动生效，且不会像硬链接那样被 git 打断。
  Copy：直接复制一份。仅当某个工具不识别链接时作为退路使用，此时每次 git pull 后需重新运行本脚本。

.PARAMETER StubTools
  指定哪些工具的全局规则入口改为「指引文件」而非链接（用 @ 导入仓库规则，读不到时回退到 GitHub 地址）。
  仅 Claude Code 支持 @ 导入，建议只写 Claude。

.EXAMPLE
  .\install.ps1            # 预览
  .\install.ps1 -Apply     # 执行
  .\install.ps1 -Apply -Mode Copy
  .\install.ps1 -Apply -StubTools Claude   # Claude 用指引文件，Codex/Trae 仍用链接
#>
[CmdletBinding()]
param(
    [switch]$Apply,
    [ValidateSet('Link', 'Copy')]
    [string]$Mode = 'Link',

    # 这些工具的「全局规则」入口不做链接，而是生成一个本机的指引文件（用 @ 导入仓库规则，读不到时再回退到 GitHub 地址）。
    # 目前只有 Claude Code 支持 @ 导入，因此建议只写 Claude；例：-StubTools Claude
    [ValidateSet('Claude', 'Codex', 'Trae')]
    [string[]]$StubTools = @()
)

$ErrorActionPreference = 'Stop'

# 仓库根目录（本脚本位于 <repo>\scripts\）
$repoRoot = Split-Path -Parent $PSScriptRoot
$userHome = $env:USERPROFILE
$backupRoot = Join-Path $userHome ('.ai-config-backup\' + (Get-Date -Format 'yyyyMMdd-HHmmss'))

# ---------------------------------------------------------------------------
# 入口定义
# ---------------------------------------------------------------------------

# 全局规则：同一份 rules\global.md 对应三个工具各自的入口文件名
$ruleSource = Join-Path $repoRoot 'rules\global.md'
$ruleTargets = @(
    @{ Tool = 'Claude'; Path = Join-Path $userHome '.claude\CLAUDE.md' },
    @{ Tool = 'Codex';  Path = Join-Path $userHome '.codex\AGENTS.md' },
    @{ Tool = 'Trae';   Path = Join-Path $userHome '.trae-cn\user_rules\collaboration.md' }
)

# 指引文件里的 GitHub 兜底地址：本机仓库缺失或未同步时，让模型改读远程规则
$remoteRulesUrl = 'https://github.com/linwm-dev/ai-config/blob/main/rules/global.md'

# skills：每个工具的 skills 根目录；仓库 skills\ 下的每个子目录都会放进去
$skillRoots = @(
    @{ Tool = 'Claude'; Path = Join-Path $userHome '.claude\skills' },
    @{ Tool = 'Codex';  Path = Join-Path $userHome '.codex\skills' },
    @{ Tool = 'Trae';   Path = Join-Path $userHome '.trae-cn\skills' }
)

# ---------------------------------------------------------------------------
# 辅助函数
# ---------------------------------------------------------------------------

# 取路径的规范形式（不要求存在），用于不区分大小写地比较链接目标
function Get-NormalizedPath([string]$Path) {
    return ([IO.Path]::GetFullPath($Path)).TrimEnd('\').ToLowerInvariant()
}

# 判断入口当前是否已经「等价于」源：
#   Link 模式：是符号链接/联接且目标正是 $Source
#   Copy 模式：内容与 $Source 逐文件一致
function Test-EntryUpToDate([string]$Entry, [string]$Source, [bool]$IsDir) {
    if (-not (Test-Path -LiteralPath $Entry)) { return $false }
    $item = Get-Item -LiteralPath $Entry -Force

    if ($Mode -eq 'Link') {
        if ($item.LinkType -notin @('SymbolicLink', 'Junction')) { return $false }
        $target = @($item.Target)[0]
        if (-not $target) { return $false }
        return (Get-NormalizedPath $target) -eq (Get-NormalizedPath $Source)
    }

    # Copy 模式：链接不算「已是副本」，必须是普通文件/目录且内容一致
    if ($item.LinkType -in @('SymbolicLink', 'Junction')) { return $false }
    if (-not $IsDir) {
        return (Get-FileHash -LiteralPath $Entry).Hash -eq (Get-FileHash -LiteralPath $Source).Hash
    }
    $a = Get-TreeSignature $Entry
    $b = Get-TreeSignature $Source
    return -not (Compare-Object $a $b)
}

# 目录内所有文件的「相对路径|哈希」清单，用于比较两棵目录树是否一致
function Get-TreeSignature([string]$Dir) {
    $base = (Resolve-Path -LiteralPath $Dir).Path
    Get-ChildItem -LiteralPath $base -Recurse -File -Force | ForEach-Object {
        $_.FullName.Substring($base.Length) + '|' + (Get-FileHash -LiteralPath $_.FullName).Hash
    }
}

# 把已有入口整体移到备份目录（链接本身则直接摘除，绝不递归删除链接指向的内容）
function Move-EntryToBackup([string]$Entry, [string]$Tool) {
    $item = Get-Item -LiteralPath $Entry -Force
    if ($item.LinkType -in @('SymbolicLink', 'Junction')) {
        # 只摘链接本身：用非递归的 .NET 删除，避免 PowerShell 5.1 对联接 -Recurse 时误删目标内容
        if ($item.PSIsContainer) { [IO.Directory]::Delete($Entry) } else { [IO.File]::Delete($Entry) }
        return '已摘除旧链接'
    }
    $dest = Join-Path $backupRoot (Join-Path $Tool (Split-Path -Leaf $Entry))
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
    Move-Item -LiteralPath $Entry -Destination $dest
    return "已备份到 $dest"
}

# 建立入口：Link 用 mklink（开发者模式或管理员下无需额外提权），Copy 用复制
function New-Entry([string]$Entry, [string]$Source, [bool]$IsDir) {
    if ($Mode -eq 'Copy') {
        Copy-Item -LiteralPath $Source -Destination $Entry -Recurse -Force
        return
    }
    if ($IsDir) {
        cmd /c mklink /J "$Entry" "$Source" | Out-Null
    } else {
        cmd /c mklink "$Entry" "$Source" | Out-Null
    }
    if ($LASTEXITCODE -ne 0) {
        throw "mklink 失败（退出码 $LASTEXITCODE）：$Entry -> $Source。文件符号链接需要开启 Windows「开发者模式」或使用管理员权限。"
    }
}

# 处理单个入口并输出一行结果
function Install-Entry([string]$Tool, [string]$Entry, [string]$Source, [bool]$IsDir) {
    $label = "[{0}] {1}" -f $Tool, $Entry

    if (Test-EntryUpToDate $Entry $Source $IsDir) {
        Write-Host ("  跳过（已是最新）  " + $label) -ForegroundColor DarkGray
        return
    }

    $note = ''
    $exists = Test-Path -LiteralPath $Entry
    if ($exists) {
        $kind = (Get-Item -LiteralPath $Entry -Force).LinkType
        if (-not $kind) { $kind = '普通文件/目录' }
        $note = "（现状：$kind，将先备份）"
    }

    if (-not $Apply) {
        Write-Host ("  将处理            " + $label + " " + $note) -ForegroundColor Yellow
        return
    }

    if ($exists) { $null = Move-EntryToBackup $Entry $Tool }
    New-Entry $Entry $Source $IsDir
    Write-Host ("  已处理            " + $label + " " + $note) -ForegroundColor Green
}

# 生成指引文件内容。@ 行使用正斜杠路径，避免反斜杠与中文路径在导入语法里出问题。
function Get-StubContent {
    $localPath = $ruleSource
    $importPath = $localPath.Replace('\', '/')
    $lines = @(
        '# 全局协作规范（指引文件）',
        '',
        '> 本文件由 ai-config 仓库的 scripts/install.ps1 生成，仅在本机有效，请勿在此编辑；规则正文在下方导入的文件中。',
        '',
        "@$importPath",
        '',
        '若上面的规则文件不存在或没有被加载：',
        "1. 先读取本机文件 $localPath ；",
        "2. 仍读不到时，读取 $remoteRulesUrl ，并提醒用户本机 ai-config 仓库缺失或未同步；",
        '3. 两处都读不到时，明确告知用户全局规则未加载，不要假装已遵循。'
    )
    return (($lines -join "`n") + "`n")
}

# 处理「指引文件」入口：内容已一致则跳过；否则先备份旧入口（含链接）再写入新文件
function Install-StubEntry([string]$Tool, [string]$Entry) {
    $label = "[{0}] {1}" -f $Tool, $Entry
    $content = Get-StubContent

    if (Test-Path -LiteralPath $Entry) {
        $item = Get-Item -LiteralPath $Entry -Force
        if (-not $item.LinkType -and ([IO.File]::ReadAllText($Entry, [Text.Encoding]::UTF8) -eq $content)) {
            Write-Host ("  跳过（已是最新）  " + $label + "（指引文件）") -ForegroundColor DarkGray
            return
        }
    }

    $exists = Test-Path -LiteralPath $Entry
    $note = '（改为指引文件'
    if ($exists) { $note += '，现状：' + $(if ((Get-Item -LiteralPath $Entry -Force).LinkType) { (Get-Item -LiteralPath $Entry -Force).LinkType } else { '普通文件' }) + '，将先备份' }
    $note += '）'

    if (-not $Apply) {
        Write-Host ("  将处理            " + $label + " " + $note) -ForegroundColor Yellow
        return
    }

    if ($exists) { $null = Move-EntryToBackup $Entry $Tool }
    # 无 BOM 的 UTF-8，避免 BOM 干扰 @ 导入行的解析
    [IO.File]::WriteAllText($Entry, $content, (New-Object Text.UTF8Encoding($false)))
    Write-Host ("  已处理            " + $label + " " + $note) -ForegroundColor Green
}

# ---------------------------------------------------------------------------
# 主流程
# ---------------------------------------------------------------------------

Write-Host ("仓库：{0}" -f $repoRoot)
Write-Host ("模式：{0}    执行：{1}" -f $Mode, $(if ($Apply) { '是' } else { '否（仅预览，加 -Apply 才会执行）' }))

if (-not (Test-Path -LiteralPath $ruleSource)) { throw "找不到规则源文件：$ruleSource" }

Write-Host "`n== 全局规则 ==" -ForegroundColor Cyan
foreach ($t in $ruleTargets) {
    # 父目录不存在说明本机没装该工具，跳过
    if (-not (Test-Path -LiteralPath (Split-Path -Parent $t.Path))) {
        Write-Host ("  跳过（未安装）    [{0}] {1}" -f $t.Tool, $t.Path) -ForegroundColor DarkGray
        continue
    }
    if ($t.Tool -in $StubTools) {
        Install-StubEntry $t.Tool $t.Path
    } else {
        Install-Entry $t.Tool $t.Path $ruleSource $false
    }
}

Write-Host "`n== Skills ==" -ForegroundColor Cyan
$skillDirs = Get-ChildItem -LiteralPath (Join-Path $repoRoot 'skills') -Directory
foreach ($root in $skillRoots) {
    if (-not (Test-Path -LiteralPath $root.Path)) {
        Write-Host ("  跳过（未安装）    [{0}] {1}" -f $root.Tool, $root.Path) -ForegroundColor DarkGray
        continue
    }
    foreach ($skill in $skillDirs) {
        Install-Entry $root.Tool (Join-Path $root.Path $skill.Name) $skill.FullName $true
    }
}

if ($Apply -and (Test-Path -LiteralPath $backupRoot)) {
    Write-Host ("`n旧文件已备份在：{0}（确认无误后可自行删除）" -f $backupRoot) -ForegroundColor Cyan
}
if (-not $Apply) {
    Write-Host "`n以上仅为预览，未改动任何文件。确认后运行：.\scripts\install.ps1 -Apply" -ForegroundColor Cyan
}
