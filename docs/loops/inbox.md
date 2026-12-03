# 人に返したこと（inbox）

ループ（[README.md](README.md) の 4 節）が、人の判断が要ると止まったときに書く。人が見て片付けたら、その項目の見出しの「状態」を「済み」にする。
`scripts/loop.mjs` は、状態が「まだ」の項目があると起動しない。

項目の形：

```
## YYYY-MM-DD 項目 P2-NNN（状態: まだ）

- 理由：…
- 人に決めてほしいこと：…
```

<!-- ここから下に、新しいものを足す -->

## 2026-12-04 項目 P7-003（状態: 済み）

- 理由：ハーネスの仕組みを変える必要がある。項目の題が「scripts/mutation-check.mjs に Gosched を自分の列に入れる壊し方を足す」と言うが、
  このスクリプトはループの hook（loop-guard.py の GUARDED）が変更を止める。ループには済ませられない
- 済ませたこと（**コミットしていない。作業ツリーに残した**）：エンジンの close・range・閉じたチャネルは済み、確認も通った（引継ぎの「0. 最新」の P7-003）。
  - `src/engine/check.js`：組み込みの `close`（チャネルでない・受け取るだけのチャネル・引数の数）、チャネルの `range`（送るだけ・変数 2 つの誤り）
  - `src/engine/interpreter.js`：`chanClose`（待っている受け手はゼロ値と false、送り手はパニック。本物の closechan と同じく積んだ後ろから起こす）、閉じたチャネルの受信・送信、
    `send on closed channel`・`close of closed channel`・`close of nil channel`（runtime error: を付けない）、`for v := range ch`
  - 例：`tests/cases/104〜108`、`tests/compile-errors/243〜247`（どれも本物と同じ。104 の起きる順 worker 3・2・1 も本物どおり）
  - 108（`tests/cases/108_channel_gosched_global_nostate.go`）は、Gosched を自分の列に入れる壊し方を見つける例。手で壊して、出力から `x` が消えるのを確かめた（本物で 15 回、毎回同じ順）
- 人に決めてほしいこと：`scripts/mutation-check.mjs` の 188〜190 行目の注釈「Gosched を全体の列でなく…チャネルの項目で足す」を、次の定義に置き換えてよいか：
  `{ name: 'エンジン：runtime.Gosched() のゴルーチンを全体の列でなく自分の列に入れる（ADR-009）', file: 'src/engine/trampoline.js', from: "        g.state = 'runnable';\n        this.global.push(g);", to: "        g.state = 'runnable';\n        this.local.push(g);", test: 'tests/oracle.test.js' }`。
  足したら `npm run mutation:check` を流し、作業ツリーの変更と合わせてコミットし、P7-003 を `[x]` にする
- 片付けた（12-04、人とのセッション）：人のセッションの誤り（P7-003 の題に、ループが変えられない scripts/mutation-check.mjs の変更を書いた）。ループの案のとおり壊し方を足し、
  見つけるのは本物との比較でなく単体のテスト（tests/engine.test.js の「Gosched は全体の列へ」）にした（同期で決まらない順は本物でも変わる。HAR-014）。108 は _anyorder にした。
  ループの作業ツリーの変更と合わせてコミットし、P7-003 を済みにした。P7-003 の試した回数は上がっていない（0 のまま）

## 2026-12-03 項目 P4-001（状態: 済み）

- 理由：ハーネスの仕組みを変える必要がある。わざと壊す確認（mutation）の定義 `scripts/mutation-check.mjs` の 137〜138 行目が、マニュアルの文面 `18種類のサンプルコード` を固定で持っている。
  サンプルを 1 本足してマニュアルの数を 19 にすると、`tests/harness.test.js` の Cpp-HAR-031（壊す場所がファイルにちょうど 1 か所ある）が「manual/manual.html に 0 か所」で落ちる。
  ループはこのスクリプトを変えられない（hook が止める）ので、P4-001〜009 のサンプルを足す項目はどれも済ませられない
- 試したこと：`samples/go/04_euclid_recursive.go`（再帰の gcd。`gcd(48, 18)`・`gcd(1071, 1029)` → 6・21）は本物の `go run` とエンジンで同じ出力・終了コード 0。
  samples.json（Math / Algorithms に `Euclid GCD (recursive)`）・マニュアルの数（19）と表（ループ／再帰）を直すと、`npm test` はこの 1 件だけが落ちた。変更は戻した
- 人に決めてほしいこと：mutation の定義を数に依らない形にする（案：`from: '種類のサンプルコード', to: '種類 のサンプルコード'`。`${n}種類のサンプルコード` の照合が外れる）。
  直したら P4-001 の試した回数を戻してループを起動し直す
- 片付けた（12-03、人とのセッション）：ループの案のとおり、壊し方を数に依らない形にした（todo の壊し方も同じ問題があったので直した）。HAR-011。P4-001 の試した回数は上がっていない（0 のまま）

## 2026-12-02 項目 P2-007（状態: 済み）

- 理由：hook が同じ理由で 2 回止めた：ファイルを書き換えるコマンドと git commit を、1 つのコマンドにしないでください（hook は実行の前に変更を調べるので、同じコマンドの中の書き換え
- 人に決めてほしいこと：ループの指示か仕組みを直す（人とのセッションで）
- 片付けた（12-02、人とのセッション）：P2-007 は済み（a06f37f）。0004 と 0007 で 1 回ずつ、書き換えと `git commit` を 1 つのコマンドにして止められた。1 回分の指示（prompt.md の 5）に「別々の Bash の呼び出しにする」と書いた
