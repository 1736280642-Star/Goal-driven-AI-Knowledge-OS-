import { NodeRepo, EdgeRepo, L0Repo, L1Repo } from '@ai-knowledge-os/core'
import type { Kernel } from '@ai-knowledge-os/kernel'

export interface ToolDef {
  name: string
  description: string
  inputSchema: { type: 'object'; properties: Record<string, unknown>; required?: string[] }
  handler: (args: Record<string, any>) => unknown | Promise<unknown>
}

/** 把内核服务包成 MCP 工具清单。 */
export function buildTools(kernel: Kernel): ToolDef[] {
  const nodes = new NodeRepo(kernel.db)
  const edges = new EdgeRepo(kernel.db)
  const l0 = new L0Repo(kernel.db)
  const l1 = new L1Repo(kernel.db)

  const isToday = (iso: string | null) => {
    if (!iso) return false
    const d = new Date(iso)
    const n = new Date()
    return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()
  }

  return [
    {
      name: 'get_active_content_project',
      description: '读取当前唯一 Active Content Project，包括 Research Pack、制作检查清单和唯一 Next Action。',
      inputSchema: { type: 'object', properties: {} },
      handler: () => kernel.contentProjects.getActive('default') ?? { active: false, message: '当前没有进行中的内容项目' },
    },
    {
      name: 'create_content_project',
      description: '把一个想法或收藏转成 Content Project；已有 Active Project 时自动进入后台队列，避免制造多选负担。',
      inputSchema: {
        type: 'object',
        properties: {
          signal: { type: 'string' }, title: { type: 'string' }, platform: { type: 'string' },
          audience: { type: 'string' }, format: { type: 'string' }, core_judgment: { type: 'string' },
        },
        required: ['signal'],
      },
      handler: (args) => kernel.contentProjects.createAsync({
        signal: String(args.signal),
        title: args.title ? String(args.title) : undefined,
        platform: args.platform ? String(args.platform) : undefined,
        audience: args.audience ? String(args.audience) : undefined,
        format: args.format ? String(args.format) : undefined,
        coreJudgment: args.core_judgment ? String(args.core_judgment) : undefined,
      }),
    },
    {
      name: 'record_content_activity',
      description: '记录创作流程中的自然行为并返回可解释状态。弱行为只留痕，强行为才保守更新偏好。',
      inputSchema: {
        type: 'object',
        properties: { project_id: { type: 'string' }, type: { type: 'string' }, payload: { type: 'object' } },
        required: ['project_id', 'type'],
      },
      handler: (args) => kernel.feedback.recordProjectActivity({
        projectId: String(args.project_id),
        type: args.type,
        payload: args.payload ?? {},
      }),
    },
    {
      name: 'update_content_project',
      description: '完成当前 Content Project 的下一步：补判断、确认平台/受众、补一条带来源的证据，或确认已处理来源冲突。',
      inputSchema: {
        type: 'object',
        properties: {
          project_id: { type: 'string' }, platform: { type: 'string' }, audience: { type: 'string' },
          core_judgment: { type: 'string' }, evidence_text: { type: 'string' }, source_id: { type: 'string' },
          resolve_conflicts: { type: 'boolean' },
        },
        required: ['project_id'],
      },
      handler: (args) => kernel.contentProjects.update(String(args.project_id), {
        platform: args.platform === undefined ? undefined : String(args.platform),
        audience: args.audience === undefined ? undefined : String(args.audience),
        coreJudgment: args.core_judgment === undefined ? undefined : String(args.core_judgment),
        addEvidence: args.evidence_text ? [{
          text: String(args.evidence_text),
          sourceIds: args.source_id ? [String(args.source_id)] : [],
          status: args.source_id ? 'supported' : 'needs_evidence',
        }] : undefined,
        resolveConflicts: args.resolve_conflicts === true,
      }),
    },
    {
      name: 'get_personalization_snapshot',
      description: '读取由自然行为重放得到的个性化状态及来源事件，便于解释和审计。',
      inputSchema: { type: 'object', properties: {} },
      handler: () => kernel.feedback.getPersonalizationSnapshot('default'),
    },
    {
      name: 'search_memory',
      description: '混合检索记忆（向量 + BM25），返回 Top-K 相关事实及来源。创作/回答前先查记忆，引用 source_ids 保证可回溯。',
      inputSchema: { type: 'object', properties: { query: { type: 'string' }, k: { type: 'number' } }, required: ['query'] },
      handler: async (args) => (await kernel.injector.retrieveAsync(String(args.query), Number(args.k ?? 5)))
        .map((r) => ({ content: r.fact.content, score: r.score, source_ids: r.fact.source_ids })),
    },
    {
      name: 'get_graph',
      description: '查询知识图谱。给 node_id 返回该节点及直接邻居；否则返回全部节点与关系（7 类实体 + 6 类关系）。',
      inputSchema: { type: 'object', properties: { node_id: { type: 'string' } } },
      handler: (args) => {
        const nodeId = args.node_id as string | undefined
        if (nodeId) {
          const n = nodes.get(nodeId)
          if (!n) return { error: `节点不存在: ${nodeId}` }
          const neighbors = []
          for (const e of edges.listByNode(nodeId)) {
            const otherId = e.from_id === nodeId ? e.to_id : e.from_id
            const other = nodes.get(otherId)
            if (other) neighbors.push({ node: { id: other.id, name: other.name, type: other.type }, edge: { type: e.type, confidence: e.confidence } })
          }
          return { node: { id: n.id, name: n.name, type: n.type, confidence: n.confidence }, neighbors }
        }
        return {
          nodes: nodes.list().map((n) => ({ id: n.id, name: n.name, type: n.type })),
          edges: edges.list().map((e) => ({ from: e.from_id, to: e.to_id, type: e.type })),
        }
      },
    },
    {
      name: 'get_digest',
      description: '生成主动服务包：今日摘要、目标热点、知识缺口、SOP 提醒。',
      inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
      handler: async (args) => {
        const d = args.query
          ? await kernel.proactive.composeDigestAsync(String(args.query))
          : (kernel.proactive.latest() ?? await kernel.proactive.composeDigestAsync('AI 最新进展'))
        return { summary: d.summary, hotTopics: d.hotTopics, gaps: d.gaps.map((g) => g.knowledge_area), sopReminders: d.sopReminders }
      },
    },
    {
      name: 'add_rss_source',
      description: '添加一个真实 RSS/Atom 采集源，之后可由调度器自动同步。',
      inputSchema: { type: 'object', properties: { url: { type: 'string' }, name: { type: 'string' } }, required: ['url'] },
      handler: (args) => kernel.sources.addRss(String(args.url), String(args.name ?? '')),
    },
    {
      name: 'sync_sources',
      description: '立即同步全部启用的 RSS 来源；有新内容时自动执行蒸馏、图谱和资产刷新。',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => {
        const synced = await kernel.sources.sync(kernel.getPlan())
        const refreshed = synced.stored > 0 ? await kernel.refresh() : null
        return { ...synced, refreshed }
      },
    },
    {
      name: 'collect_link',
      description: '手动收藏一条链接（转发到微信 / 复制链接后调用）。自动去重 + 目标相关度 + 存库。source 如 x/youtube/wechat/xiaohongshu/douyin/manual。',
      inputSchema: { type: 'object', properties: { url: { type: 'string' }, content: { type: 'string' }, title: { type: 'string' }, source: { type: 'string' } }, required: ['url', 'content'] },
      handler: (args) => kernel.collector.collectLink(
        { url: String(args.url), title: args.title as string | undefined, raw_content: String(args.content), source: String(args.source || 'manual') },
        kernel.getPlan(),
      ),
    },
    {
      name: 'collect_youtube',
      description: '采集公开 YouTube 视频：字幕优先，无字幕时用本地 faster-whisper 转录，再自动蒸馏入库。',
      inputSchema: { type: 'object', properties: { url: { type: 'string' }, title: { type: 'string' } }, required: ['url'] },
      handler: (args) => kernel.collectYoutube(String(args.url), args.title ? String(args.title) : undefined),
    },
    {
      name: 'create_outline',
      description: '基于记忆生成带引用的推文/文章大纲。',
      inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
      handler: (args) => kernel.creator.createOutlineAsync(String(args.query)),
    },
    {
      name: 'create_script',
      description: '基于记忆生成带引用的视频脚本骨架。',
      inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
      handler: (args) => kernel.creator.createScriptAsync(String(args.query)),
    },
    {
      name: 'create_plan',
      description: '基于记忆生成带引用的实践计划 / 步骤。',
      inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
      handler: (args) => kernel.creator.createPlanAsync(String(args.query)),
    },
    {
      name: 'get_preferences',
      description: '读取用户偏好（口吻 / 平台 / 深度 / 输出形式 / 推送节奏等）。',
      inputSchema: { type: 'object', properties: {} },
      handler: () => kernel.preference.all('default'),
    },
    {
      name: 'set_preference',
      description: '写入一条偏好。key 如 tone/platforms/depth/output_format/digest_time/push_frequency/focus_areas。',
      inputSchema: { type: 'object', properties: { key: { type: 'string' }, value: {} }, required: ['key', 'value'] },
      handler: (args) => {
        kernel.preference.set('default', String(args.key), args.value)
        return kernel.preference.all('default')
      },
    },
    {
      name: 'feedback',
      description: '记录赞/踩/编辑反馈，反哺记忆与检索。kind: like|dislike|edit；target_type: memory|push|asset。',
      inputSchema: { type: 'object', properties: { kind: { type: 'string' }, target_type: { type: 'string' }, target_id: { type: 'string' }, note: { type: 'string' } }, required: ['kind', 'target_type', 'target_id'] },
      handler: (args) => kernel.feedback.apply({ kind: args.kind, targetType: args.target_type, targetId: String(args.target_id), note: args.note }),
    },
    {
      name: 'onboard',
      description: '四问引导：生成个人画像 + 目标图谱 + 采集计划。',
      inputSchema: { type: 'object', properties: { identity: { type: 'string' }, doing: { type: 'string' }, want_to_try: { type: 'string' }, goal: { type: 'string' } } },
      handler: (args) => {
        const r = kernel.onboarding.run({ identity: args.identity, doing: args.doing, wantToTry: args.want_to_try, goal: args.goal })
        return { profile: r.profile, goal: r.goal, collectionPlan: r.collectionPlan }
      },
    },
    {
      name: 'refresh',
      description: '触发蒸馏 → 图谱 → 合成全链路刷新（新采集内容后调用）。',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => {
        const result = await kernel.refresh()
        return { ok: true, ...result, nodes: nodes.list().length, edges: edges.list().length, facts: l1.list().length }
      },
    },
    {
      name: 'list_collections',
      description: '列出采集详情（概要 + 链接）。today=true 只看当日。',
      inputSchema: { type: 'object', properties: { today: { type: 'boolean' } } },
      handler: (args) => {
        const today = args.today === true
        const items = l0.list().filter((i) => (today ? isToday(i.collected_at) : true))
        return {
          total: items.length,
          items: items.map((i) => ({ id: i.id, url: i.url, source: i.source, summary: i.summary, goal_relevance: i.goal_relevance, published_at: i.published_at, collected_at: i.collected_at, transcript_status: i.transcript_status })),
        }
      },
    },
  ]
}
