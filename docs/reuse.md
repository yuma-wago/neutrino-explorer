# ほかの実験のアプリへの流用

T2Kなど次の実験は別のプロジェクトにする。共通のライブラリはまだ作らず、写して使う。2つ目ができて、同じ直しを2か所で何度もするようになったら切り出す。

| 部品 | 扱い | 理由 |
|---|---|---|
| `src/physics/oscillation.ts`、`types.ts`、`random.ts` | そのまま | 3種類の振動を、任意の密度の区間で計算できる |
| `src/state/timeline.ts`、`src/components/format.ts`、`Safe.tsx`、`Tag3D.tsx` | そのまま | 時計、単位の表示、故障時の表示 |
| `src/state/url.ts`、`src/explain/context.ts`、`Explain.tsx` | 形だけ写し、中身を書き直す | 画面と条件が実験ごとに違う |
| `vite.config.ts`、`playwright.config.ts`、`.oxlintrc.json`、`CLAUDE.md` | 形だけ写す | 開発の仕組み |
| `src/physics/earth.ts` | 使わない | T2Kの295 kmは浅い岩盤だけを通る |
| `interaction.ts`、`crossSection.ts`、`muonLoss.ts` | 使わない | 5 GeV以上用。T2Kの約0.6 GeVでは準弾性散乱が主役になる |
| `src/detector/` | 使わない | 氷とIceCubeの形。スーパーカミオカンデは水で、壁にセンサーが並び、光の輪を見る |

## 加速器の短い経路

```ts
probabilities({ energyGeV: 0.6, anti: false, path: { segments: [{ fromKm: 0, lengthKm: 295, density: 2.6, ye: 0.5 }] } })
```

`cosZenith` は使わない。地球のモデルの一番上は海水で、約390 kmより短い経路は岩盤を通らない計算になる。この例の値（電子型5.28%、ミュー型0.62%、タウ型94.1%）はテストにある。
