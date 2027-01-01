/**
 * 数値や物に付ける説明。画面の ? から開く。
 * status は「その値がどこから来たか」を表す。live は現在の条件で計算の中身を見せる。
 */
import { crossSectionPb, earthTransmission, interactionProbability } from '../physics/crossSection.ts'
import { chordLengthKm, columnDepth } from '../physics/earth.ts'
import { muonRangeM } from '../physics/interaction.ts'
import { NUFIT_70_NO, PHASE_COEFF, probabilities } from '../physics/oscillation.ts'
import { formatEnergy, formatPercent } from '../components/format.ts'
import type { Context } from './context.ts'

export const STATUS = { measured: '測っている値', inferred: '測定からの推定', theory: '理論の計算', simulated: '模擬の計算', background: '背景の知識' } as const
export type Explanation = {
  title: string; status: keyof typeof STATUS
  what: string; why: string; how: string
  formula?: { text: string; terms: [string, string][] }
  /** いまの条件に当てはまらない計算は、空の配列を返して出さない */
  live?: (c: Context) => string[]
  limits?: string; related?: ExplainId[]; sources: [string, string][]
}
export type ExplainId = 'origin' | 'purpose' | 'messenger' | 'detector' | 'deepcore' | 'dom' | 'time' | 'direction' | 'charge' | 'ice' | 'cherenkov' | 'interaction' | 'shape' | 'muon' | 'earth' | 'absorption' | 'energy' | 'phasor' | 'probability' | 'flavour' | 'glashow' | 'sigma' | 'rates'

const INSTR: [string, string] = ['IceCube装置論文 (2017)', 'https://arxiv.org/abs/1612.05093']
const ICE: [string, string] = ['南極の氷の測定 (2013)', 'https://arxiv.org/abs/1301.5361']
const CSMS: [string, string] = ['断面積の計算 (2011)', 'https://arxiv.org/abs/1106.3723']
const NUFIT: [string, string] = ['NuFIT 7.0', 'http://www.nu-fit.org/?q=node/311']
const PDG: [string, string] = ['PDG ニュートリノ振動', 'https://pdg.lbl.gov/2025/reviews/rpp2025-rev-neutrino-mixing.pdf']
const oneIn = (p: number) => { const n = 1 / p; return n >= 1e8 ? `約${+(n / 1e8).toPrecision(2)}億個に1個` : n >= 1e4 ? `約${(+(n / 1e4).toPrecision(2)).toLocaleString()}万個に1個` : `約${Math.round(n).toLocaleString()}個に1個` }
/** 平均の距離 */
const muonPath = (gev: number) => { const m = muonRangeM(gev); return `${formatEnergy(gev)}のミュー粒子: 氷の中で約${m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`}` }
const MISSES_EARTH = '地球の中は通っていません（検出器の上から来ています）'
const kind = (c: Context) => (c.anti ? '反ニュートリノ' : 'ニュートリノ')

export const EXPLANATIONS: Record<ExplainId, Explanation> = {
  origin: {
    title: 'ニュートリノはどこから来る？', status: 'inferred',
    what: '世界中の空と、宇宙の天体からです。IceCubeに届くニュートリノの多くは、地球の大気で生まれたものです。',
    why: '来た方向が分かれば、地球のどこの空で生まれたか、または空のどの天体から来たかを調べられます。地球を通ってきたものは、宇宙線のミュー粒子ではないと分かるので、特に頼りになります。',
    how: '宇宙線が空気の原子核にぶつかると、パイ中間子などを経てニュートリノができます。これは世界のどこの空でも起きています。ニュートリノは電気を持たず曲がらないので、氷の中で分かった向きを逆に延ばすと、生まれた場所に行き着きます。',
    formula: { text: '地球の中の距離 = 2R · sin(θ)', terms: [['R', '地球の半径 6,371 km'], ['θ', '地平線から何度下から来たか']] },
    limits: '例の「東京の上空」などは、向きを決めて計算した模擬です。本物の観測では、向きに幅があります。長い線の光で1°以下、丸い光では数°から十数°ほどです。地図では、大気の厚さ、装置の大きさ、天体までの距離を縮尺どおりには描いていません。',
    related: ['messenger', 'shape', 'absorption'], sources: [INSTR, ['IceCube-170922A の方向 (2018)', 'https://arxiv.org/abs/1807.08816'], ['約6 PeVの事象の方向 (2021)', 'https://arxiv.org/abs/2110.15051']],
  },
  purpose: {
    title: 'IceCubeは何のための装置？', status: 'background',
    what: '宇宙の激しい天体から届く高エネルギーのニュートリノを見つけ、その出どころを探すための装置です。',
    why: '宇宙には、人工の加速器をはるかに超えるエネルギーの粒子（宇宙線）が飛んでいますが、どこで加速されているのかは長く謎でした。同じ場所で生まれるニュートリノは、その手がかりになります。',
    how: '2013年に宇宙から来た高エネルギーニュートリノの証拠を示し、翌年のデータ追加で確実なものにしました。いまは発生源の特定が中心です。振動、暗黒物質、超新星、宇宙線の観測も目的に含まれます。',
    related: ['messenger', 'rates', 'deepcore'], sources: [INSTR, ['3年分のデータによる観測 (2014)', 'https://arxiv.org/abs/1405.5303']],
  },
  messenger: {
    title: 'なぜニュートリノで宇宙を見る？', status: 'background',
    what: '電気を持たず、ほとんど何にもさえぎられないので、生まれた場所からまっすぐ届きます。',
    why: '陽子などの宇宙線は磁場で曲がり、来た方向が分からなくなります。高エネルギーの光は途中で吸収されます。ニュートリノなら、光では見えない天体の奥の情報も運べます。',
    how: '陽子が周りのガスや光にぶつかるとパイ中間子ができ、それが壊れるときにニュートリノが出ます。つまりニュートリノは、陽子が加速されている証拠になります。',
    formula: { text: 'p + γ または p → π± → μ + ν、 μ → e + ν + ν', terms: [['p', '陽子'], ['γ', '光'], ['π±', 'パイ中間子'], ['μ, e', 'ミュー粒子、電子']] },
    related: ['purpose', 'interaction', 'flavour'], sources: [INSTR, ['TXS 0506+056 の観測 (2018)', 'https://arxiv.org/abs/1807.08816']],
  },
  detector: {
    title: 'この装置はなぜこの形？', status: 'background',
    what: '南極の氷に86本のケーブルを下ろし、5,160個の光センサーを深さ1,450〜2,450 mに並べた、約1立方キロメートルの望遠鏡です。',
    why: 'ニュートリノはめったに反応せず、宇宙から来る数も少ないので、的を巨大にする必要があります。氷は的であり、光を通す窓でもあります。深くに置くのは、上から降る宇宙線を減らし、気泡のない透明な氷を使うためです。',
    how: 'センサーの間隔は、狙うエネルギーで決まります。標準の間隔は約125 mで、TeV以上の明るい反応に向きます。表示している配置は2025年までのもので、2025〜26年に新しいケーブルが追加されました。',
    limits: '見やすさのため、センサーは実際（直径約33 cm）より大きく描いています。',
    related: ['deepcore', 'dom', 'ice'], sources: [INSTR, ['増設の発表 (2026)', 'https://icecube.wisc.edu/news/press-releases/2026/02/the-icecube-neutrino-observatory-gets-a-major-upgrade-beneath-the-ice/']],
  },
  deepcore: {
    title: 'DeepCoreは何のため？', status: 'background',
    what: '中心部にセンサーを密に置いた区画で、10〜100 GeVほどの暗い反応を捉えます。',
    why: '大気で生まれたニュートリノの振動は、この低いエネルギーではっきり現れます。外側の広い間隔では、光がほとんどセンサーに届きません。',
    how: '縦の間隔を17 mから7 mに縮め、感度が約35%高いセンサーを、特に透明な深さ2,100 m以下に置いています。「中心」と「外側」で同じ反応を起こすと、違いを確かめられます。',
    related: ['probability', 'ice', 'purpose'], sources: [['DeepCoreの設計 (2012)', 'https://arxiv.org/abs/1109.6096']],
  },
  dom: {
    title: 'センサーが本当に測っているもの', status: 'measured',
    what: '測っているのは、光が「いつ」「どれだけ」届いたかだけです。',
    why: '粒子の向き、エネルギー、種類は、どれも直接は見えません。5,000個以上のセンサーの時刻と光の量を組み合わせて推定します。',
    how: '光が入ると電気信号の波形が記録され、そこから光の到着時刻と量を取り出します。このセンサーはDOMと呼ばれ、感度の高い面が下を向いています。',
    related: ['time', 'charge', 'shape'], sources: [INSTR],
  },
  time: {
    title: '光の到着時刻', status: 'measured',
    what: '各センサーに光が届いた時刻です。1 nsは10億分の1秒で、氷の中の光は約22 cm進みます。',
    why: '光がどの順番で届いたかが、粒子の来た方向を教えてくれます。天体を探すには、この方向が欠かせません。',
    how: '「この向きに飛んだなら、光はこの時刻に届くはず」という予想と、測った時刻がいちばん合う向きを探します。',
    formula: { text: 't = t₀ + n₉·s / c', terms: [['t₀', '光が出た時刻'], ['s', '光が実際に進んだ道のり [m]'], ['n₉', '群屈折率 1.356。光の速さを決める'], ['c', '真空中の光の速さ 0.2998 m/ns']] },
    limits: '光は氷の中で散乱して遠回りするため、直線で進む場合より遅く届きます。模擬では、時刻の測定に約2 nsのばらつきを仮定しています。',
    related: ['direction', 'ice', 'cherenkov'], sources: [['粒子の向きの再構成 (2004)', 'https://arxiv.org/abs/astro-ph/0407044'], INSTR],
  },
  direction: {
    title: '光の時刻から、向きを求める', status: 'inferred',
    what: '「この向きに走ったなら、光はいつ届くか」を計算し、測った時刻といちばん合う向きを探します。',
    why: 'ニュートリノの天文学は、来た向きを知ることから始まります。向きが分かれば、空のどこから来たかを調べられます。',
    how: 'ミュー粒子はほぼ光の速さでまっすぐ走り、光は約41°の角度で広がります。だから、飛跡の近くで先にあるセンサーほど決まった順番で光ります。向きを1つ選ぶたびに、飛跡の位置と通った時刻はアプリが合わせ、残ったずれから合い具合を出します。',
    formula: { text: 't = t₀ + ( l + 0.917 · d ) / c', terms: [['t₀', '粒子が基準の点を通った時刻'], ['l', '粒子の進む向きに測った、センサーまでの距離 [m]'], ['d', '飛跡からセンサーまでの最短の距離 [m]'], ['0.917', '(n₉ − cos θ) / sin θ。光の角度 θ と、群屈折率 n₉ = 1.356 で決まる'], ['c', '真空中の光の速さ 0.2998 m/ns']] },
    limits: '散乱で遅れた光は予想に入れていないので、正しい向きでも100%にはなりません。短い線や丸い光では、違う向きのほうがよく合うこともあります。明るい60個までのセンサーだけを使う簡単な方法で、IceCubeの実際の解析は、散乱や氷の性質も入れて計算します。',
    related: ['time', 'cherenkov', 'shape'], sources: [['粒子の向きの再構成 (2004)', 'https://arxiv.org/abs/astro-ph/0407044'], ICE],
  },
  charge: {
    title: '光の量', status: 'measured',
    what: 'センサーが捉えた光の量で、光子1個分の信号を1として「光電子」という単位で数えます。球の大きさで表しています。',
    why: '氷に落ちたエネルギーが多いほど光も増えるので、全体の光の量からエネルギーを推定できます。',
    how: '予想した光の量と、各センサーに届いた光の量を比べます。球の半径は光の量の立方根にしています。最も明るいセンサーと暗いセンサーの差が大きすぎるためです。',
    formula: { text: 'μ = Λ · E', terms: [['μ', '予想される光電子の数'], ['Λ', '1 GeVあたり届く光。距離と氷の状態で決まる'], ['E', '落としたエネルギー [GeV]']] },
    related: ['cherenkov', 'dom', 'shape'], sources: [['エネルギーの再構成 (2014)', 'https://arxiv.org/abs/1311.4767']],
  },
  ice: {
    title: '光は氷の中でどう進む？', status: 'simulated',
    what: '光は途中で何度も向きを変え（散乱）、いつか消えます（吸収）。',
    why: '氷の性質を正しく知らないと、時刻からも光の量からも、間違った方向やエネルギーを推定してしまいます。',
    how: 'このアプリは光子を1個ずつ追い、深さ約10 mごとに測られた氷の性質に従って動かします。深さ2,000〜2,100 mには塵の多い層があり、光はほとんど通れません。',
    formula: { text: '進む距離 = −λ · ln(乱数)', terms: [['λ', 'その深さでの散乱長または吸収長 [m]'], ['乱数', '0から1まで。光子ごとに違う']] },
    live: () => ['深さ2,050 m（塵の層）: 有効散乱長 5 m、吸収長 18 m', '深さ2,350 m（DeepCore）: 有効散乱長 33 m、吸収長 119 m', '深さ2,450 m: 有効散乱長 78 m、吸収長 232 m'],
    limits: '氷の層の傾き、方向による違い、光の色による違いは省いています。',
    related: ['cherenkov', 'time', 'deepcore'], sources: [ICE],
  },
  cherenkov: {
    title: '青い光の正体', status: 'theory',
    what: '粒子が氷の中の光より速く進むと、船が作る波のように、円すいの形に光が出ます。チェレンコフ光と呼びます。',
    why: 'ニュートリノ自身は光りません。反応で生まれた、電気を持つ粒子が出すこの光だけが手がかりです。',
    how: '光が出る角度は屈折率だけで決まります。光る量は走った距離に比例し、センサーの感度を掛けると1 mあたり約2,450個になります。',
    formula: { text: 'cos θ = 1 / (n β)', terms: [['θ', '光が出る角度。氷では約41°'], ['n', '氷の屈折率 1.32'], ['β', '粒子の速さを光の速さで割った値。ほぼ1']] },
    related: ['charge', 'muon', 'shape'], sources: [ICE],
  },
  interaction: {
    title: 'どれくらい反応しない？', status: 'theory',
    what: 'ニュートリノが1 kmの氷の中で反応する確率です。',
    why: 'この小ささが、巨大な装置が必要な理由であり、ニュートリノが天体の奥から出てこられる理由でもあります。',
    how: '「断面積」は、陽子や中性子1個あたりの的の大きさを表します。それに、氷の中にある的の数と通る距離を掛けます。エネルギーが高いほど断面積は大きくなります。',
    formula: { text: 'P = 1 − exp(−N_A · σ · ρ · L)', terms: [['N_A', '1 gあたりの陽子と中性子の数、約6.02×10²³'], ['σ', '断面積 [cm²]'], ['ρ', '氷の密度 0.917 g/cm³'], ['L', '氷の中の距離 [cm]']] },
    live: (c) => { if (c.energyGeV === null) return []; const s = crossSectionPb(c.energyGeV, c.anti), p = interactionProbability(c.energyGeV, 1000, c.anti); return [`${formatEnergy(c.energyGeV)}の${kind(c)}の断面積: ${s.total.toPrecision(2)} × 10⁻³⁶ cm²`, `1 kmの氷で反応する確率: ${p.toExponential(1)}（${oneIn(p)}）`, ...(c.anti && c.energyGeV > 4e6 ? ['反電子型だけに起きる、6.3 PeV付近の特別な反応は含みません'] : [])] },
    limits: '30 GeV以下は加速器での測定値の平均、50 GeV以上は理論計算の表を使い、間はつないでいます。測定の平均の取り方で数%、理論の計算どうしで最大9%ほどの違いがあります。5 GeV未満ではさらに精度が落ちます。',
    related: ['absorption', 'detector', 'shape'], sources: [CSMS, ['PDG 断面積', 'https://pdg.lbl.gov/2024/reviews/rpp2024-rev-nu-cross-sections.pdf']],
  },
  shape: {
    title: '線の光と、丸い光', status: 'inferred',
    what: 'ミュー型の反応は細長い光に、電子型や多くのタウ型の反応は丸い光になります。',
    why: '線は方向を、丸い光はエネルギーを測るのが得意です。天体の位置を探すには線が、エネルギーの分布を調べるには丸い光が役立ちます。',
    how: 'ミュー粒子は氷の中を長く走り、電子はすぐに粒子の群れになって止まるためです。「種類を残さない反応」も丸い光になるので、形だけで種類は決められません。また、25 GeVのタウ型は、重いタウ粒子を作る分だけ反応しにくく、断面積はミュー型の半分以下です。',
    formula: { text: 'Eν = E（ℓ） + E（ハドロン）', terms: [['E（ℓ）', 'ミュー粒子や電子が受け取るエネルギー'], ['E（ハドロン）', '壊れた陽子や中性子から出る粒子の群れのエネルギー']] },
    limits: '25 GeVほどでは線がとても短く、実際のデータでも見分けるのは難しくなります。分け方の割合は簡単な関数で近似しています。',
    related: ['muon', 'dom', 'flavour'], sources: [INSTR, ['低エネルギーの再構成 (2022)', 'https://arxiv.org/abs/2203.02303']],
  },
  muon: {
    title: 'ミュー粒子はどこまで走る？', status: 'theory',
    what: '同じエネルギーのミュー粒子が氷の中を走る、平均の距離です。',
    why: '高エネルギーなら何キロメートルも走るので、装置の外で起きた反応も捉えられます。それでも地球は貫けないため、下から来たミュー粒子はニュートリノが作ったものだと分かります。',
    how: '一定の割合で失うエネルギーと、エネルギーに比例して失う分を足して計算します。',
    formula: { text: 'R = ln(1 + bE / a) / b', terms: [['a', '主に電離で失う分 0.259 GeV/m（水換算）'], ['b', 'エネルギーに比例する分 3.63×10⁻⁴ /m（水換算）'], ['E', 'ミュー粒子のエネルギー [GeV]']] },
    live: (c) => c.muonGeV ? [muonPath(c.muonGeV)] : [10, 100, 1000].map(muonPath),
    limits: '平均の値です。約1 TeVを超えると、途中で一気にエネルギーを失うことがあり、距離は大きくばらつきます。',
    related: ['shape', 'absorption'], sources: [['ミュー粒子の伝播 (2004)', 'https://arxiv.org/abs/hep-ph/0407075']],
  },
  earth: {
    title: '地球の中の密度', status: 'inferred',
    what: 'ニュートリノがいま通っている場所の、地球の密度です。中心に近いほど高くなります。',
    why: '密度は2つの効き方をします。数GeVでは電子の多さが振動のしかたを変え、TeV以上では原子の多さがニュートリノを止めます。',
    how: '地震の波の伝わり方から求めた標準の地球モデル（PREM）を使っています。',
    live: (c) => c.cosZenith >= 0 ? [MISSES_EARTH] : [`今の経路: ${Math.round(chordLengthKm(c.cosZenith)).toLocaleString()} km`, `通り抜ける物質の量: 1 cm²あたり ${(columnDepth(c.cosZenith) / 1e9).toPrecision(3)}×10⁹ g`],
    related: ['absorption', 'probability'], sources: [['PREM (1981)', 'https://doi.org/10.1016/0031-9201(81)90046-7']],
  },
  absorption: {
    title: '地球もすり抜けられないことがある', status: 'theory',
    what: '地球の中で一度も反応せずに、検出器まで届く割合です。',
    why: '地球は、宇宙線のミュー粒子を止めてくれる「ふるい」です。ところがエネルギーが高すぎると、ニュートリノ自身も止められます。IceCubeはこの減り方を使い、断面積そのものも測りました。',
    how: '断面積と、通り抜ける物質の量を掛けて計算します。',
    formula: { text: 'T = exp(−N_A · σ · X)', terms: [['σ', '断面積 [cm²]'], ['X', '経路に沿って足し合わせた物質の量 [g/cm²]'], ['N_A', '1 gあたりの陽子と中性子の数']] },
    live: (c) => c.energyGeV === null ? [] : c.cosZenith >= 0 ? [MISSES_EARTH] : [`断面積: ${crossSectionPb(c.energyGeV, c.anti).total.toPrecision(2)} × 10⁻³⁶ cm²`, `物質の量: ${columnDepth(c.cosZenith).toExponential(2)} g/cm²`, `届く割合: ${formatPercent(earthTransmission(c.energyGeV, c.cosZenith, c.anti))}`],
    limits: '反応してもエネルギーを失うだけで生き残る分は数えていません。たとえば100 TeVで地球の中心を通ると、この計算では約15%ですが、生き残る分も数えると約20%になる見込みです（概算）。反電子ニュートリノだけに起きる、約6.3 PeVの特別な反応も含みません。',
    related: ['interaction', 'earth', 'energy'], sources: [CSMS, ['IceCubeによる断面積の測定 (2017)', 'https://arxiv.org/abs/1711.08119']],
  },
  energy: {
    title: 'エネルギーで変わる物語', status: 'background',
    what: 'GeVは粒子のエネルギーの単位です。1 TeVは1,000 GeV、1 PeVは100万 GeVです。',
    why: '10〜100 GeVでは地球を横切る間の振動が、TeV以上では宇宙からのニュートリノと地球による吸収が、主な話題になります。同じ装置でも、エネルギーで見えるものが変わります。',
    how: 'エネルギーを上げると、振動の1周期が長くなり、TeV以上では地球の直径でも足りません。代わりに断面積が大きくなり、地球で止められ始めます。',
    live: (c) => c.energyGeV === null ? [] : [`${formatEnergy(c.energyGeV)}で1周期に必要な距離（真空）: 約${Math.round((Math.PI * c.energyGeV) / (PHASE_COEFF * NUFIT_70_NO.dm31)).toLocaleString()} km`, c.cosZenith >= 0 ? MISSES_EARTH : `地球を通り抜ける割合: ${formatPercent(earthTransmission(c.energyGeV, c.cosZenith, c.anti))}`],
    related: ['absorption', 'probability', 'purpose'], sources: [INSTR],
  },
  phasor: {
    title: '矢印は何を表す？', status: 'theory',
    what: 'ニュートリノを作っている「質量の状態」それぞれの寄与です。つないだ全長の2乗が、ミュー型として測定される確率になります。',
    why: 'ミュー型のニュートリノは、質量の決まった3つの状態の重ね合わせです。質量がわずかに違うので進むうちに足並みがずれ、矢印の向きが開きます。向きが揃えば元に戻り、反対を向けば打ち消し合います。これが振動の正体です。',
    how: '比喩ではなく、確率の計算に使う数（確率振幅）をそのまま描いています。1と2はほとんど同じ向きなので、最初はまとめて1本にしています。',
    formula: { text: 'P = | a₁ + a₂ + a₃ |²、 ずれの角度 = 2.534 · Δm² · L / E', terms: [['aᵢ', '質量状態 i の寄与。長さと向きを持つ'], ['Δm²', '質量の2乗の差 [eV²]'], ['L', '距離 [km]'], ['E', 'エネルギー [GeV]']] },
    live: (c) => { if (c.energyGeV === null || c.from !== 1) return []; const L = chordLengthKm(c.cosZenith); return [`3番の矢印のずれ（真空の場合）: ${Math.round((2 * PHASE_COEFF * NUFIT_70_NO.dm31 * L / c.energyGeV) * 180 / Math.PI).toLocaleString()}°`, `2番の矢印のずれ（真空の場合）: ${((2 * PHASE_COEFF * NUFIT_70_NO.dm21 * L / c.energyGeV) * 180 / Math.PI).toFixed(1)}°`] },
    limits: '矢印の向きは空間の方向ではなく、時計の針のような「位相」です。全体に共通の回転は測れないので、1と2の向きを上に固定しています。地球の中では、物質の影響で長さも少し変わります。',
    related: ['probability', 'energy', 'flavour'], sources: [PDG, NUFIT],
  },
  probability: {
    title: 'いま測ったら、どの型になるか', status: 'theory',
    what: 'その場所で検出したとき、電子型、ミュー型、タウ型のどれとして見つかるかの確率です。',
    why: '途中で粒子が消えたり、突然別の粒子に変身したりするわけではありません。測るまで種類は決まらず、3つの確率の合計はいつも100%です。振動が起きることは、ニュートリノに質量がある証拠です。',
    how: '3種類すべてと、地球の電子の影響を含めて計算しています。測定された6つの数（3つの混合角、位相、2つの質量差）を使います。',
    formula: { text: 'i dψ/dx = [ U·M²·U† / 2E + V ] ψ', terms: [['ψ', '3種類の重ね合わせの状態'], ['U', '種類と質量状態を結ぶ混合行列'], ['M²', '質量の2乗の差'], ['V', '地球の電子による影響。電子型だけに効く']] },
    live: (c) => { if (c.energyGeV === null || c.from === null) return []; const p = probabilities({ energyGeV: c.energyGeV, anti: c.anti, from: c.from, path: { cosZenith: c.cosZenith } }); return [`検出器に着いたとき: 電子型 ${formatPercent(p[0])}、ミュー型 ${formatPercent(p[1])}、タウ型 ${formatPercent(p[2])}`, `使っている値: ${NUFIT_70_NO.id}`] },
    limits: '1つのエネルギーだけを見た理想的な場合です。実際の検出器ではエネルギーと方向がぼやけるので、これほどきれいには減りません。質量の順序は確定しておらず、可能性の高い方を使っています。',
    related: ['phasor', 'earth', 'deepcore'], sources: [NUFIT, PDG, ['DeepCoreの測定 (2024)', 'https://arxiv.org/abs/2405.02163']],
  },
  flavour: {
    title: '宇宙からは3種類が同じくらい届く', status: 'inferred',
    what: '遠い天体では電子型とミュー型が1対2で生まれるのに、地球にはほぼ1対1対1で届くと予想されます。',
    why: '振動とIceCubeの本来の目的をつなぐ話です。届いた割合から、天体でどう生まれたかを逆にたどれます。',
    how: 'とても長い旅では矢印のずれが平均され、細かい振動が見えなくなります。2024年には、天体から来たタウ型の候補が7個見つかりました。タウ型は天体ではほとんど作られないと考えられ、振動の予想と合っています。',
    formula: { text: 'P(a→b) = Σᵢ |Uₐᵢ|² |U_bᵢ|²', terms: [['Uₐᵢ', '種類 a と質量状態 i の結びつきの強さ']] },
    live: () => ['1:2:0で生まれた場合の予想: 電子型 32%、ミュー型 34%、タウ型 33%'],
    related: ['phasor', 'messenger', 'shape'], sources: [['タウ型の候補7個 (2024)', 'https://arxiv.org/abs/2403.02516']],
  },
  glashow: {
    title: '約6 PeVの事象は何だった？', status: 'inferred',
    what: '2016年に記録された、見えるエネルギーが約6.05 PeVの明るい事象です。453個のセンサーが光りました。',
    why: '反電子ニュートリノが氷の電子にぶつかり、W粒子を作る「グラショー共鳴」の候補です。1960年に予想された反応で、6.3 PeV付近でだけ起きやすくなります。',
    how: '測ったのは光の時刻と量です。エネルギーはそこからの推定で、反応の種類は「共鳴だった場合」と「普通の反応の場合」を比べて判断します。共鳴を支持する強さは2.3シグマで、確定ではありません。宇宙から来たことは5シグマを超えて確かです。',
    formula: { text: 'E = M_W² / (2 mₑ) ≈ 6.3 PeV', terms: [['M_W', 'W粒子の質量 80.4 GeV'], ['mₑ', '電子の質量 0.000511 GeV']] },
    limits: '観測なので、粒子の本当の道すじは誰にも分かりません。そのため、この事象では「模擬の正解」を表示しません。画面では、すべてのセンサーに最初の光が届くまでの約5.7 μsを再生します。',
    related: ['charge', 'sigma', 'purpose'], sources: [['Nature 591, 220 (2021)', 'https://arxiv.org/abs/2110.15051'], ['公開データ', 'https://doi.org/10.21234/gr2021']],
  },
  sigma: {
    title: '何シグマって何？', status: 'inferred',
    what: '本当は何もないのに、偶然これほどの偏りが出る確率の小ささを表します。数が大きいほど、偶然では起きにくくなります。',
    why: '「信号が本物である確率」ではありません。素粒子の分野では、3シグマを「証拠」、5シグマを「発見」と呼ぶのが慣習です。',
    how: '空のたくさんの場所を調べると、どこかで偶然の偏りが出やすくなります。そのため、調べた数の分だけ割り引いた値も示します。天体NGC 1068は、割り引く前が5.2、後が4.2シグマでした（2022年）。',
    live: () => ['3シグマ: 約740回に1回', '5シグマ: 約350万回に1回'],
    related: ['purpose', 'glashow'], sources: [['NGC 1068 (2022)', 'https://arxiv.org/abs/2211.09972']],
  },
  rates: {
    title: '1日に何個見つかる？', status: 'measured',
    what: '1日に約2億3千万回の記録があり、そのうち大気で生まれたニュートリノは約275個です。',
    why: '記録のほとんどは、上空の宇宙線が作ったミュー粒子です。宇宙からのニュートリノを選び出すのは、砂浜から特別な砂粒を探すような作業です。',
    how: '下から来るもの、エネルギーの高いもの、装置の中で始まったものを選ぶと、目的のニュートリノが残ります。宇宙からと自信を持って言える数は、選び方によりますが、年に10個ほどの規模です。',
    live: () => ['1秒あたり約2,700回 × 86,400秒 = 約2.3億回'],
    related: ['absorption', 'purpose', 'sigma'], sources: [INSTR, ['IceCubeの数字', 'https://icecube.wisc.edu/about-us/facts/']],
  },
}
