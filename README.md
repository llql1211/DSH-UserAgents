# DSH-UserAgents

一个仅作用于 DSH Host 的 bundle，为**当前工作区**提供用户级 `~/.dsh/AGENTS.md`
指令注入的开关，并在输入框下方显示状态胶囊，而无需修改 DSH 本身。

## 用法

在对话输入框中输入：

- `/user-agents off` —— 停止向**当前工作区**注入 `~/.dsh/AGENTS.md` 和
  `~/.agents/AGENTS.md`。
- `/user-agents on` —— 恢复当前工作区的注入。
- `/user-agents status` —— 查看当前工作区的状态。

该命令运行在 UI 命令平面（command plane）；命令文本及其回复不会发送给模型。
项目级 `AGENTS.md` / `CLAUDE.md` 的加载不受影响。

开关按工作区持久化：同一工作区的新会话、以及 Harness 重启后都会沿用该设置。
工作区以会话记录的项目目录（`session.header.cwd`）为标识。

输入框下方的胶囊显示当前工作区的状态：平时没有边框和背景，带状态色的图标
（开为绿色、关为橙色），字号与下方其他状态读数一致；鼠标悬停时整块胶囊会以
圆角矩形高亮，像状态统计胶囊一样呈现"被选中"的效果。点击胶囊会在开、关之间
切换（等价于执行 `/user-agents off` 或 `/user-agents on`），`/user-agents`
命令仍然可用。窗口变窄、下方状态栏放不下文字时，胶囊会自动收缩为只剩下状态色
图标；空间恢复后文字自动回来。收缩后仍可通过悬浮提示和 `aria-label` 看到完整
状态文本。

## 工作原理

随 DSH 分发的 `@deepseek-ai/dsh-agent-instructions` 加载器会组装一条持久化的
基线消息，其中包含两条链：用户全局链和项目链。本 bundle 注册了一个最外层的
`agent/pre-step` 瀑布监听器，从新准入的指令消息中移除用户全局部分及其对账记录。

开关状态保存在 DSH 的 Host 存储域（domain `user_agents_status`，默认文件
`~/.dsh/storages/user_agents_status.json`）中，按工作区目录的哈希作为键，
记录里同时保存可读的 `path` 便于检查，因此重启后仍可恢复。切换时，斜杠命令还会通过 Session surface
替换改写已提交的指令消息，使之前的用户全局内容也不再到达模型，并追加一条状态
记录供会话投影读取。Web 客户端通过 `useProjection('userAgentsStatus')` 读取该投影，
把状态渲染在 `conversation.composer.dock`（composer 下方的 ambient 区域）。胶囊点击时通过
`ctx.remote.commands.execute()` 执行同一条 `/user-agents` 命令，因此切换入口与命令平面共用
同一套逻辑，状态仍由 Host 投影驱动刷新。

不补丁或替换任何 DSH 包，也不修改本 bundle 之外的任何配置文件。

## 限制

- 工作区标识使用会话记录的项目目录；通过 `cd` 临时改变工作目录不会改变归属。
- 切换时追加的状态记录和消息替换会写入会话日志；这是让胶囊和模型视图保持一致的
  代价。
- 仅匹配两条内置的用户全局显示路径
  （`~/.dsh/AGENTS.md`/`$DSH_HOME/AGENTS.md` 和
  `~/.agents/AGENTS.md`/`$DSH_AGENTS_HOME/AGENTS.md`）。若某个项目文件的相对路径
  恰好是这些字面名称之一，则不受影响。
- 工作区指令预算提示仍可能提到用户全局路径；该提示不包含任何指令内容。
- 段落解析依赖加载器的精确标题
  （`Instructions from:`、`Additional instructions from:`、
  `Updated instructions from:`、`Instructions removed:`）后跟一个空行。
  逐字引用了这类标题行的项目 AGENTS.md 可能被错误切分。
- 斜杠命令需要交互式命令平面（如 Web 客户端）。没有命令平面时，插件仍会加载，
  但只有 pre-step 过滤器生效。状态胶囊需要 Web 客户端与会话投影服务。
- 插件依赖 Host 的 `sessionProjections` 与 `storageDomain` 服务；缺少任一服务时插件不会激活，斜杠命令与状态胶囊均不可用。

## 安装

插件 > 添加插件 > 选择本目录。
