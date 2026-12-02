# HAR-007：変数の状態の比較が、map を回す順序に頼る例を比べていて、CI でたまに落ちた

- 日付：2026-12-02（段階 L の前の push）
- 状態：済み（このリポジトリ）

## 起きた失敗

push した後の CI（run 46828968276）が、`tests/line-state.test.js` の `tests/cases/04_maps.go` で「4 番目で食い違った」と落ちた。
この例は `for k := range ages` で map を回す。本物の Go は回す順序を毎回ばらばらにするので、Delve で取り出した変数の変化の列（`k="carol"` が先）と、
エンジンの列（`k="alice"` が先）がたまたま違った。キーが 3 つなので、これまでは何度か続けて通っていた。

比べない例は、名前に `_nostate` を付けて外す決まり（テストの先頭のコメント・CLAUDE.md）だったが、名前を付けるのは人の注意だけに頼っていて、04_maps.go は漏れていた。

## 変えた仕組み

- `tests/line-state.test.js`：例の AST をたどり、型の検査が書く `rangeKind === 'map'`（map を range で回す所）がある例に `_nostate` が付いていなければ失敗する
- `tests/cases/04_maps.go` から map を回す部分を `tests/cases/30_map_range_nostate.go` に分けた（出力の比較 `oracle.test.js` では引き続き比べる。キーは並べ替えて出す）

## 確かめ方

- `node --test tests/line-state.test.js`（分ける前は 04_maps.go を名指しして失敗し、分けた後は 36 件が通る）
- わざと壊す確認（mutation）が通ること
