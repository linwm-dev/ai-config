# ai-config

跨设备同步的 AI 工具全局配置：**全局规则**（Claude / Codex / Trae 共用）与**自建 skills**。

> 本仓库是 **GitHub 公开仓库**（`linwm-dev/ai-config`），里面的所有内容都会被外界看到：不要放凭据、个人信息或公司/项目内部信息，提交时使用 GitHub 的 noreply 邮箱。
> 规则会直接影响 AI 的行为，推送前请确认改动内容，并保护好有写权限的 GitHub 账号。

## 目录结构

```
ai-config/
├── rules/
│   └── global.md          # 全局规则正文（单一数据源）
├── skills/
│   ├── daily-work-log/
│   ├── react-feature-workflow/
│   └── vue3-sfc-standard/ # 含校验脚本与测试，行尾必须保持 LF（见 .gitattributes）
└── scripts/
    └── install.ps1        # 把上面内容链接到本机各工具的入口
```

## 入口对应关系

| 内容 | Claude | Codex | Trae |
| --- | --- | --- | --- |
| 全局规则 `rules/global.md` | `~/.claude/CLAUDE.md`（指引文件，`@` 导入仓库规则） | `~/.codex/AGENTS.md`（符号链接） | `~/.trae-cn/user_rules/collaboration.md`（符号链接） |
| 每个 skill `skills/<名>/` | `~/.claude/skills/<名>` | `~/.codex/skills/<名>` | `~/.trae-cn/skills/<名>` |

规则文件用**符号链接**、skill 目录用**目录联接（junction）**指向本仓库，因此编辑和 `git pull` 都只改仓库里这一份。

## 新设备初始化

```powershell
git clone https://github.com/linwm-dev/ai-config.git E:\开发目录\ai-config
cd E:\开发目录\ai-config
.\scripts\install.ps1            # 先预览
.\scripts\install.ps1 -Apply -StubTools Claude   # 确认后执行：Claude 用指引文件，Codex/Trae 用链接
```

Claude 的入口是脚本生成的本机指引文件：用 `@` 导入仓库里的 `rules/global.md`，本机文件读不到时，再让模型改读本机路径、最后读 GitHub 地址并提醒你。该文件内含本机路径，不进仓库，每台设备各自生成。

- 需要能创建符号链接：Windows 开启「开发者模式」，或用管理员权限运行。
- 入口位置已有旧文件时，脚本会先整体移到 `%USERPROFILE%\.ai-config-backup\<时间戳>\`，不会直接删除。
- 已经指向本仓库的入口会自动跳过，可重复执行；某台设备没装的工具会自动跳过。
- 某个工具不识别链接时，改用 `.\scripts\install.ps1 -Apply -Mode Copy`（复制模式，之后每次 `git pull` 都要重跑一次）。

## 日常使用

- **修改规则 / skill**：直接编辑仓库内文件（或通过入口路径编辑，效果相同），然后提交并推送。
- **其他设备更新**：在仓库目录执行 `git pull --ff-only`，链接模式下无需其他操作。
- **新增 skill**：把目录放进 `skills/`，再运行 `.\scripts\install.ps1 -Apply` 为各工具建立入口。
- 不要用 `git restore` / `git checkout --` 之类命令覆盖未提交的修改；符号链接本身不会因 `git pull` 断开（这点与硬链接不同）。

## 注意事项

- `skills/*/agents/openai.yaml` 是 Codex 用的元数据，Claude 会忽略，保留即可。
- 本仓库**不同步** Claude 的 `memory/`、`settings*.json`、`.credentials.json` 等：它们含本机路径或凭据。
- `rules/global.md` 的「全局配置仓库」一节说明了入口与修改规则；「硬链接保护」一节仅适用于各项目里仍在使用的硬链接文件。
