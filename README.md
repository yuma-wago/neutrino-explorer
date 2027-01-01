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

`npm install` をすると、コミットの前に、公開の許可がないデータが混ざっていないかを調べる設定も入ります。

Claude Code向けの約束は `CLAUDE.md` と `.claude/` にあります（規則、スキル、公開前の見張り）。

## 実際の配置と観測データ

ファイルがなければ、模式的な配置で動きます。使う場合は、[IceCubeの公開ページ](https://icecube.wisc.edu/data-releases/2021/03/icecube-data-for-the-first-glashow-resonance-candidate/)の `event.txt` を `data-raw/glashow/` に置き、`npm run data:geometry`、続けて `npm run data:track` を実行します（後者は、銀河の例をその配置で計算し直します。約15秒）。

再配布の条件が書かれていないため、元データも変換後のファイルもGitの対象外です。`npm run build` は、これらを `dist` から自動で取り除きます。**`dist-local` には残るので、許可を得るまで公開しないでください。**

海岸線は [Natural Earth](https://www.naturalearthdata.com/)（パブリックドメイン）です。`node scripts/build-land.mjs` で作り直せます。

## 文書

- [できるまでの図解](docs/how-it-was-built.html): 経緯、技術、中のつくり、Claude Codeの動きを図で説明。ブラウザーで開く
- [進み具合](docs/progress.md): 終わったこと、課題、次にすること
- [計画](docs/plan.md): 目的、実験をそろえて見せる型、段階、表現の約束
- [設計](docs/architecture.md): つくり、技術とその理由、実験の足し方
- [物理](docs/physics.md): 式、使える範囲、検証値、参考文献

## ライセンスと参加について

このリポジトリのコードと文書は [MITライセンス](LICENSE) です。著作権表示とライセンス文を残せば、利用、改変、再配布ができます。無保証です。

上の「実際の配置と観測データ」で取得するIceCubeのデータは含まれておらず、このライセンスの対象外です。海岸線のデータと、使っているライブラリには、それぞれの条件があります。

個人の学習のために作っているため、イシューとプルリクエストは受け付けていません。変えて使いたいときは、フォークして自由にお使いください。
