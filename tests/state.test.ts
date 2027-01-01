import { describe, expect, it } from 'vitest'
import { EXAMPLES } from '../src/detector/examples.ts'
import { explainContext } from '../src/explain/context.ts'
import { EXPLANATIONS, type ExplainId } from '../src/explain/entries.ts'
import { formatHash, parseHash } from '../src/state/url.ts'

const base = { screen: 'ice' as const, energyGeV: 25, cosZenith: -1, anti: false, origin: 'air' as const, exampleId: null }
const live = (id: ExplainId, c: ReturnType<typeof explainContext>) => EXPLANATIONS[id].live!(c).join(' ')
describe('説明の「いまの条件」は、画面に出ているものに合わせる', () => {
  it.each(EXAMPLES.map((x) => [x.id, x.route] as const))('%s', (id, route) => {
    // つまみは25 GeVのまま。例の条件が使われることを見る
    const c = explainContext({ ...base, scene: { route } })
    for (const k of Object.keys(EXPLANATIONS) as ExplainId[]) for (const line of EXPLANATIONS[k].live?.(c) ?? []) expect(line).not.toMatch(/NaN|Infinity|undefined/)
    expect(live('interaction', c)).toMatch({ pole: /^25 GeV/, japan: /^100 GeV/, sydney: /^50 GeV/, blazar: /^290 TeV/, glashow: /^6.3 PeV.*特別な反応は含みません/, muon: /^$/ }[id])
    if (id === 'muon' || id === 'glashow') expect(live('earth', c)).toContain('地球の中は通っていません'); else expect(live('earth', c)).toContain('km')
    if (id === 'pole') expect(live('probability', c)).toContain('タウ型 99.7%')
    if (id === 'muon' || id === 'glashow' || id === 'blazar') expect(live('probability', c)).toBe('')
  })
  it('ミュー粒子の距離は、ニュートリノではなくミュー粒子のエネルギーで計算する', () =>
    expect(live('muon', explainContext({ ...base, scene: { route: EXAMPLES[1].route, muonGeV: 64.7 } }))).toMatch(/^64.7 GeVのミュー粒子/))
})
describe('URL', () => {
  it('書いて読むと元に戻る', () => {
    for (const s of [{ ...base }, { ...base, screen: 'journey' as const, energyGeV: 1e5, origin: 'space' as const }, { ...base, anti: true, cosZenith: 0.4 }]) expect(parseHash(formatHash(s))).toEqual(s)
    expect(parseHash('#ice/blazar')).toEqual({ screen: 'ice', exampleId: 'blazar' })
  })
  it('おかしな値は使わない', () => {
    expect(parseHash('#nowhere')).toEqual({}); expect(parseHash('#ice/constructor').exampleId).toBeNull()
    const s = parseHash('#journey?e=-5&cz=9'); expect(s.energyGeV).toBeUndefined(); expect(s.cosZenith).toBeUndefined(); expect(parseHash('#journey?x=1').energyGeV).toBeUndefined()
  })
})
