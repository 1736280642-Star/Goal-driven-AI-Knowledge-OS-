import { createInterface } from 'node:readline'
import type { ToolDef } from './tools'

/**
 * 极简 MCP stdio server（JSON-RPC 2.0，无 SDK 依赖）。
 * 实现 MCP 客户端所需的 initialize / tools/list / tools/call / ping，
 * 与 Claude Code / Cursor / 任意 MCP 客户端兼容。
 */
export function startMcpServer(tools: ToolDef[]): void {
  const send = (msg: unknown) => process.stdout.write(JSON.stringify(msg) + '\n')
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })

  rl.on('line', async (line) => {
    let req: any
    try {
      req = JSON.parse(line)
    } catch {
      return
    }
    const { id, method, params } = req

    if (method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'ai-knowledge-os', version: '0.1.0' },
        },
      })
    } else if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
      // 无需响应
    } else if (method === 'tools/list') {
      send({
        jsonrpc: '2.0',
        id,
        result: { tools: tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) },
      })
    } else if (method === 'tools/call') {
      const tool = tools.find((t) => t.name === params?.name)
      if (!tool) {
        send({ jsonrpc: '2.0', id, error: { code: -32601, message: `unknown tool: ${params?.name}` } })
        return
      }
      try {
        const result = await tool.handler(params?.arguments ?? {})
        const text = typeof result === 'string' ? result : JSON.stringify(result, null, 2)
        send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } })
      } catch (e) {
        send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'Error: ' + (e as Error).message }], isError: true } })
      }
    } else if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} })
    }
    // 其余方法静默忽略
  })

  process.stderr.write('[mcp] ai-knowledge-os MCP server ready (stdio)\n')
}
