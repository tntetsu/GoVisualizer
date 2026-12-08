# HAR-021：兄弟の画面の比べに、認めた違いの一覧と JS の相手のエンジンを足し、Go も比べる（Cpp-HAR-039 の写し）

- 日付：2026-12-08
- 状態：済み
- 元：CppVisualizer の `docs/harness/HAR-039-siblings-accepted-diffs.md`（コミット d9e451c・ce784b2。ハーネスの正）。JSInterpreter（feature/js-lezer）の HAR-005 を写し戻したもの。台帳 XR-038

## 起きた失敗

このリポジトリでは起きていない。CppVisualizer・JSInterpreter で分かったこと（JS のエンジンの置き換え。JSInterpreter の Phase 5）：

1. `scripts/check-siblings.mjs` は、まったく同じときだけ印を書いた。意図した違い（ヒートマップのドット・`<>` のエスケープなど）を認めて通す道がなく、タグの前の印が書けない
2. JS 版の比べる相手（前のタグ）にも今の JS のエンジンを入れていたので、エンジンを置き換えた違いが見えなかった
3. このリポジトリの写しは Go の画面を比べていなかった（「Go のために画面を変えるので変わるのが正しい」として `test:dom` に任せていた）。認めた違いの一覧ができたので、ほかの言語と同じに比べる

## 変えた仕組み（CppVisualizer の版をそのまま写し、場所だけ直した）

- `scripts/check-siblings.mjs`：JS・Python・Java・C・C++・Go の 6 つ。C 版・C++ 版は `../CppVisualizer`、Go 版はこのリポジトリのサイトをビルドして比べる。一時的な作業ツリーの名前は `gov-siblings-`
- `scripts/lib/siblings.mjs`（判定）・`scripts/siblings-accepted.json`（認めた違いの一覧）：CppVisualizer と同じもの。どのリポジトリからタグを付けても同じ判定になるよう、一覧を変えたら両方に入れる
- `scripts/harness-stamp.mjs`：印の対象に別のリポジトリのファイル（`also`）。`siblings` に JS のエンジン（`../JSInterpreter-lezer` の `src/engine`・`src/core`）と一覧・比べる道具
- `.claude/hooks/commit-gate.py`：タグの前に止めたときの文言
- `scripts/lib/js-dom-compare.mjs`・`site-dom-compare.mjs` を消した（`tests/docs.test.js` の「後で消したファイル」に入れた。Phase 1 の報告書などが名前を残す）

## 確かめ方

- `node --test tests/siblings.test.js`（CppVisualizer から写した。照らし合わせ・一覧の作り方・引数・印の対象・前のタグにないサンプル）
- わざと壊す確認（mutation）に 7 通り
- 実際の `node scripts/check-siblings.mjs --all` は、次に画面の作業ブランチにタグを付けるときに流す（CppVisualizer が 12-08 に `--all`（相手 `multilang-2026.12.07.3`）を流し、Go の 39 本を含む 6 つの言語すべてが違いなしだった）

## 次に写すときの教訓

- 比べる道具が「まったく同じ」しか通さないと、意図した変更のたびに道具の外で済ませたくなる。認める道（理由つき・ハッシュで固定）を最初から用意する
- 比べる相手を作るときは、比べたい部品（JS のエンジン）も相手のものにする
