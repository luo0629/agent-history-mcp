# 配置与本地构建指南 / Configuration & Local Build Guide

默认情况下 `agent-history-mcp` **零配置开箱即用**。本文档汇总了各客户端手动配置写法、高级配置文件参考与本地源码构建说明。

> 提示：你也可以直接运行 `npx -y agent-history-mcp@latest print-config` 自动打印即拷即用的客户端配置。

---

## 其他客户端手动配置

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
npx -y agent-history-mcp@latest doctor                                        # 一键体检所有 15+ 工具与索引统计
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
