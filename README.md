# AI全局规则文档和skills

跨设备、跨系统（**Windows / macOS**）同步的 AI 工具全局配置：**全局规则**（Claude / Codex / Trae / Antigravity 共用）与**自建 skills**。

> 本仓库是 **GitHub 公开仓库**（`linwm-dev/ai-config`），里面的所有内容都会被外界看到：不要放凭据、个人信息或公司/项目内部信息，提交时使用 GitHub 的 noreply 邮箱。
> 规则会直接影响 AI 的行为，推送前请确认改动内容（包括测试时临时改动的内容），并保护好有写权限的 GitHub 账号。

## 怎么用（双击即可，无需参数）

| 想做什么 | Windows 双击 | macOS 双击 | 说明 |
| --- | --- | --- | --- |
| 检查是否已同步 | `check.bat` | `check.command` | 只读，逐个入口显示「已同步 / 未同步」，不改任何文件，也不联网 |
| 安装 / 更新 | `install.bat` | `install.command` | 先 `git pull --ff-only` 拉取最新内容，再把不一致的入口更新为仓库内容 |

- **改规则或 skill**：只改仓库里的文件 → 双击安装入口 → 新开工具会话（已打开的会话不会实时更新）。
- **不确定有没有同步**：双击检查入口。**没有自动同步**，忘了运行就是没同步。
- **不要直接改各工具的入口文件**：它们只是副本，下次安装会被仓库内容覆盖（旧内容会先备份）。
- 窗口末尾显示 `[DONE]` / `[OK]` 表示成功，`[FAILED]` / `[OUT OF SYNC]` / `[ERROR]` 时往上看日志。

## 新设备初始化

前提：已安装 **Git** 和 **Node.js 18 及以上**（脚本只用 Node 自带模块，不需要 `npm install`）。

```
git clone https://github.com/linwm-dev/ai-config.git
```

克隆到哪里都行（Windows 上建议 `E:\开发目录\开源项目\ai-config`）。然后先双击检查入口看现状，确认后双击安装入口。

### macOS 额外说明

- `.command` 文件在仓库里已设为可执行，`git clone` 后直接双击即可。如果是从网页下载 zip 解压的，需要先执行 `chmod +x install.command check.command`，并在「系统设置 → 隐私与安全性」里允许运行。
- 从 Finder 双击启动的终端，`PATH` 里可能没有 Homebrew / nvm / volta 装的 `node`，脚本已自动补上常见位置；仍提示找不到 Node.js 时，请确认 `which node` 有输出。
- macOS 上 Trae 的目录可能与 Windows 不同。引擎会同时尝试 `~/.trae-cn` 和 `~/.trae`，**目录不存在就自动跳过**，不会报错也不会创建。如果检查结果里没有 Trae，请确认 Trae 的用户目录，需要时在 `scripts/sync.mjs` 顶部的 `TOOLS` 表里补上。

## 工作方式

**仓库是唯一数据源，各工具的入口放的是它的独立副本**（不是链接，也不是引用）。

```
ai-config/
├── AGENTS.md                       # 仓库自身的协作规范，不分发到各工具
├── install.bat / install.command   # 双击：拉取最新并安装/更新（Windows / macOS）
├── check.bat   / check.command     # 双击：只读检查是否已同步（Windows / macOS）
├── rules/
│   └── global.md                   # 全局规则正文（单一数据源）
├── skills/
│   ├── daily-work-log/
│   ├── frontend-structure-and-ui-standards/  # 按需读取前端规范
│   ├── overtime-request/
│   ├── react-feature-workflow/
│   └── vue3-sfc-standard/          # 含校验脚本与测试，行尾必须保持 LF（见 .gitattributes）
└── scripts/
    ├── sync.mjs                    # 同步引擎（Node.js，Windows / macOS 通用）
    ├── sync.test.mjs               # 引擎的自动化测试
    └── read-scripts.test.mjs       # 规范读取脚本的自动化测试
```

| 工具 | 全局规则 `rules/global.md` | 每个 skill `skills/<名>/` |
| --- | --- | --- |
| Claude | `~/.claude/CLAUDE.md` | `~/.claude/skills/<名>` |
| Codex | `~/.codex/AGENTS.md` | `~/.codex/skills/<名>` |
| Trae | `~/.trae-cn/user_rules/collaboration.md` | `~/.trae-cn/skills/<名>`（国际版两列均用 `~/.trae/`） |
| Antigravity | `~/.gemini/AGENTS.md` | `~/.gemini/config/skills/<名>` |

只处理本仓库里列出的 skill，不碰入口目录里的其他 skill（如 Codex 的 `.system`、`playwright`）；某台设备没装的工具会自动跳过。新增 skill：把目录放进 `skills/`，再双击安装入口。

### Antigravity 首次使用

- 先启动一次 Antigravity。脚本检测到 `~/.gemini/antigravity/` 或 `~/.gemini/antigravity-cli/` 才处理这一行，只有 `~/.gemini/` 时跳过。检查只报告缺失，安装时会创建缺少的 `config/skills/`。
- `~/.gemini/` 可能与其他工具共用。安装会备份并替换已有的 `~/.gemini/AGENTS.md` 和同名 skill，其他读取该文件的工具也会受影响。已有自定义规则请先核对。`GEMINI.md` 不会被修改，避免在两个文件里重复配置相同规则。
- 安装后新开会话，在 Customizations 中核对全局规则和技能。文件同步只验证副本一致，实际加载取决于客户端和上下文预算。详见官方 [Rules](https://antigravity.google/docs/rules/) 和 [Agent skills](https://antigravity.google/docs/skills/)。

## 怎么判断「已同步」

- **文件**（规则）：对入口和仓库里的文件各算 SHA256，相同才算一致。
- **目录**（skill）：列出目录下每一项的「相对路径 + 类型 + 文件哈希」，排序后整体哈希，相同才算一致。多一个文件、少一个文件、空目录差异、改一个字节都会被发现；不看修改时间和文件大小。
- 入口是符号链接、联接或硬链接时，即使内容一致也算未同步（因为不是独立副本），安装时会换成真实副本。
- **只替换不一致的入口**，已同步的入口不会被触碰。
- **重复与残留的 skill 会给出警告**，但不改动文件，也不影响退出码，需要确认后手动移走：
  - 按 skill 目录路径计数。同一路径只提示一次，合并显示涉及的工具（如 `[Codex / Antigravity]`）。不同目录的同名 skill 分别计数。
  - 重复：Codex 和 Antigravity 都会检查 `~/.agents/skills/` 中的同名项。Antigravity 还检查旧版 IDE 的 `~/.gemini/antigravity/skills/` 和 CLI 的 `~/.gemini/antigravity-cli/skills/`、`~/.gemini/skills/`。这些额外目录只读，各客户端的加载范围和优先级可能不同。
  - 残留：仓库里已删除或改名的 skill（从 Git 历史推断）仍留在各工具的入口目录里。
- 比较的是**本地仓库的当前内容**，不是 GitHub 上的最新版；仓库里有未提交的改动时，按这些改动的内容算。文件权限、可执行位不参与比较。

## 安装时脚本做了什么

1. 把新内容先复制到入口同目录下的临时位置，读回校验与仓库逐字节一致后，才去动旧入口。
2. 旧入口整体移到 `~/.ai-config-backup/<时间戳>/`，不会直接删除；旧入口若是链接，只摘除链接本身。
3. 换上新内容后再读回一次，与仓库比对；不一致则自动回滚到旧入口（旧入口是链接时会重建链接）。
4. 全程写日志：窗口里显示的同时保存到 `~/.ai-config-logs/`（保留最近 30 份）；任一入口失败时退出码为 1。
5. `git pull` 失败（离线、有冲突等）时只警告，继续使用本地仓库内容安装，窗口里会有黄色提示，注意看一眼。

## 命令行用法与测试（可选）

```
node scripts/sync.mjs --check          # 只读检查：全部一致退出码 0，有不一致 1，参数错误 2
node scripts/sync.mjs --apply          # 安装（不拉取）
node scripts/sync.mjs --apply --pull   # 先 git pull --ff-only 再安装（等同安装入口）
node --test scripts/sync.test.mjs      # 运行引擎的自动化测试（用临时目录，不碰真实配置）
```

测试覆盖：空环境、重复安装不触碰已同步入口、规则/skill 变化只替换对应入口、多文件/少文件/改一个字节、联接/符号链接/硬链接入口、故障注入后的自动回滚、未安装的工具被跳过、其他 skill 不被触碰、重复与残留 skill 的警告、`--pull` 失败只警告、日志与退出码等。在新设备（尤其是 macOS）上跑一遍可以确认环境没问题。

## 注意事项

- `skills/*/agents/openai.yaml` 是 Codex 用的元数据，Claude 会忽略，保留即可。
- 本仓库**不同步** Claude 的 `memory/`、`settings*.json`、`.credentials.json` 等：它们含本机路径或凭据。
- 脚本不创建链接，不需要管理员权限或 Windows 开发者模式。
- 各仓库只维护 `AGENTS.md`。上级目录启动及嵌套项目可能需要主动读取，不依赖工具自动展开链接。内部索引和关键词仅保留在私有目录。
- 日报和加班申请默认读取 `E:\开发目录\公司项目.code-workspace` 的本地 Git 根目录。调整范围时修改工作区，非 Git 文档目录会跳过。
- 目录与交互规范通过 `frontend-structure-and-ui-standards` 按章节读取，Vue 组件规范使用 `vue3-sfc-standard`。
- 是否必须遵守这些前端规范，由各项目的 `AGENTS.md` 写明，全局规则不写技术栈专属要求。新建 Vue 项目时，在它的 `AGENTS.md` 里写上要加载的 skill。
- 两个前端 skill 的 `scripts/paginate.mjs` 内容必须一致。修改读取脚本后运行 `node --test scripts/read-scripts.test.mjs`。
- 本机路径是 Windows 示例。其他设备按实际目录执行，规范脚本可通过 `STANDARDS_HOME` 指定两个公共包的父目录。
