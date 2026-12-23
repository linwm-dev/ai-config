---
name: frontend-structure-and-ui-standards
description: "读取前端目录结构与命名规范、界面交互与表单规范的对应条目。新建或移动目录和文件、拆分模块、调整接口层 / Store / 路由，以及开发表单、加载反馈、表格操作、弹窗前必须先加载。只改 .vue 内部写法时不使用本 skill，改用 vue3-sfc-standard。"
---

# 前端目录结构与界面交互规范

默认从 `E:\开发目录\公司项目\公共包项目` 读取，其他布局设置 `STANDARDS_HOME` 指向公共包父目录。用脚本从本机公共包仓库读取 `origin/main` 快照。脚本不读工作区，不受未提交修改影响。

| 任务 | 命令参数 |
| --- | --- |
| 表单、加载反馈、表格操作、弹窗 | `ui` |
| 新建或移动目录、文件，拆分模块 | `structure --list`，再按编号读取，如 `structure D-SCOPE D-VIEW` |
| 接口层 / Store / 路由 | `structure D-API` / `structure D-STORE` / `structure D-ROUTER` |

在本技能目录执行。需要最新版本时追加 `--fetch`，缺少本机快照时尝试从公开仓库在线读取。

```bash
node scripts/read-standard.mjs ui
node scripts/read-standard.mjs structure --list
node scripts/read-standard.mjs structure D-API D-STORE
```

- 提示超过 7 天未同步时，加 `--fetch` 重试。同步失败可继续使用快照，但交付时须说明“可能不是最新”。
- 只有输出以 `[读取完毕]` 结尾才算读到。退出码 3 表示没有读到，不得声称已阅读或遵守：能缩小章节的先重试；仍失败时按项目约定查阅已验证的原文，必读规范不可用时说明阻断范围。
- 两份规范都有 `D-` 编号，引用时带上规范名，如“界面规范 D-01”。
- 交付时写一行依据：规范名、版本、提交号、实际用到的编号。
