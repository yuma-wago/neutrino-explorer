/**
 * 再配布の条件が分かっていないIceCubeのデータを見分ける。
 * Gitの記録前とマージの前（.githooks）と、Claudeの公開操作の前（.claude/hooks）の両方から使う。
 */
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

/** dist-local と data-raw の中、data/local の中、画面テストの記録（実際の配置が写る）、そこから写したと分かる名前 */
export const isRestricted = (path) => /(^|\/)(data-raw[^/]*|dist-local[^/]*|data\/local|test-results\/(?:shots|e2e))(\/|$)|(^|\/)(ic86\.json|glashow\.json|event\.txt)$/i.test(path.replaceAll('\\', '/'))

/** 銀河の例は、模式配置で計算したものだけ公開してよい */
export const isBlazar = (path) => /(^|[\\/])blazar\.json$/i.test(path)
export const isSchematic = (json) => JSON.parse(json).geometry === 'schematic'

function checkIndex() {
  const git = (...a) => execFileSync('git', ['-c', 'core.quotePath=false', ...a], { encoding: 'utf8' })
  const files = git('ls-files', '--cached').split('\n').filter(Boolean), bad = files.filter(isRestricted)
  for (const f of files.filter((f) => isBlazar(f) && !isRestricted(f))) if (!isSchematic(git('show', `:${f}`))) bad.push(`${f}（模式配置で計算したものではありません）`)
  if (!bad.length) return
  console.error(`コミットを止めました。公開の許可がないデータが含まれています:\n${bad.map((f) => `  ${f}`).join('\n')}\n「git restore --staged <ファイル>」で外してください。`)
  process.exit(1)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) checkIndex()
