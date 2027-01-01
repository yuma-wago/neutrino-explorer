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
- 新しい計算を足したら、`break-check` スキルで、間違いに気づけるテストかを確かめる
