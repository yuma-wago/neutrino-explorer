# Neutrino Explorer

IceCubeニュートリノ観測所を動かしながら、ニュートリノの振動と、装置の目的を学ぶ日本語のWebアプリ。IceCube公式のものではありません。

## 動かす

Node.js 22.12以上が必要です。

```powershell
npm install
```

```powershell
npm run dev
```

http://localhost:5173 を開きます。

## 検査

| コマンド | 内容 |
|---|---|
| `npm run check` | 型、書き方、物理と検出器の計算 |
| `npm run check:all` | 上に加えて、公開用ビルドと画面の操作。初回は `npx playwright install chromium` が必要 |
| `npm run build` | 公開してよいファイルを `dist` に作る |
| `npm run build:local` | 手元の観測データも含めて `dist-local` に作る。公開しない |
| `npm run check:photons` | 光の量を論文の目安と見比べる |

## 実際の配置と観測データ

ファイルがなければ、模式的な配置で動きます。使う場合は、[IceCubeの公開ページ](https://icecube.wisc.edu/data-releases/2021/03/icecube-data-for-the-first-glashow-resonance-candidate/)の `event.txt` を `data-raw/glashow/` に置き、`npm run data:geometry`、続けて `npm run data:track` を実行します（後者は、銀河の例をその配置で計算し直します。約15秒）。

再配布の条件が書かれていないため、元データも変換後のファイルもGitの対象外です。`npm run build` は、これらを `dist` から自動で取り除きます。**`dist-local` には残るので、許可を得るまで公開しないでください。**

海岸線は [Natural Earth](https://www.naturalearthdata.com/)（パブリックドメイン）です。`node scripts/build-land.mjs` で作り直せます。

## 文書

- [計画](docs/plan.md): 目的、決めたこと、次の段階
- [物理](docs/physics.md): 式、使える範囲、検証値、出典
- [流用の手引き](docs/reuse.md): T2Kなど、次の実験のアプリに使える部品
