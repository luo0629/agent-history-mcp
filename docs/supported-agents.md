# 支持的 AI Coding Agent 详表 / Supported AI Coding Agents

`agent-history-mcp` 基于 4 大可复用存储原型基类，以纯本地只读方式开箱覆盖 **17+ 主流 CLI 与 IDE Coding Agent**，并提供通用导入兜底。

## CLI 工具

| 工具 | `agent_id` | 支持方式与特色能力 |
| :--- | :--- | :--- |
| **Codex CLI** | `codex` | JSONL 流解析，透明解压 `.jsonl.zst` / `.gz` 归档与 `cwd` 识别 |
| **Claude Code** | `claude` | 解析主会话与 `subagents`，保留树状关系与编码目录校验 |
| **Gemini CLI** | `gemini` | 兼容 JSON / JSONL 对话、`logs.json` 及 `projects.json` 映射 |
| **Pi** | `pi` | 完整保留 DAG 多分支与 `branch_summary`，支持按分支阅读 |
| **OpenCode** | `opencode` | 只读白名单 SQLite 表，严格隔离凭据与认证表 |
| **Aider** | `aider` | 自动关联已发现项目根目录的 `.aider.chat.history.md` |
| **GitHub Copilot CLI** | `copilot_cli` | 解析 `workspace.yaml` 与 `events.jsonl` 会话事件流 |
| **Qoder CLI / Qoder CLI CN** | `qoder` | 从 `projects/<project>/<id>.jsonl` 沿活动叶回溯，保留附件节点连接，默认排除子代理、推理与工具结果 |
| **DeepSeek Harness CLI** | `deepseek_harness` | 从 `sessions/<project>/<session>/session.vN.jsonl[.zstd]` 读取 v3/v4；每个目录仅选择最高代，不重复索引旧代 |

## IDE 与桌面端工具

| 工具 | `agent_id` | 支持方式与特色能力 |
| :--- | :--- | :--- |
| **Cursor** | `cursor` | B-Tree 范围索引直读 `state.vscdb`，支持单会话 `O(1)` 现场直读 |
| **Antigravity** | `antigravity` | 直达解析 `brain/<id>` 紧凑版 `transcript.jsonl` |
| **VS Code Copilot Chat** | `vscode_copilot` | 兼容新旧 JSONL / JSON 会话，自动反查 `workspace.json` 项目路径 |
| **Cline** | `cline` | 支持 VS Code / Cursor / Windsurf 多宿主任务历史解析 |
| **Roo Code** | `roo_code` | 同构支持多宿主任务目录与对话记录解析 |
| **Kiro IDE** | `kiro` | 双版本解析链：同时兼容 1.x `messages.jsonl` 与旧版执行 JSON |
| **Augment / Auggie** | `augment` | 探测本地 `sessions/` JSON / JSONL 并兼容导出文件 |
| **Windsurf Cascade** | `windsurf` | 诚实探测加密 `.pb` 文件（AES-256-GCM），自动索引 Markdown 导出 |
| **Qoder IDE / Qoder CN IDE** | `qoder` | 按顺序读取 `projects/<project>/transcript/<id>.jsonl`；只读已有 transcript，不需要安装 Hook |
| **DeepSeek Harness Desktop** | `deepseek_harness` | 读取与 CLI 相同的本地 v3/v4 JSONL；不读取 SQLite 或远端历史 |

Qoder 国际版与国内版共用 `qoder`，同一客户端的 IDE 和 CLI 也共用这个过滤器。请使用 `list_sessions` 返回的完整 `id` 读取重名会话。DSH 的未知最高代不会回退到旧日志；`doctor --agent deepseek_harness` 会提示不兼容格式。路径覆盖与客户端配置见[配置指南](./configuration.md)。

## 通用导入兜底

| 工具 | `agent_id` | 支持方式与特色能力 |
| :--- | :--- | :--- |
| **Universal Import** | `universal_import` | 将任意工具导出的 MD / JSON / JSONL / HTML 放入 `~/.agent-history/imports/` 即可统一检索 |
