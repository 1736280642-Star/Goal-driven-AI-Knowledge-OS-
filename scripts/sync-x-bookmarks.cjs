'use strict'
/**
 * X 收藏夹（bookmarks）同步脚本
 *
 * 用法（本地运行）：
 *   1. 安装依赖：npm i -D playwright && npx playwright install chromium
 *   2. 首次运行会打开浏览器让你登录 X（会话缓存在 X_PROFILE_DIR，之后无需重登）
 *      node scripts/sync-x-bookmarks.cjs
 *
 * 逻辑：
 *   打开已登录的 x.com/i/bookmarks → 滚动加载 → 提取帖子/长文（正文 + 外链 + 作者 + 时间）
 *   → 按 tweet 链接去重（findByUrl，未收录才入库）→ 走 CollectorPipeline（相关度 + 存 L0）
 *   → 遇到已收录的帖子即视为「已同步边界」提前停止（书签按时间倒序）。
 *
 * 环境变量：
 *   DSH_AI_OS_DB    数据库路径（默认 ~/.dsh-ai-os/memory.db）
 *   X_PROFILE_DIR   浏览器用户数据目录（默认 ~/.dsh-ai-os/x-profile，保存登录态）
 *   X_MAX_SCROLLS   最大滚动次数（默认 30）
 *   X_HEADLESS=1    无头模式
 */
const path = require('node:path')
const os = require('node:os')
const fs = require('node:fs')

const { Database, L0Repo, CollectionPlanRepo, ContentStore, contentDirFor, nowIso } = require('@ai-knowledge-os/core')
const { CollectorPipeline } = require('@ai-knowledge-os/collector')

let chromium
try {
  chromium = require('playwright').chromium
} catch {
  console.error('[x-sync] 缺少 playwright，请先运行：npm i -D playwright && npx playwright install chromium')
  process.exit(1)
}

const DB_PATH = process.env.DSH_AI_OS_DB || path.join(os.homedir(), '.dsh-ai-os', 'memory.db')
const PROFILE_DIR = process.env.X_PROFILE_DIR || path.join(os.homedir(), '.dsh-ai-os', 'x-profile')
const MAX_SCROLLS = Number(process.env.X_MAX_SCROLLS || 30)
const HEADLESS = process.env.X_HEADLESS === '1'

function extractUrls(text) {
  return (text.match(/https?:\/\/[^\s]+/g) || []).map((u) => u.replace(/[),.;:'"\]}]+$/, ''))
}

async function expandShowMore(page) {
  // 尽量展开「显示更多」以获得长文全文（选择器失效时静默跳过）
  try {
    const links = page.locator('[data-testid="tweet-text-show-more-link"], [role="button"][aria-label*="Show more"]')
    const count = await links.count()
    for (let i = 0; i < count; i++) {
      await links.nth(i).click({ timeout: 2000 }).catch(() => {})
      await page.waitForTimeout(300)
    }
  } catch {
    /* ignore */
  }
}

async function extractBookmarks(page) {
  const articles = await page.locator('article[data-testid="tweet"]').all()
  const items = []
  for (const art of articles) {
    try {
      const href = await art.locator('a[href*="/status/"]').first().getAttribute('href').catch(() => null)
      if (!href) continue
      const text = (await art.locator('[data-testid="tweetText"]').first().textContent().catch(() => '')) || ''
      const author = (await art.locator('[data-testid="User-Name"]').first().textContent().catch(() => '')) || ''
      const published_at = await art.locator('time').first().getAttribute('datetime').catch(() => null)
      const links = extractUrls(text)
      items.push({ url: 'https://x.com' + href, text: text.trim(), author, published_at, links })
    } catch {
      /* 单条失败跳过 */
    }
  }
  return items
}

async function waitForLogin(page) {
  const url = page.url()
  if (url.includes('/login') || url.includes('/i/flow/login')) {
    console.log('[x-sync] 检测到未登录：请在打开的浏览器里登录 X，登录后回到收藏夹页面。')
    if (process.stdin.isTTY) {
      console.log('         登录完成后回到终端按回车继续…')
      await new Promise((r) => process.stdin.once('data', r))
    } else {
      console.log('         （非交互环境：等待 90s 让你登录）')
      await new Promise((r) => setTimeout(r, 90000))
    }
    await page.goto('https://x.com/i/bookmarks', { waitUntil: 'domcontentloaded', timeout: 60000 })
  }
}

async function main() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true })
  fs.mkdirSync(PROFILE_DIR, { recursive: true })

  const context = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: HEADLESS,
    viewport: { width: 1280, height: 900 },
  })
  const page = context.pages()[0] || (await context.newPage())

  console.log('[x-sync] 打开 x.com/i/bookmarks …')
  await page.goto('https://x.com/i/bookmarks', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(3000)
  await waitForLogin(page)

  const db = new Database(DB_PATH)
  db.createTables()
  const contentStore = new ContentStore(contentDirFor(DB_PATH))
  const l0 = new L0Repo(db)
  const pipeline = new CollectorPipeline(db, contentStore)
  const plan = new CollectionPlanRepo(db).getByUser('default') || {
    id: 'default', user_id: 'default', sources: ['x'], topics: [], schedule: '0 * * * *', priorities: [], created_at: nowIso(), updated_at: nowIso(),
  }

  const seen = new Set()
  let newCount = 0
  let dupCount = 0
  let stoppedEarly = false

  for (let i = 0; i < MAX_SCROLLS; i++) {
    await expandShowMore(page)
    const items = await extractBookmarks(page)
    if (items.length === 0 && i === 0) {
      console.log('[x-sync] 未读到任何书签（可能未登录或选择器失效）。请确认已登录并停留在收藏夹页。')
      break
    }

    let hitExisting = false
    for (const it of items) {
      if (seen.has(it.url)) continue
      seen.add(it.url)

      if (l0.findByUrl(it.url)) {
        dupCount += 1
        hitExisting = true // 已到「已同步」边界
        continue
      }

      const raw = [it.text, it.links.length ? '链接: ' + it.links.join(' ') : ''].filter(Boolean).join('\n')
      if (!raw.trim()) continue
      pipeline.collectLink(
        { url: it.url, title: it.author || it.links[0] || it.url, raw_content: raw, source: 'x', published_at: it.published_at || undefined },
        plan,
      )
      newCount += 1
    }

    if (hitExisting) {
      stoppedEarly = true
      break
    }

    await page.mouse.wheel(0, 3200)
    await page.waitForTimeout(1500 + Math.random() * 1200)
  }

  console.log(`[x-sync] 完成：新增 ${newCount} 条，已收录 ${dupCount} 条${stoppedEarly ? '（遇到已同步边界，提前停止）' : ''}`)
  db.close()
  await context.close()
}

main().catch((e) => {
  console.error('[x-sync] 失败:', e && e.message ? e.message : e)
  process.exit(1)
})
