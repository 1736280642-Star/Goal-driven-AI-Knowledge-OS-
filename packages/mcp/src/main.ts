import { homedir } from 'node:os'
import { join } from 'node:path'
import { createKernel } from '@ai-knowledge-os/kernel'
import { buildTools } from './tools'
import { startMcpServer } from './server'

const dbPath = process.env.DSH_AI_OS_DB || join(homedir(), '.dsh-ai-os', 'memory.db')
const kernel = createKernel(dbPath)
startMcpServer(buildTools(kernel))
