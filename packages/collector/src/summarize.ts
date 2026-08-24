/**
 * 规则版概要：取首 1-2 句（截断 160 字），用于「概要 + 链接」展示。
 * LLM 版概要后续在蒸馏时用 ctx.llm 生成，替换此实现。
 */
export function summarize(content: string): string {
  const sentences = content
    .split(/[。！？!?\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  let s = sentences.slice(0, 2).join('。')
  if (sentences.length > 2 || s.length > 160) {
    s = s.slice(0, 160).replace(/[，、\s]+$/, '') + '…'
  }
  return s || content.slice(0, 160)
}
