<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/title-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./assets/title-light.svg" />
  <img src="./assets/title-light.svg" alt="agent-history-mcp" width="560" />
</picture>

**跨 AI Coding Agent 的统一本地历史检索与无缝上下文交接 MCP Server**

<p align="center">
  <a href="https://www.npmjs.com/package/agent-history-mcp"><img src="https://img.shields.io/npm/v/agent-history-mcp?color=cb3837&logo=npm&logoColor=white" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/agent-history-mcp"><img src="https://img.shields.io/npm/dt/agent-history-mcp?color=2563eb&logo=npm&logoColor=white" alt="npm downloads" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%3E%3D22.5-339933?logo=node.js&logoColor=white" alt="Node.js" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /></a>
  <a href="https://modelcontextprotocol.io/"><img src="https://img.shields.io/badge/Protocol-MCP%20STDIO-8A2BE2" alt="MCP" /></a>
  <a href="#快速开始"><img src="https://img.shields.io/badge/Native%20Compile-Zero%20node--gyp-brightgreen" alt="Zero Native Deps" /></a>
</p>

**简体中文** · [English](./README.en.md)

<br />

<img src="./assets/demo.gif" alt="agent-history-mcp Cross-Agent Handoff Demo" width="100%" />

</div>

---

## 为什么做 agent-history-mcp？

当你在同一个项目上交替使用 **Codex CLI**、**Claude Code**、**Cursor**、**Gemini CLI**、**Antigravity** 或 **Pi** 时，各工具的对话历史彼此隔离、格式互不兼容，切换工具上下文瞬间断层。

**agent-history-mcp** 提供一个**纯本地、只读、零正文副本**的统一 STDIO MCP Server：所有客户端共享同一套 6 个只读工具，切工具后只需一句 **“接手我刚才在 Codex 里关于这个项目的工作继续开发”**，即可毫秒级定位会话并现场直读最新纯对话，无缝续写。

> **偏好零常驻 MCP 开销的 Skill 形态？** 查看独立项目 **[agent-history-skills](https://github.com/luo0629/agent-history-skills)**（单文件零依赖引擎，`npx skills add luo0629/agent-history-skills` 一键安装）。

---

## 快速开始

> **环境要求**：Node.js `>= 22.5.0`（使用内置 `node:sqlite` 与原生 `Intl.Segmenter`，零 C++ 编译依赖）

### 方式一：CLI 工具一行命令安装

```bash
# Claude Code（全局生效）
claude mcp add agent-history -s user -- npx -y agent-history-mcp@latest

# Codex CLI（自动写入 ~/.codex/config.toml）
codex mcp add agent-history -- npx -y agent-history-mcp@latest

# Gemini CLI（全局生效）
gemini mcp add -s user agent-history -- npx -y agent-history-mcp@latest

# Qoder CLI (国际版 / 国内版)
qoder mcp add agent-history -- npx -y agent-history-mcp@latest
qodercn mcp add agent-history -- npx -y agent-history-mcp@latest
```

### 方式二：通用 `mcpServers` JSON（Qoder IDE / Qoder CN IDE / Cursor / Antigravity / Windsurf / Cline / Roo Code / Kiro / Augment）

```json
{
  "mcpServers": {
    "agent-history": {
      "command": "npx",
      "args": ["-y", "agent-history-mcp@latest"]
    }
  }
}
```

> 需要 **DeepSeek Harness / OpenCode / VS Code / Codex 手动配置**、**完整 CLI 子命令**或**从源码本地构建**？查看 [配置与构建指南](./docs/configuration.md)，或运行 `npx -y agent-history-mcp@latest print-config`。

---

## 支持的 AI Coding Agent

- **CLI 工具**：Codex CLI · Claude Code · Gemini CLI · Pi · OpenCode · Aider · GitHub Copilot CLI · Qoder CLI (国际版 / 国内版) · DeepSeek Harness
- **IDE 与桌面端**：Cursor · Antigravity · VS Code Copilot Chat · Cline · Roo Code · Kiro IDE · Augment / Auggie · Windsurf Cascade · Qoder IDE (国际版 / 国内版) · DeepSeek Harness Desktop
- **通用兜底**：Universal Import（支持将任意工具导出的 MD / JSON / JSONL / HTML 放入 `~/.agent-history/imports/` 统一检索）

> 查看各工具的 `agent_id` 与解析细节：[支持的 Agent 完整列表](./docs/supported-agents.md)。

---

## 架构与实测性能

<p align="center">
  <img src="./assets/architecture.svg" alt="AgentHistoryMCP Architecture" width="100%" />
</p>

1. **首次查询按需打标**：不常驻偷扫硬盘，仅记录轻量项目标签卡片（`project_id` → 原始文件路径）与纯对话 FTS5 索引。
2. **增量秒级更新**：后续仅花 ~20ms 对账新增/变更文件，老文件不重扫。
3. **现场直读纯对话**：直接从原始文件读取 `user`/`assistant` 对话，彻底跳过冗长 `tool_result`，本地零正文副本。

<p align="center">
  <img src="./assets/benchmark.svg" alt="AgentHistoryMCP Real-World Benchmark" width="100%" />
</p>

> 基于真实 Windows 本机多工具历史库实测：**1,540 个会话文件**（含 **1.7 GB Codex JSONL/ZST** 与 **965 MB Cursor `state.vscdb`**）。

---

## MCP 工具与诊断 CLI

| 工具名 | 核心用途 |
| :--- | :--- |
| **`get_handoff_context`** | 一键组装目标项目的跨工具交接包（自动 `exclude_agent`，现场直读最新纯对话） |
| **`search_history`** | 跨工具中英文 + 代码标识符混合全文检索（`Intl.Segmenter` + 驼峰/下划线切分 + BM25） |
| **`list_sessions`** | 按项目 / Agent / 时间列出历史会话卡片 |
| **`read_session`** | 按卡片定位原始文件，**现场直读**分页或指定分支的纯对话 |
| **`list_projects`** | 列出本机所有已聚合项目及活跃工具分布 |
| **`get_agents_status`** | 五维探测所有适配器健康状态，并支持手动触发增量同步 |

```bash
npx -y agent-history-mcp@latest doctor         # 一键体检 17+ 本地工具适配器与索引状态
npx -y agent-history-mcp@latest print-config   # 打印各客户端即拷即用配置（更多子命令见 docs/configuration.md）
```

---

## 隐私与安全

默认零配置开箱即用；如需自定义数据目录或排除规则，可编辑 `~/.agent-history/config.json`（完整字段示例见 [配置指南](./docs/configuration.md#高级配置文件)）。

- **原始文件只读**：绝不修改任何工具的原始会话文件；`~/.agent-history/index.db` 随时可删并自动重建。
- **自动密钥脱敏**：返回前自动遮蔽常见 API Key、GitHub Token、Bearer Token、数据库连接串密码及私钥块。
- **凭据黑名单**：严格跳过 `.env`、`auth.json`、`oauth_creds.json` 及数据库认证表。
- **Prompt Injection 隔离**：历史正文统一包裹在 `<historical_session_data ...>` 标签内，并自动跳过本 MCP 自身调用防套娃。

---

## 下载趋势

<p align="center">
  <a href="https://www.npmjs.com/package/agent-history-mcp">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/luo0629/agent-history-mcp/charts/downloads-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/luo0629/agent-history-mcp/charts/downloads-light.svg" />
      <img src="https://raw.githubusercontent.com/luo0629/agent-history-mcp/charts/downloads-light.svg" alt="agent-history-mcp Cumulative npm Downloads" width="100%" />
    </picture>
  </a>
</p>

## 社区与致谢

本项目感谢 **[LINUX DO](https://linux.do/)** 社区的开源分享氛围与佬友们的反馈支持！

## License

本项目基于 [MIT License](./LICENSE) 开源。

---

<p align="center">
  如果这个项目帮你在多个 AI Coding Agent 之间省下了不少来回复制上下文的时间，制作不易，欢迎顺手点个 ⭐ <strong>Star</strong> 支持一下～你的支持是持续适配更多工具与版本迭代的最大动力！
</p>
