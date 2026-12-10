<!--
维护规则：
- 本文件遵循 Keep a Changelog 1.1.0 与 Semantic Versioning 2.0.0。
- [未发布] 在最上面；已发布版本按新到旧排列，必须带日期（YYYY-MM-DD）。
- 只记录用户可见的改动，分组为 Added / Changed / Deprecated / Removed / Fixed / Security，只显示非空分组。
- 发布时：把 [未发布] 改为"[X.Y.Z] - 日期"，再在最上面新建空的 [未发布]，并补版本对比链接。
- 因严重 bug 撤下的版本标 [YANKED]，不要删掉条目。
- 版本号不带 v，git tag 带 v；compare 链接里的版本号与实际 tag 名逐字一致。
- fork 仓库（可选）：用 +fork.N 时，N 是构建元数据，不参与优先级比较；换上游基线时 N 重置为 1。
- fork 仓库（可选）：改动被上游收录后，原条目加删除线并注明收录版本、日期、PR 号；可加「上游收录情况」小节汇总。
-->

# Changelog

本文件记录本项目所有用户可见的重要改动。

格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
本项目遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [未发布]

## [0.1.0] - 2026-12-10

### Fixed

- 修复状态胶囊在下方统计读数延迟出现、或文字与其他 pill 重叠时不会收缩的问题：现在以完整「图标+文字」宽度为固定判定基准，测量时临时展开文字，观察按钮右缘到相邻读数/行尾的实际空间；收缩后自身只占图标宽度，空间恢复后自动展开。
- 修复开关状态无法持久化的问题：存储域名称使用了连字符，违反 DSH 存储单元名只能包含小写字母、数字和下划线的约束，打开域时被后端以 `malformed-medium` 拒绝且被日志吞掉，导致每次切换只改内存、不落盘。域名改为 `user_agents_status`，默认文件为 `~/.dsh/storages/user_agents_status.json`。
- 修复状态胶囊始终显示为「开」且点击后一直提示「改为 off」的问题：Host 插件未声明 `sessionProjections` 与 `storageDomain` 依赖，导致会话投影从未注册、胶囊读不到状态而回退默认值，工作区开关也未持久化。现在插件会等待这两个服务就绪后再注册投影并加载存储。
- 修复状态胶囊不显示的问题：`ctx.slots.inject` 误传了 locale 命名空间而非目标 slot 名称，导致胶囊组件从未注册到输入框下方的状态栏。
- 修复 `/user-agents on/off` 切换时因状态提示消息缺少 `surfaceOp` 标记导致的命令执行报错。

### Added

- 新增 `CHANGELOG.md`，集中记录用户可见改动。
- 开关改为工作区级并通过 Host 存储域持久化，同一工作区的新会话与重启后均保留设置。
- 输入框下方新增状态胶囊，显示当前工作区的用户级 AGENTS.md 注入状态。

### Changed

- 输入框下方的状态胶囊改为无边框、无背景的轻量样式，保留状态色图标并与其他状态读数字号统一；鼠标悬停时整块胶囊以圆角矩形高亮，点击即可在开/关之间切换用户级 AGENTS.md 注入。
- 插件包名由 `@local/dsh-abcdefed` 改为 `@local/dsh-user-agents`，与仓库名保持一致；已安装的配置同步更新。
- `README.md` 改为中文，便于中文用户阅读。
- `/user-agents on/off/status` 的作用域从当前会话改为当前工作区；项目级指令仍不受影响。

[未发布]: https://github.com/llql1211/DSH-UserAgents/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/llql1211/DSH-UserAgents/compare/15d01752b48271c3f93d63151e920a30f5123b00...v0.1.0
