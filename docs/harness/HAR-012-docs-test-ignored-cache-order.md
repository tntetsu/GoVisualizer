# HAR-012：文書のテストが、テストを流すうちに作られる tests/.cache/ を「実在するファイル」と数え、流す順で CI が落ちた

- 日付：2026-12-03（Phase 4 の終わり、公開のワークフローの最初の実行）
- 状態：済み

## 起きた失敗

Phase 4 の 6 回目の起動のコミットを push した後の CI（run 47039091972）と、公開のために手動で実行したワークフロー（run 47039437343）の両方で、
文書のテスト（`tests/docs.test.js` の「CLAUDE.md・docs/ の文書が指す、このリポジトリのファイルが実在する」）が
`docs/adr/ADR-004-comparison-with-real-go.md → tests/.cache` で落ち、公開のジョブが動かなかった。

ADR-004 は Phase 0 から `tests/.cache/`（本物の `go run`・Delve の結果のキャッシュ。`.gitignore` 済み）を書いていて、ADR も文書のテストも変わっていない。
`tests/.cache/` は、本物と比べるテストが流れるうちに作る。CI の新しい作業ツリーでは、文書のテストがそれより先に流れるかどうかで結果が変わる。
`tests/manual.test.js`（Phase 4）を足してテストの組み合わせが変わり、文書のテストが先に流れるようになった。手元では `tests/.cache/` がいつもあるので、落ちなかった。

## 変えた仕組み

- `tests/docs.test.js`：`.gitignore` に当たる場所（`git check-ignore --no-index`。ディレクトリだけに当たる書き方のため、末尾に `/` を付けた形でも調べる）は、実在するかを調べない。
  流す順や手元の状態で、あるかどうかが変わる場所だから
- `scripts/mutation-check.mjs`：引継ぎが、ないファイル（`.gitignore` に当たらない）を指す壊し方を足した。`.gitignore` の場所を除いたことで、ほかの場所まで見逃していないかを確かめる

## 確かめ方

- `tests/.cache/` をよそへ移して `node --test tests/docs.test.js`：通る（直す前は、上の 1 件で落ちた）。戻しても通る
- `node scripts/mutation-check.mjs HAR-012`：引継ぎに、ないスクリプトの名前を書くと、テストが見つける
- CI（push と公開のワークフロー）が通る
