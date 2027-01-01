# Neutrino Explorer

IceCubeとニュートリノ振動を、動かして学ぶ日本語のWebアプリ。「素粒子実験を目で見て、理論と意味まで分かる」シリーズの1つ目。次のT2Kは**別のプロジェクト**として作る（[流用の手引き](docs/reuse.md)）。

## コマンド

- `npm run check` 型、書き方、計算のテスト（約10秒）。変更のたびに通す
- `npm run check:all` さらに公開用ビルドと画面のテスト（約1分半）。終わる前に通す
- `npm run dev` http://localhost:5173 。つながらないときは、まずサーバーが止まっていないかを見る
- `npm run build` 公開してよい `dist`。`npm run build:local` は手元専用の `dist-local`
- `npm run data:track` 銀河の例を作り直す（約15秒）。光の計算を変えたら必要

## 置き場所

- `src/physics` 物理。**検出器や画面を読み込まない**（lintで禁止）
- `src/detector` IceCubeの形、氷、光子の追跡、6つの例（`examples.ts`）
- `src/explain` 「?」の説明文。`context.ts` が、いま画面に出ている条件を渡す
- `src/state` 画面の状態、URL、再生の時計
- `src/components` 画面
- `tests` 計算のテスト、`tests/e2e` 画面のテスト（1440×900、1280×720、スマホ390×844）

## 守ること

- **観測データの配置と約6 PeVの事象は公開しない。** `public/data/local`、`data-raw`、`dist-local` はGitに入れず、送らない。再配布の条件が分かっていないため
- 文章は [計画書の「表現の約束」](docs/plan.md#4-表現の約束) に従う。観測と模擬を必ず区別し、飛行中のニュートリノを「変身」と書かない
- 数値や式を変えたら、[physics.md](docs/physics.md) とテストも直す。期待値は、この実装とは別の計算や論文から取る
- 使える範囲の外の値は、黙って丸めず、画面で伝える
- 3Dの中の文字は `Tag3D` を使う。dreiの `Html` は画面を離れるときに落ちる
- `requestAnimationFrame` の時刻は開始より早いことがある。進み具合は0以上に丸める
