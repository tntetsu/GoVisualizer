# HAR-018：画面の作業ブランチが変わると、ビルドと test:dom の比べる相手のビルドが落ちる（Cpp-HAR-038 の写し。台帳 XR-036）

- 日付：2026-12-07
- 状態：済み
- 元：CppVisualizer の `docs/harness/HAR-038-sibling-change-breaks-base-build.md`（コミット 8bf254a・aae21af。ハーネスの正）。台帳 XR-036

## 起きた失敗

画面の作業ブランチ（`../JSVisualizer-multilang`）で、JSInterpreter の Phase 5 の 5-2（JSVisualizer の `a88ca48`）がコミットされ、JS の言語プロファイル `src/lang/javascript.js` が新しいエンジンの `describeValue`・`flowOf` も読み込むようになった。

このリポジトリの手元のビルドは、画面を作業ツリーのまま読む（`file:` の参照）。JS のエンジンは Go の画面に要らないので、代わりに何もしないもの（stub）を入れていて、そこが出す名前は `JSDebugger`・`ExecutionError` の 2 つだけだった。そのため `node scripts/build.mjs` が落ちていた（2026-12-07 に確かめた）。
`test:dom` は比べる相手（HEAD）を HEAD の `scripts/build.mjs` でビルドするので、今のビルドを直しても、比べる相手のビルドが同じ理由で落ちる。

CI は画面をタグで取るので、まだ起きていない。画面のタグを上げたときに同じことが起きる。

## 変えた仕組み

CppVisualizer の HAR-038 の追記の形（名前を手で足さず、画面が読み込む名前を集める）で写した。JSInterpreter の Phase 5 の 5-3 で、JS の言語プロファイルがエンジンから読む名前がまた増えても落ちない。

- `scripts/build.mjs`：`engineStub(dir)` が、画面のソース（`node_modules/js-visualizer/src` の下の `.js`。入れ子のディレクトリも）が `interpreter.bundle.js` から import する名前を集め（`as` の別名は元の名前に）、すべて何もしない形で出す。大文字で始まる名前はクラス（`…Error` は `Error` を継ぐ。`instanceof` で使うため）、ほかは `undefined` を返す関数
- `scripts/capture-dom.mjs`（`test:dom`）：比べる相手を比べる相手の `scripts/build.mjs` でビルドできないときだけ、今の `scripts/build.mjs` を写してビルドし直し、そのことを表示する。エンジン・言語プロファイル・サンプルは比べる相手のまま
- `tests/harness.test.js`：入れ子・`as`・ほかの import・`.js` でないファイルを置いた一時的なディレクトリで、出す名前がそろい、読み込めること
- わざと壊す確認に 2 通り（`as` の別名を名前と読む・入れ子を見ない）

兄弟のサイトの表示を比べる `scripts/lib/site-dom-compare.mjs` は、兄弟のサイトをそのサイト自身の `scripts/build.mjs` でビルドするので、ここでは変えない（それぞれのリポジトリの写しで直る）。

## 確かめ方

- `node scripts/build.mjs` が通る
- `npm run test:dom`：「比べる相手の scripts/build.mjs ではビルドできないので、今の scripts/build.mjs でビルドします」と出て、全サンプルが同じ
