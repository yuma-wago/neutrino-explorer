/** Claudeが公開の操作をする前に、許可のないデータのファイルが含まれていれば止める */
import { existsSync, readFileSync } from 'node:fs'
import { isBlazar, isRestricted, isSchematic } from '../../scripts/restricted.mjs'

// 送るファイルではない欄。知らない欄は調べる側に入れる
const skip = new Set(['remove', 'title', 'artifact_title', 'description', 'label'])
const strings = (v) => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.entries(v).filter(([k]) => !skip.has(k)).flatMap(([, x]) => strings(x)) : []
const isBad = (s) => s.length < 1000 && (isRestricted(s) || (isBlazar(s) && existsSync(s) && !isSchematic(readFileSync(s, 'utf8'))))
try {
  const input = JSON.parse(readFileSync(0, 'utf8')).tool_input
  const bad = strings(input).filter(isBad)
  if (!bad.length) process.exit(0)
  console.error(`公開を止めました。再配布の条件が分かっていないデータです: ${bad.join(', ')}。公開用は npm run build の dist を使ってください。`)
} catch (e) { console.error(`公開前の確認ができなかったので止めました: ${e.message}`) }
process.exit(2)
