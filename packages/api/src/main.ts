import { startServer } from './server'

const port = Number(process.env.DSH_AI_OS_PORT ?? 8787)
startServer({ port })
