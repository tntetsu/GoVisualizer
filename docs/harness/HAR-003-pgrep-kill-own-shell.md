# HAR-003：pgrep -f の結果をそのまま kill に渡し、自分のシェルを止めた

- 日付：2026-12-01（ADR-005 の写しの共有）
- 状態：済み（このリポジトリ）

## 起きた失敗

写しの共有のトレースの比較（重いスクリプト）を途中で止めようとして、`pkill -f` を使い、hook（Cpp-HAR-005）に止められた。hook の言うとおり `pgrep` を使ったが、番号を確かめずに `for p in $(pgrep -f "cmp-share.mjs.*rest.jsonl"); do kill $p; done` と書いた。`pgrep -f` はコマンドの文面で探すので、このコマンドを動かしている自分のシェル（文面に同じ文字列を含む）にも当たり、シェルごと止まった（終了コード 144）。止めたかったプロセスと、続けて測るはずだった処理も一緒に消えた。

hook は `pkill -f`・`killall` だけを見ていて、同じ危険のある「`pgrep -f` の結果を確かめずに `kill` に渡す」形を通していた。

待つためのループ（`until ! pgrep -fa "mutation-check.mjs" | grep -q node`）も、同じ理由で自分のシェルに当たり、いつまでも終わらなかった（止めて、ログの最後の行で待つ形に替えた）。こちらは止めると困る書き方ではないので、hook では止めない。

## 変えた仕組み

- hook `command-guard.py`：`$(pgrep -f …)` と `kill` を同じコマンドで使う形、`pgrep -f … | xargs kill` を止める（「`pgrep -fa` で番号を確かめてから `kill <番号>`」と返す）。heredoc・単引用符の中は数えない
- `tests/harness.test.js` に、止める例・止めない例（`pgrep -fa x`・`kill 12345`・`pgrep -x node`・heredoc の中）を足した

## 確かめ方

- `node --test tests/harness.test.js`
- わざと壊す確認（mutation）に、この規則を外す壊し方を足し、見つけることを確かめた
