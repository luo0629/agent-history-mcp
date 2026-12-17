<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/title-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./assets/title-light.svg" />
  <img src="./assets/title-light.svg" alt="agent-history-mcp" width="560" />
</picture>

**Unified Local MCP Server for Cross-AI Coding Agent Session Search & Seamless Context Handoff**

<p align="center">
  <a href="https://www.npmjs.com/package/agent-history-mcp"><img src="https://img.shields.io/npm/v/agent-history-mcp?color=cb3837&logo=npm&logoColor=white" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/agent-history-mcp"><img src="https://img.shields.io/npm/dt/agent-history-mcp?color=2563eb&logo=npm&logoColor=white" alt="npm downloads" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%3E%3D22.5-339933?logo=node.js&logoColor=white" alt="Node.js" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /></a>
  <a href="https://modelcontextprotocol.io/"><img src="https://img.shields.io/badge/Protocol-MCP%20STDIO-8A2BE2" alt="MCP" /></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/Native%20Compile-Zero%20node--gyp-brightgreen" alt="Zero Native Deps" /></a>
</p>

[简体中文](./README.md) · **English**

<br />

<img src="./assets/demo.gif" alt="agent-history-mcp Cross-Agent Handoff Demo" width="100%" />

</div>

---

## Why agent-history-mcp?

When switching between **Codex CLI**, **Claude Code**, **Cursor**, **Gemini CLI**, **Antigravity**, or **Pi** on the same repository, conversation history stays siloed in incompatible local formats.

**agent-history-mcp** provides one **local-first, read-only, zero-copy** STDIO MCP server: every client connects to the same 6 read-only tools. Just ask your new agent *"Pick up where I left off on this project in Codex"* to locate the project's sessions in milliseconds, read pure dialog live from the original files, and continue seamlessly.

> **Prefer a zero-overhead Agent Skill instead of an always-on MCP server?** Check out **[agent-history-skills](https://github.com/luo0629/agent-history-skills)** (single-file zero-dependency engine, install via `npx skills add luo0629/agent-history-skills`).

---

## Quick Start

> **Requires**: Node.js `>= 22.5.0` (built-in `node:sqlite` & native `Intl.Segmenter` — zero external DB or `node-gyp`)

### CLI One-Line Install

```bash
# Claude Code (user-wide)
claude mcp add agent-history -s user -- npx -y agent-history-mcp@latest

# Codex CLI (writes to ~/.codex/config.toml)
codex mcp add agent-history -- npx -y agent-history-mcp@latest

# Gemini CLI (user-wide)
gemini mcp add -s user agent-history -- npx -y agent-history-mcp@latest

# Qoder CLI (Global / CN)
qoder mcp add agent-history -- npx -y agent-history-mcp@latest
qodercn mcp add agent-history -- npx -y agent-history-mcp@latest
```

### Universal `mcpServers` JSON (Qoder IDE / Qoder CN IDE / Cursor / Antigravity / Windsurf / Cline / Roo Code / Kiro / Augment)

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

> Need manual configs for **DeepSeek Harness / OpenCode / VS Code / Codex**, full CLI subcommands, or **build-from-source** instructions? See [Configuration & Build Guide](./docs/configuration.md), or run `npx -y agent-history-mcp@latest print-config`.

---

## Supported AI Coding Agents

- **CLI Agents**: Codex CLI · Claude Code · Gemini CLI · Pi · OpenCode · Aider · GitHub Copilot CLI · Qoder CLI (Global / CN) · DeepSeek Harness
- **IDE & Desktop**: Cursor · Antigravity · VS Code Copilot Chat · Cline · Roo Code · Kiro IDE · Augment / Auggie · Windsurf Cascade · Qoder IDE (Global / CN) · DeepSeek Harness Desktop
- **Universal Fallback**: Universal Import (drop MD / JSON / JSONL / HTML exports into `~/.agent-history/imports/`)

> See exact `agent_id`s and parser details in [Supported Agents](./docs/supported-agents.md).

---

## Architecture & Benchmark

<p align="center">
  <img src="./assets/architecture.svg" alt="AgentHistoryMCP Architecture" width="100%" />
</p>

<p align="center">
  <img src="./assets/benchmark.svg" alt="AgentHistoryMCP Real-World Benchmark" width="100%" />
</p>

> Measured on a real Windows developer machine: **1,540 session files** across 6 active tools (including **1.7 GB Codex JSONL/ZST** and a **965 MB Cursor `state.vscdb`**).

---

## MCP Tools & Diagnostic CLI

| Tool | Purpose |
| :--- | :--- |
| **`get_handoff_context`** | Assemble a budgeted cross-agent handoff pack (auto `exclude_agent`, live pure dialog read) |
| **`search_history`** | Full-text Chinese + English + code identifier search (`Intl.Segmenter` + camel/snake split + BM25) |
| **`list_sessions`** | List sessions filtered by project path and/or agents, sorted by activity |
| **`read_session`** | Read paginated pure dialog **live** from the original file (supports `branch_id`) |
| **`list_projects`** | List all discovered local projects with canonical root paths and active agents |
| **`get_agents_status`** | Inspect 5-dimension adapter health and trigger incremental sync on demand |

```bash
npx -y agent-history-mcp@latest doctor         # Inspect all 17+ local adapters & index stats
npx -y agent-history-mcp@latest print-config   # Print ready-to-paste client configs (more CLI cmds in docs/configuration.md)
```

---

## Privacy & Security

Zero-config out of the box; customize data directories or exclusions via `~/.agent-history/config.json` (see [Configuration Guide](./docs/configuration.md#高级配置文件)).

- **Read-only sources**: Never modifies original agent files; `~/.agent-history/index.db` is lightweight and rebuildable anytime.
- **Secret redaction**: Automatically masks API keys, GitHub/Bearer tokens, database passwords, and private key blocks.
- **Credential blacklist**: Strictly skips `.env`, `auth.json`, `oauth_creds.json`, and auth database tables.
- **Prompt injection isolation**: Wraps untrusted historical text in `<historical_session_data ...>` tags and skips self-MCP calls.

---

## Download Trend

<p align="center">
  <a href="https://www.npmjs.com/package/agent-history-mcp">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/luo0629/agent-history-mcp/charts/downloads-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/luo0629/agent-history-mcp/charts/downloads-light.svg" />
      <img src="https://raw.githubusercontent.com/luo0629/agent-history-mcp/charts/downloads-light.svg" alt="agent-history-mcp Cumulative npm Downloads" width="100%" />
    </picture>
  </a>
</p>

## Community & Acknowledgments

Special thanks to the **[LINUX DO](https://linux.do/)** community for its open-source spirit, feedback, and support.

## License

Licensed under the [MIT License](./LICENSE).

---

<p align="center">
  Building and maintaining adapters for 17+ fast-moving AI coding tools takes real effort — if this project saves you time, please consider giving it a ⭐ <strong>Star</strong>! It means a lot and keeps updates coming.
</p>
