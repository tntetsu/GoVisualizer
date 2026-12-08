# LOOP-003：ループの hook が、リポジトリの外のスクリプトを動かすのを止めない（JSInterpreter の LOOP-002 と同じ穴。台帳 XR-041）

- 日付：2026-12-08
- 起きたこと：このリポジトリのループでは起きていない。JSInterpreter（feature/js-lezer）のループの回 0056 が、使い方を見ようとして
  `cd ../agentic-coding-notes/cross-repo && node index.mjs --help` を流した。台帳の `index.mjs` は `--help` を知らないので、そのまま一覧（README.md）を作り直して書き込んだ
  （あちらの `docs/loops/LOOP-002-outside-script-wrote-ledger.md`）。あちらのループの hook はこのリポジトリの `.claude/hooks/loop-guard.py` を写したもので、こちらにも同じ穴があった
- 原因：ループの hook は、コマンドの文面から書き込む先を読む（リダイレクト・`cp`・`sed -i` など）。`node <スクリプト>` は、スクリプトが自分で書き込むので、
  文面からは書き込む先が読めない。リポジトリの外のスクリプトは中身も分からない
- 変えた仕組み（JSInterpreter 8cb7375 と同じ）：`.claude/hooks/loop-guard.py` の `forbidden_command` が、このリポジトリとセッションの一時ディレクトリ（`/tmp/claude-*`）の外のスクリプトを動かすことを止める
  （`node`・`python3`・`bash` などに渡す形と、パスで直接動かす形。`cd` で移った先をたどる。外かどうかは、リンクをたどったパスとたどらないパスの両方で見る）。
  ループの指示（[prompt.md](prompt.md)）に外のスクリプトを動かす手順はない。台帳の確かめは `npm test` の中のテストが行う。
  `node -e`・`npm --prefix <外>` のような間接の形は、今までどおり止めきれないもの（[README.md](README.md) の 7 節）
- 確かめ方：`tests/loop.test.js` の「リポジトリの外のスクリプトを動かすのを止める」（0056 の回が流した形そのものを含む。外の例は絶対パスで書く：
  わざと壊す確認の作業ツリーは `/tmp/claude-*` の下にできることがあり、`../` の先が一時の場所の中になる）。わざと壊す確認（mutation）に 2 通り
