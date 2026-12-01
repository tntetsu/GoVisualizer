# 正の文書と写し

同じことを複数の文書に書くとき、どれを正とし、写しをどう古くしないかを決める（CppVisualizer の同じ文書を写した。Cpp-HAR-021）。

## 1. 事柄ごとの正と写し

| 事柄 | 正 | 写し | 古くしない仕組み |
|---|---|---|---|
| 段階・Phase の内容・完了条件・経緯 | [development-plan.md](development-plan.md) の 4 節の表 | CLAUDE.md のステータス（表を指すだけ） | CLAUDE.md のステータスは 600 字まで（`tests/docs.test.js`） |
| 始め方・ループの設計（決めたときの記録） | [start-plan.md](start-plan.md)（書き換えない） | 開発計画書の表、段階 L で作る `docs/loops/` | 段階 L で仕様書に分けたら、仕様書を正にする |
| 設計の決定 | `docs/adr/`（最新の決定は ADR とその追記） | 開発計画書・README（日本語・英語）・CLAUDE.md（Phase 4 からマニュアルも） | 2 節の「反映済みの印」（`tests/docs.test.js`） |
| 今の作業の状態 | [handoff.md](handoff.md) の「0. 最新」（80 行まで） | なし | Stop の hook `handoff-gate.py`・SessionStart の hook `handoff-show.py` |
| ハーネス（hooks・印・わざと壊す確認・文書のテスト） | **CppVisualizer**（`.claude/hooks/`・`scripts/`・`tests/harness.test.js`・`tests/docs.test.js`、記録は CppVisualizer の `docs/harness/`） | このリポジトリ（[harness/README.md](harness/README.md) の先頭の「反映済み: Cpp-HAR-NNN」） | `tests/docs.test.js` が、CppVisualizer が手元にあるときに向こうの最新の HAR と比べる。共有の置き場は学期後（台帳 XR-009） |
| 多言語化の全体の計画・Go の範囲 | PyVisualizer の `docs/multilang-plan.md`（4.4 節） | 開発計画書の 1 節 | 範囲を変えるときは、人とのセッションで両方を直す |
| 他のリポジトリに関わる課題 | 台帳 `../agentic-coding-notes/cross-repo/` | 報告書・ADR からは番号で指す | `tests/docs.test.js`・SessionStart の hook `cross-repo-ledger.py` |

## 2. ADR の写しの「反映済みの印」

次の写しには、どの ADR まで読んで追いついたかを、`<!-- 反映済み: ADR-NNN -->` の形で書く。`tests/docs.test.js` が、印が最新の ADR の番号と同じことを確かめる（ADR がまだない間は `ADR-000`）。ADR を足したら、テストが失敗するので、各写しを読み、直すことがあれば直してから印を上げる。

- `CLAUDE.md`
- `docs/development-plan.md`
- `README.md`
- `README.en.md`
