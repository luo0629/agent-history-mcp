# 配置与本地构建指南 / Configuration & Local Build Guide

默认情况下 `agent-history-mcp` **零配置开箱即用**。本文档汇总了各客户端手动配置写法、高级配置文件参考与本地源码构建说明。

> 提示：你也可以直接运行 `npx -y agent-history-mcp@latest print-config` 自动打印即拷即用的客户端配置。

---

## 其他客户端手动配置

### Qoder 国际版 / 国内版（IDE 与 CLI）

IDE 的 MCP 设置可合并 [README 通用 JSON](../README.md#快速开始)。CLI 选择当前版本运行一条命令：

```bash
qoder mcp add agent-history -- npx -y agent-history-mcp@latest
qodercn mcp add agent-history -- npx -y agent-history-mcp@latest
```

历史来源统一为 `qoder`。自动发现同时检查 `~/.qoder/projects` 与 `~/.qoder-cn/projects`，分别可用 `QODER_CONFIG_DIR` 和 `QODERCN_CONFIG_DIR` 覆盖配置根目录（不含 `projects`）。显式设置 `agents.qoder.dataDir` 会改为只扫描指定的 `projects` 目录。

### DeepSeek Harness（DSH）

在 MCP 设置中添加本地 stdio 服务：命令 `npx`，参数 `-y`、`agent-history-mcp@latest`。使用 DSH profile 时，对应的 MCP 客户端插件条目如下（不是完整的 patch 文件）：

```yaml
- id: mcp-agent-history
  name: '@deepseek-ai/dsh-mcp-client'
  config:
    serverName: agent-history
    transport: stdio
    command: npx
    args: ['-y', 'agent-history-mcp@latest']
```

历史来源 `deepseek_harness` 默认扫描 `~/.dsh/sessions`，设置 `DSH_HOME` 后扫描其 `sessions` 子目录。`agents.deepseek_harness.dataDir` 可直接指定会话根目录，优先级最高。仅支持本地 v3/v4 JSONL；`.zstd` 输入上限 10 MiB，解压输出上限 64 MiB。超过 25 MiB 的未压缩 JSONL 按通用策略取文件头尾，可能缺失中间消息。

以上 `@latest` 指已发布的 npm 版本。验证本地构建时，改用 `node` 和唯一参数 `<仓库绝对路径>/dist/cli.js`。只想从其他客户端检索历史时，无需在来源工具中安装 MCP。在仓库根目录执行以下命令检查本地构建：

```bash
npm run build
node dist/cli.js doctor --agent qoder
node dist/cli.js doctor --agent deepseek_harness
```

### OpenCode (`~/.config/opencode/opencode.json`)

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "agent-history": {
      "type": "local",
      "command": ["npx", "-y", "agent-history-mcp@latest"],
      "enabled": true
    }
  }
}
```

### VS Code / GitHub Copilot Chat (`.vscode/mcp.json`)

```json
{
  "servers": {
    "agent-history": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "agent-history-mcp@latest"]
    }
  }
}
```

### Codex CLI (`~/.codex/config.toml`)

```toml
[mcp_servers.agent-history]
command = "npx"
args = ["-y", "agent-history-mcp@latest"]
```

---

## 高级配置文件

配置文件路径为 `~/.agent-history/config.json`。空字符串的 `dataDir` 表示启用自动发现（绝不会被当作当前工作目录）。

```json
{
  "general": {
    "databasePath": "~/.agent-history/index.db",
    "autoDiscover": true,
    "readOnlySources": true,
    "syncDebounceSeconds": 3,
    "maxContextChars": 20000
  },
  "agents": {
    "codex": { "enabled": true, "dataDir": "" },
    "claude": { "enabled": true, "dataDir": "" },
    "cursor": { "enabled": true, "dataDir": "" },
    "qoder": { "enabled": true, "dataDir": "" },
    "deepseek_harness": { "enabled": true, "dataDir": "" },
    "universal_import": { "enabled": true, "dataDir": "~/.agent-history/imports" }
  },
  "privacy": {
    "redactSecrets": true,
    "excludeProjects": [],
    "excludePatterns": ["*.env", "*secret*", "*credential*"]
  }
}
```

---

## 完整内置诊断 CLI

无参数运行默认启动 **STDIO MCP Server**；传入子命令即可作为本地诊断工具使用：

```bash
npx -y agent-history-mcp@latest doctor                                        # 一键体检所有 17+ 工具与索引统计
npx -y agent-history-mcp@latest sync --full                                   # 对超大历史库执行一次全量离线索引
npx -y agent-history-mcp@latest projects                                      # 查看已聚合的本地项目列表
npx -y agent-history-mcp@latest search "VideoPipeline 工作流"                 # 本地验证中英文 + 代码混合检索
npx -y agent-history-mcp@latest handoff "D:/Project/Verso" --exclude claude   # 预览跨工具交接上下文包
npx -y agent-history-mcp@latest print-config                                  # 打印各客户端即拷即用配置
```

---

## 从源码本地构建与测试（开发者模式）

```bash
git clone https://github.com/luo0629/agent-history-mcp.git
cd agent-history-mcp
npm install && npm run build && npm link

# 开发检查命令
npm run typecheck   # TypeScript 严格类型检查
npm run build       # 编译输出 dist/
npm test            # 运行全部单元与真实 STDIO MCP 集成测试
```
