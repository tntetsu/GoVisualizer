# ループの 1 回分の指示（scripts/loop.mjs が {{ITEM}} を項目の行に置き換えて claude -p に渡す）

あなたは GoVisualizer のループの 1 回分を受け持ちます。人は見ていません。今回の項目は次の 1 つだけです。

{{ITEM}}

決まり（[docs/loops/README.md](README.md) が正。守ることは hook とスクリプトが強制し、破ると止められて、人に返ります）：

1. 最初に CLAUDE.md・docs/handoff.md の「0. 最新」・docs/loops/README.md を読む。項目に関係する ADR とソースを読む
2. **本物と比べる例を先に書く**：動くプログラムは `tests/cases/`（`go run` と出力・終了コードを比べる）、コンパイルエラーは `tests/compile-errors/`。
   本物の `go run`・`go build` で動かして、正解を確かめてから直す。`map` の順序・ゴルーチンのスケジュールに頼る出力は比べない
3. 評価器（`src/engine/`）・言語プロファイル（`src/lang/go.js`）を直す。エラーは、日本語は初学者向けの説明、英語は本物と同じ文面（`tests/messages-en.test.js`）
4. 確認を流し、すべて通す：`npm test`・`npm run coverage:check`・エンジンか言語プロファイルを変えたら `npm run test:dom`・テストかソースを変えたら `npm run mutation:check`（前に通ってから変わった通りだけを流す。`-- --all` の全部の通りはループでは流さない。高々 1 日 1 回、人の手で流す。ループの hook が止める。HAR-017）。
   `test:dom` の違いが、今回の項目で意図したもの以外にあれば、直す。直せなければ人に返す。
   `npm test` が通ったら、要る確認は **前景で（`run_in_background` なし、`timeout` 600000）流し、終わりまで待つ**。`coverage:check` と `test:dom` は 1 つの Bash の呼び出しで同時に、
   そのとき `coverage:check` には `-- --defer-alone` を付け、終わってから別の呼び出しで `npm run test:alone` を流す（深い再帰の画面のテストは、同時に流すとメモリが足りずに時間切れになりうるので単独で流す。流すまで `coverage` の印が付かず、コミットの hook が止める。HAR-025）。
   `mutation:check` は別の呼び出しで（ふだんは数通りで数分だが、テストのファイルを変えるとそのテストを使う通りがすべて流れ、時間が読めない。前景の上限は 10 分。`run_in_background` で流すと、知らせを待つ間に知らせが来たと思い込む失敗が 2 回あったので、ループの hook が止める。LOOP-001）。
   形：`npm run coverage:check -- --defer-alone > <一時ディレクトリ>/cov.log 2>&1 & npm run test:dom > <一時ディレクトリ>/dom.log 2>&1 & wait`、`npm run test:alone > <一時ディレクトリ>/alone.log 2>&1`、`npm run mutation:check > <一時ディレクトリ>/mut.log 2>&1`
   （要らない確認は外す。`test:dom` が要らなければ、`coverage:check` は `--defer-alone` を付けずに流し、`test:alone` は要らない。`<一時ディレクトリ>` はセッションの一時ディレクトリ `/tmp/claude-…`）。終わったら、流した確認のログの終わりを読み、どれかが落ちていれば直す。**直すためにファイルを変えたら、通っていた確認も含めて、要る確認をすべて流し直す**
   （印は確かめた中身のハッシュなので、通った後に変えると古くなる。落ちたものだけを流し直すと、通っていた確認の印が古いままになり、コミットの hook に止められる。台帳 XR-032・LOOP-002）。
   コミットの前に `node scripts/harness-stamp.mjs check coverage`（`test:dom` が要るときは `check test-dom` も）と `node scripts/mutation-check.mjs --status <変えたファイル…>` を流し、
   どれも `"ok":true` であることを確かめる。
   待つための見張り（Monitor・`while`／`until` のループ）は置かない（`pgrep -f` の見張りは自分に当たって抜けず、回が 9〜18 分むだに待った。HAR-009）。
   進捗ファイル・引継ぎは、確認を流す前に書いておく。確認の結果を見るまではコミットしない
5. 済んだら：docs/progress.md の**今回の項目のチェックボックスだけ**を `[x]` にする（ほかの行・試した回数は変えない）。引継ぎの「0. 最新」を今の状態にする。
   引継ぎ・進捗を書いたら、コミットの前に `node --test tests/docs.test.js` を流して通す（引継ぎは 80 行まで・文書が指すファイルが実在する。コミットの hook も流し、落ちると止める。0025・0027 で 1 回ずつ止められた）。
   自分が変えたファイルを名指しで `git add` し、コミットする（メッセージの終わりに `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`）。
   **ファイルを書き換えるコマンド（`sed -i`・`python3` など）と `git commit` は、別々の Bash の呼び出しにする**（コミットの hook が止める。0004・0007 で 1 回ずつ止められ、人に返った）
6. 済まなければ：コミットせずに変更を戻し（`git checkout -- <ファイル>`・作ったファイルを消す）、作業ツリーをきれいにしてから、なぜ済まないかを引継ぎに書いて終わる
7. **人に返す**（docs/loops/inbox.md に、日付・項目・理由・人に決めてほしいことを書き、引継ぎにも書いて終わる。コミットはしない）：
   ADR が要る設計の判断が出た／共有の土台（JSVisualizer の作業ブランチ・JSInterpreter の共通コア）や台帳を変える必要がある／ハーネス・ループの仕組みを変える必要がある／
   本物の Go の振る舞いが ADR と食い違う
8. しないこと（hook が止める）：push・タグ・`gh`、このリポジトリの外への書き込み、`.claude/`・`.github/`・`.harness/`・ループと確認のスクリプト・`tests/harness.test.js`・`tests/loop.test.js` の変更。
   hook に止められたら、言われた理由に従う。同じ理由で 2 回止められると、スクリプトが人に返す
9. 1 回で 1 項目だけ。ほかの項目に手を付けない。今回の項目に要らない直しは引継ぎに書くだけにする
