/** mutations.json の間違いを1つずつ写しに入れ、単体テストが落ちるかを見る。元のファイルは変えない。引数を付けると、名前かファイル名に含むものだけを試す */
import { spawn } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const skill = resolve(dirname(fileURLToPath(import.meta.url)), '..'), root = resolve(skill, '../../..')
// プロジェクトの中に置くと、node_modules を写さずに使える。test-results はGitの対象外
const out = join(root, 'test-results/break-check')
const words = process.argv.slice(2), chosen = JSON.parse(readFileSync(join(skill, 'mutations.json'), 'utf8')).filter((m) => !words.length || words.some((w) => m.name.includes(w) || m.file.includes(w)))
if (!chosen.length) { console.error(`「${words.join(' ')}」に当たる間違いがありません`); process.exit(1) }
const list = [{ name: '（壊さない場合）' }, ...chosen]

const test = (cwd) => new Promise((ok) => {
  const p = spawn(process.execPath, [join(root, 'node_modules/vitest/vitest.mjs'), 'run', '--root', cwd, '--maxWorkers', '2'], { cwd, env: { ...process.env, NO_COLOR: '1' } })
  let text = ''
  p.stdout.on('data', (d) => { text += d }); p.stderr.on('data', (d) => { text += d })
  p.on('close', (code) => ok({ code, text }))
})
async function run(m, k) {
  const dir = join(out, String(k))
  for (const p of ['src', 'tests', 'public/data/blazar.json', 'package.json', 'tsconfig.json', 'vite.config.ts']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); cpSync(join(root, p), join(dir, p), { recursive: true }) }
  if (m.file) {
    const f = join(dir, m.file), s = readFileSync(f, 'utf8').replaceAll('\r\n', '\n'), n = s.split(m.from).length - 1
    if (n !== 1) return { ...m, state: 'stale', why: `文字列が${n}か所（1か所のはず）` }
    writeFileSync(f, s.replace(m.from, () => m.to))
  }
  const { code, text } = await test(dir), ran = /Tests\s+.*\d+ (passed|failed)/.test(text)
  const first = text.split('\n').find((l) => /^\s*(×|FAIL)/.test(l))?.trim().slice(0, 100)
  return { ...m, state: !ran ? 'broken' : code ? 'caught' : 'missed', why: first ?? '' }
}

rmSync(out, { recursive: true, force: true })
const results = []; let next = 0
await Promise.all(Array.from({ length: 5 }, async () => { while (next < list.length) { const k = next++; results[k] = await run(list[k], k) } }))
rmSync(out, { recursive: true, force: true })

const [base, ...rest] = results
if (base.state !== 'missed') { console.error('壊す前からテストが通っていません。先に npm run check を直してください。', base.why); process.exit(1) }
const label = { caught: '気づいた', missed: '見逃し　', stale: '要更新　', broken: '実行失敗' }
for (const r of rest) console.log(`${label[r.state]} ${r.name}${r.why ? `  ← ${r.why}` : ''}`)
const caught = rest.filter((r) => r.state === 'caught').length
console.log(`\n${rest.length}件中 ${caught}件に気づいた`)
process.exit(caught === rest.length ? 0 : 1)
