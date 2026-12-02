# HAR-006：ループの最初の起動で、API が断ったのを「hook が効いていない」と報告した

- 日付：2026-12-02（段階 L、最初の起動の前）
- 状態：済み（このリポジトリ）。手元の claude の更新は田中さんの判断

## 起きた失敗

使い方を見ようとして `node scripts/loop.mjs --help` を実行したら、知らない引数を読み飛ばして、そのまま起動の前の確かめ（hook が効くかを `claude -p` で試す回）を始めた。
その回は「✗ 起動しない：hook が効いていない」で止まった。

生のログ（`.loop/probe.jsonl`）を見ると、hook は関係なく、`claude -p` が最初の呼び出しで API に断られていた：
`API Error: 400 Claude Code 2.1.142 does not support this model; version 2.1.280 or newer is required`（費用 0 ドル）。
手元の `claude`（`/usr/bin/claude`）が古く、既定のモデル（claude-opus-5-5）を使えない。前の `--dry-run` は claude を呼ばないので見つからなかった。

このまま項目の回で同じことが起きると、何もしないまま「済まない」と数え、3 回で項目を人に返していた（環境の問題で試した回数を使い切る）。

## 変えた仕組み

- `scripts/loop.mjs`
  - stream-json の結果に `api_error_status` があれば、API が断ったとして読む（`parseStream` の `apiError`）
  - 確かめの回が API に断られたら、「hook が効いていない」でなく、断られた理由をそのまま出して起動しない
  - 項目の回が API に断られたら（コミットも変更もない）、試した回数を上げずに inbox に書いて人に返す
  - 知らない引数・値のない引数では、claude を呼ぶ前に起動しない（`parseArgs`）
- `scripts/doctor.mjs`：`claude` の版が 2.1.280 以上かを調べる（直し方は `claude update`）

## 確かめ方

- `node --test tests/loop.test.js`（偽の claude に「API が断った」場面を足した。確かめの回・項目の回・知らない引数）
- わざと壊す確認（mutation）が通ること（`scripts/loop.mjs` は対象）
- `npm run doctor` が古い claude を ✗ にすること（手元で 2.1.142 を ✗ にした）
