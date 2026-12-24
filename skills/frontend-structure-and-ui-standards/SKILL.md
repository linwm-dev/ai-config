---
name: frontend-structure-and-ui-standards
description: "读取前端目录结构与命名规范、界面交互与表单规范的对应条目。新建或移动目录和文件、拆分模块、调整接口层 / Store / 路由，以及开发表单、加载反馈、表格操作、弹窗前必须先加载。只改 .vue 内部写法时不使用本 skill，改用 vue3-sfc-standard。"
---

# 前端目录结构与界面交互规范

默认从 `E:\开发目录\公司项目\公共包项目` 读取，其他布局设置 `STANDARDS_HOME` 指向公共包父目录。用脚本从本机公共包仓库读取 `origin/main` 快照。脚本不读工作区，不受未提交修改影响。

## 必读条目

按改动类型读取，命中多行时都要读。拿不准归属时先用 `--list` 看标题，再补读相关条目。

| 任务 | 命令参数 |
| --- | --- |
| 新建或重写页面、迁移功能模块 | `ui`，以及 `structure 0.6 D-FILE D-SCOPE D-VIEW D-COMP` |
| 表单、加载反馈、表格操作、弹窗 | `ui` |
| 新建、移动或重命名目录和文件，拆分组件或模块 | `structure 0.6 D-DIR D-FILE D-SCOPE D-VIEW D-COMP` |
| 接口层 / Store / 路由 | `structure D-API` / `structure D-STORE` / `structure D-ROUTER` |
| 多语言词条 | `structure D-I18N` |
| 新增 `index.ts` 或统一导出 | `structure D-INDEX` |

## 读取方式

在本技能目录执行。需要最新版本时追加 `--fetch`，缺少本机快照时尝试从公开仓库在线读取。

```bash
node scripts/read-standard.mjs ui
node scripts/read-standard.mjs structure --list
node scripts/read-standard.mjs structure D-API D-STORE
node scripts/read-standard.mjs structure D-API D-STORE --part=2
```

- **一次命令只运行一次读取脚本**，不与其他命令拼接，也不接 `head`、`tail` 或重定向，否则输出仍可能被工具截断。
- 结尾是 `[未读完]` 时，按提示的 `--part` 继续读。各段都读到，且最后一段以 `[读取完毕]` 结尾，才算读完。看不到结尾标记说明输出被截断，须重读。
- 提示超过 7 天未同步时，加 `--fetch` 重试。同步失败可继续使用快照，但交付时须说明“可能不是最新”。
- 退出码 3 表示没有读到，不得声称已阅读或遵守：先核对编号后重试；仍失败时按项目约定查阅已验证的原文，必读规范不可用时说明阻断范围。
- 会话上下文被压缩后，摘要不能代替原文。继续写代码前，重读与剩余改动相关的条目。

## 复查与交付

- 写完后对照读过的条目逐条检查本次改动，不符合的先修正，保留的例外说明原因。
- 交付时写一行依据：规范名、版本、提交号、实际读完的条目。没有读到或没有读完的如实说明，不写进依据。
- 两份规范都有 `D-` 编号，引用时带上规范名，如“界面规范 D-01”。
