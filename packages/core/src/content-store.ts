import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { contentHash } from './dedupe'

/** 由数据库路径推导内容目录（原文/转录外置存放处）。 */
export function contentDirFor(dbPath: string): string {
  if (dbPath === ':memory:') return join(process.cwd(), '.data', 'content')
  return join(dirname(dbPath), 'content')
}

/**
 * 内容存储：把原文/转录全文落到文件系统，DB 只存 content_path 索引。
 * 文件按内容 sha256 命名 → 相同内容天然去重、可回溯。
 */
export class ContentStore {
  constructor(readonly dir: string) {}

  /** 写入内容，返回文件路径（幂等：同内容复用同文件）。 */
  write(content: string): string {
    const path = join(this.dir, `${contentHash(content)}.txt`)
    if (!existsSync(path)) {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, content, 'utf8')
    }
    return path
  }

  read(path: string): string {
    return readFileSync(path, 'utf8')
  }

  has(path: string): boolean {
    return existsSync(path)
  }
}
