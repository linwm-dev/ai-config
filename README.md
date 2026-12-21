# ai-config

跨设备同步的 AI 工具全局配置：**全局规则**（Claude / Codex / Trae 共用）与**自建 skills**。

> 本仓库是 **GitHub 公开仓库**（`linwm-dev/ai-config`），里面的所有内容都会被外界看到：不要放凭据、个人信息或公司/项目内部信息，提交时使用 GitHub 的 noreply 邮箱。
> 规则会直接影响 AI 的行为，推送前请确认改动内容，并保护好有写权限的 GitHub 账号。

## 怎么用（双击即可，无需参数）

| 想做什么 | 双击 | 说明 |
| --- | --- | --- |
| 检查是否已同步 | `check.bat` | 只读，逐个入口对比并显示「已同步 / 未同步」，不改任何文件 |
| 安装 / 更新 | `install.bat` | 先 `git pull --ff-only` 拉取最新内容，再把不一致的入口更新为仓库内容 |

- **改规则或 skill**：只改仓库里的文件 → 双击 `install.bat` → 新开工具会话（已打开的会话不会实时更新）。
- **不确定有没有同步**：双击 `check.bat`。**没有自动同步**，忘了运行就是没同步。
- **不要直接改各工具的入口文件**：它们只是副本，下次安装会被仓库内容覆盖（旧内容会先备份）。
- 新设备：先 `git clone https://github.com/linwm-dev/ai-config.git E:\开发目录\ai-config`，再双击 `check.bat` 看现状，确认后双击 `install.bat`。

## 工作方式

**仓库是唯一数据源，各工具的入口放的是它的独立副本**（不是链接，也不是引用）。

## 目录结构

```
ai-config/
├── install.bat            # 双击：拉取最新并安装/更新
├── check.bat              # 双击：只读检查是否已同步
├── rules/
│   └── global.md          # 全局规则正文（单一数据源）
├── skills/
│   ├── daily-work-log/
│   ├── react-feature-workflow/
│   └── vue3-sfc-standard/ # 含校验脚本与测试，行尾必须保持 LF（见 .gitattributes）
└── scripts/
    └── sync.ps1           # 同步引擎，install.bat / check.bat 只是对它的封装
```

> `.ps1` 文件在 Windows 上双击默认不会运行（会用记事本打开），所以用 `.bat` 做双击入口。

## 入口对应关系

| 内容 | Claude | Codex | Trae |
| --- | --- | --- | --- |
| 全局规则 `rules/global.md` | `~/.claude/CLAUDE.md` | `~/.codex/AGENTS.md` | `~/.trae-cn/user_rules/collaboration.md` |
| 每个 skill `skills/<名>/` | `~/.claude/skills/<名>` | `~/.codex/skills/<名>` | `~/.trae-cn/skills/<名>` |

只处理本仓库里列出的 skill，不碰入口目录里的其他 skill（如 Codex 的 `.system`、`playwright`）；某台设备没装的工具会自动跳过。新增 skill：把目录放进 `skills/`，再双击 `install.bat`。

## 安装时脚本做了什么

1. 把新内容先复制到入口同目录下的临时位置，读回校验与仓库逐文件一致后，才去动旧入口。
2. 旧入口整体移到 `%USERPROFILE%\.ai-config-backup\<时间戳>\`，不会直接删除；旧入口若是符号链接或联接，只摘除链接本身。
3. 换上新内容后再读回一次，与仓库比对；不一致则自动回滚到旧入口。
4. 全程写日志：窗口里显示的同时保存到 `%USERPROFILE%\.ai-config-logs\`（保留最近 30 份）；任一入口失败时窗口显示 `[FAILED]`，退出码为 1。
5. `git pull` 失败（离线、有冲突等）时只警告，继续使用本地仓库内容安装，窗口里会有黄色提示，注意看一眼。

## 命令行用法（可选）

双击只是对下面命令的封装，需要时也可以在终端里运行：

```powershell
.\scripts\sync.ps1 -Check          # 只读检查，全部一致退出码为 0，有不一致为 1
.\scripts\sync.ps1 -Apply          # 安装（不拉取）
.\scripts\sync.ps1 -Apply -Pull    # 先 git pull --ff-only 再安装（等同 install.bat）
```

## 注意事项

- `skills/*/agents/openai.yaml` 是 Codex 用的元数据，Claude 会忽略，保留即可。
- 本仓库**不同步** Claude 的 `memory/`、`settings*.json`、`.credentials.json` 等：它们含本机路径或凭据。
- 脚本需要 Windows PowerShell 5.1 及以上和 Git，不需要管理员权限，也不需要开发者模式（不创建链接）。
- `check.bat` 只对比本地仓库与各入口，不联网，不会告诉你远程是否有更新；`install.bat` 才会拉取。
- `rules/global.md` 的「全局配置仓库」一节说明了入口与修改规则；「硬链接保护」一节仅适用于各项目里仍在使用的硬链接文件。
