const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8')

const app = read('packages/ui/src/App.tsx')
const workspace = read('packages/ui/src/components/project/ProjectWorkspace.tsx')
const nextAction = read('packages/ui/src/components/project/NextActionComposer.tsx')
const sourceDrawer = read('packages/ui/src/components/project/SourceDrawer.tsx')
const developer = read('packages/ui/src/components/views/DeveloperView.tsx')
const useApi = read('packages/ui/src/hooks/useApi.ts')
const api = read('packages/ui/src/lib/api.ts')

function includesAll(source, values, contract) {
  for (const value of values) {
    assert.ok(source.includes(value), `${contract}: missing ${value}`)
  }
}

includesAll(app, [
  'className="hidden w-60 shrink-0 flex-col',
  'md:flex',
  'md:hidden',
  'aria-controls="mobile-navigation"',
], 'responsive application shell')

includesAll(`${useApi}\n${api}\n${workspace}`, [
  "? 'loading'",
  "? 'stale'",
  "? 'error'",
  ": 'success'",
  'toUserFacingError',
  "projectApi.status === 'stale' && !project",
  '<PageError',
  '<InlineError',
], 'explicit loading, stale and failure states')

includesAll(nextAction, [
  "kind === 'add_evidence'",
  "kind === 'review_conflict'",
  "kind === 'add_judgment'",
  "kind === 'set_brief'",
  "kind === 'edit_outline'",
  "kind === 'prepare_assets'",
  "kind === 'publish'",
  "kind === 'wait' || kind === 'review'",
  "props.publishStep === 'export'",
], 'direct Next Action controls')

includesAll(`${workspace}\n${sourceDrawer}`, [
  'claim.source_ids.map',
  '<SourceDrawer',
  'role="dialog"',
  'aria-modal="true"',
  '查看原文',
  '打开素材收件箱',
], 'clickable source lookup')

includesAll(workspace, [
  "useAsyncAction('保存核心判断')",
  'judgmentDraft.value',
  'judgmentDraft.setValue',
  '<SaveStatus',
], 'independent judgment draft and save state')

const createStart = workspace.indexOf('async function createProject()')
const createEnd = workspace.indexOf('async function addEvidence()', createStart)
assert.ok(createStart >= 0 && createEnd > createStart, 'first-create contract: createProject function not found')
const createProject = workspace.slice(createStart, createEnd)
assert.ok(createProject.includes('signal: signal.trim()'), 'first-create contract: signal is required')
assert.ok(!createProject.includes('platform:'), 'first-create contract: platform must be deferred')
assert.ok(!createProject.includes('audience:'), 'first-create contract: audience must be deferred')

includesAll(app, [
  "lazy(() => import('@/components/views/DeveloperView'))",
  'label="系统调试"',
], 'developer tools are secondary and lazy loaded')
assert.ok(!app.includes('GraphCanvas'), 'developer tools contract: graph leaked into the application shell')
includesAll(developer, ['GraphCanvas', 'PreferencesView', 'OnboardingView'], 'developer tools are grouped')

console.log('UI journey contracts passed: 6/6')
