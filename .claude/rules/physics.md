---
paths:
  - "src/physics/**"
  - "src/detector/**"
  - "tests/*.test.ts"
  - "scripts/*.ts"
  - "docs/physics.md"
---
# 物理と検出器の計算を変えるとき

- 式や数値を変えたら、同じ変更の中で `docs/physics.md` とテストも直す
- テストの期待値は、この実装の出力を写さず、別の計算、専門ソフト、論文から取る。今の値を守るだけのテストには、そうと書く
- 使える範囲の外では、黙って丸めず `RangeError` にし、画面で伝える
- `examples.ts` の例は乱数の種を固定している。抽選の順番や回数を変えると中身が変わるので、各例の説明文（`look`）と合っているかを見直す
- 光の計算か例の条件を変えたら `npm run data:track` で銀河の例を作り直す。`public/data/blazar.json` は模式配置で作ったものだけをGitに入れる
- 光の計算か `direction.ts` を変えたら `npm run data:quiz -- schematic 50` と `npm run data:quiz -- measured 90` で、解ける問題の番号を選び直して `quiz.ts` に写す
- 光り方に頼る機能は、模式配置と実際の配置（手元にあるとき）の**両方で、乱数の種を10個以上変えて**確かめてから画面を作る。片方だけで、または例1つだけで成り立つことがある
- 新しい計算を足したら、`break-check` スキルで、間違いに気づけるテストかを確かめる
