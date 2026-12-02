# HAR-010：ループの hook が、引用符の中の `=>` と正規表現を、リポジトリの外への書き込みと読んで止めた

- 日付：2026-12-03（段階 L の後、4 回目の起動 `--items 10 --hours 4` の 0015 の回）
- 状態：済み（このリポジトリ）。同じ読み方の `protect-production.py` が CppVisualizer・JavaVisualizer・PyVisualizer にもあるので、台帳 XR-023 に書いた

## 起きた失敗

0015 の回（P2-015）のセッションが、Delve の結果を見るために次のコマンドを流した：

```
node -e "import('./tests/tools/dlv-states.js').then(async m=>{ … r.changes.filter(c=>/^(maybe|run|runN):/.test(c)) … })"; npm test > …
```

ループの hook（`loop-guard.py`）は「このリポジトリの外（`/^(maybe`）への書き込み」と言って止めた。
書き込み先の読み方（`protect-production.py` の `bash_target`）が、

- 引用符の中でも `|` で区切り、
- 引用符の中の `=>` の `>` をリダイレクトと読み、その後ろの `/^(maybe` を書き込み先のパスとした

ため。ループの外では、守るのは運用中のリポジトリの場所だけなので当たりにくいが、ループの間は「リポジトリの外のどこでも」を止めるので、`/` で始まる正規表現に当たった。
セッションはスクリプトをファイルにして続けたので回は済んだが、hook が同じ理由で 2 回止めると、ループは人に返る（HAR-009 の 0004・0007 と同じ）。

## 変えた仕組み

- `.claude/hooks/protect-production.py`：`mask_quotes`（引用符の中の文字を `_` にした同じ長さの文字列）を足し、
  区切り（`split_segments`）とリダイレクトの書き込み先を、引用符の外だけで探す。書き込み先そのものが引用符で囲まれている形（`> "../x/a b.txt"`）は、引用符を外して調べる
- `.claude/hooks/loop-guard.py`：コマンドの区切り（`command_words`）も同じ `split_segments` を使う（`echo "x; gh pr create; y"` を `gh` と読まない）

## 確かめ方

- `node --test tests/loop.test.js`：0015 の回の実際のコマンド・引用符の中の `>`・`;`・`|` を通し、引用符で囲んだ書き込み先・引用符の外の区切りは止める
- `node --test tests/harness.test.js`（運用中のリポジトリを守る例がこれまでどおり）
- わざと壊す確認（mutation）に 2 通り（引用符の中を伏せない・区切りを伏せた文字列で探さない）を足し、どちらも見つかる
