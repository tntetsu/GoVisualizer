# Phase 8（イテレーター）報告書（2026-12-04）

[開発計画書](development-plan.md) 4 節 Phase 8 の結果。`range` で回す関数（Go 1.23）・`iter.Seq`・`iter.Pull`・標準のイテレーター（`slices`・`maps`）を本物の Go と同じに動かし、
[ADR-008](adr/ADR-008-execution-flows.md)（実行の流れ）の語彙で見せた。設計は [ADR-010](adr/ADR-010-iterators.md)。
`iter.Pull` の土台と画面は人とのセッション、残りの 10 項目はループに任せた（2026-12-04 に田中さんが決めた）。

## 1. 結論

**完了条件（本物の Go との比較テストがすべて通る）を満たした。** `range` で回す関数は流れを足さない入れ子の呼び出し（本体のフレームは本物と同じ `main-range1`）、
`iter.Pull` はジェネレーターの流れで、動いている間は `next()` を呼んだ側のスタックの上につなげて描く（ADR-008 の 2 の見せ方を初めて作った）。
メモリのビューの一時停止中のジェネレーターの箱は、まだ（5 節）。

| 項目 | 結果 |
|---|---|
| `range` で回す関数 | 型の検査（本物と同じ 7 つの文面）、本体は `yield` から呼ばれるフレーム `main-range1`（入れ子 `main-range1-range1`・メソッド `(*T).M-range1` も本物どおり）、`break`・`return`・ラベルつきの `break`/`continue`・本体の `defer`・panic、誤った使い方の 4 つの panic |
| `iter` | `iter.Seq[V]`・`iter.Seq2[K, V]`（`%T` も本物どおり）、`iter.Pull`・`iter.Pull2`（`next`・`stop`・panic を呼んだ側へ・入れ子・止まったままのコルーチンのデッドロック・`runtime.NumGoroutine`） |
| 標準 | `slices` の `All`・`Values`・`Backward`・`Collect`・`Sorted`・`AppendSeq`、`maps` の `Keys`・`Values`・`All`・`Collect`・`Insert`・`Clone`・`Copy`・`DeleteFunc`・`Equal` |
| 本物との比べ方 | 出力・終了コード・panic の最初の行（`tests/oracle.test.js`）、Delve の変数の状態の列（本体のフレーム `main.main-range1` を `tests/tools/dlv-states.js` で対応させた。終了コードが 0 でない例・`map` の順に頼る例は比べない） |
| サンプル | `47_iterators`・`48_iter_pull`（39 本に）。Phase 7 の追加分として `44_data_race_counter`・`45_deadlock`・`46_goroutine_leak`（田中さんの依頼） |
| 画面 | コールスタックのつなぎ目の線（`▲ next() — 上はジェネレーター、下は next() を呼んだ流れ`）と、つながっている呼んだ側の流れのカードを描かない（作業ブランチ ab16195・タグ `multilang-2026.12.04.5`）。ほかのビューは、つながったスタックをそのまま描く。JS・Python・Java・C・C++ の画面は変わらない（`check-siblings --all`） |
| マニュアル | 「イテレーターの見方」の節と画像 2 枚 × 2 言語、使える範囲・README |

## 2. 進め方と結果

| 段 | 誰が | 内容 |
|---|---|---|
| 設計 | 人とのセッション | 本物（Go 1.27・Delve）で、本体のフレーム・`break`/`return`/`defer` の動き・panic の文面・`iter.Pull` が別のゴルーチン（`[coroutine]`）で動くことを確かめ、ADR-010 の 3 つの論点を田中さんが案のとおりに決めた |
| 土台 | 人とのセッション | スケジューラーの手渡し（`Handoff`・`Scheduler.coro`）、記録でスタックをつなげる（`switchFlow` の `next`/`yield`・流れの欄 `joinedTo`・`base`）、関数の値の `native`、`iter.Pull`、画面のつなぎ目 |
| エンジン | ループの 10 回目の起動（0071〜0080） | P8-001〜010。10 項目すべて 1 回目で済み、inbox なし。約 2 時間 22 分・13.93 ドル |
| 片付け | 人とのセッション | マニュアルの画像、LOOP-001、coverage の古い登録 |

- ループは、土台の `native` の関数の値を、`range` で回す関数の `yield` と標準のイテレーターにそのまま使った
- 人の介入は [loops/interventions.md](loops/interventions.md)（Phase 8 は設計 2 回・許可 2 回・後始末 1 回）

## 3. 途中で直したこと（ハーネス）

- [LOOP-001](loops/LOOP-001-imagined-task-notification.md)：ループの回が、確認を `run_in_background` で流して知らせを待つ間に、知らせが来たと思い込み、まだ動いている確認のログを読んだ（0078。0027 と同じ 2 回目）
  → ループの間は、確認を `run_in_background` で流すのを hook（`loop-guard.py`）が止め、前景で終わりまで待たせる（3 つ同時だと約 9 分で前景の上限 10 分に近いので、`mutation:check` は別の呼び出しに）。わざと壊す確認（mutation）にも足した
- `sum += <-ch`（受け取りで待つ式の中の代入）の 1 行で、Delve の列と順が食い違った。サンプル 46 は 2 行に分けて避けた（5 節）

## 4. 本物との違い

- ゴルーチンの番号：本物はコルーチンを `iter.Pull` の時点で作り、番号も別に付く（例で 7）。エンジンは最初の `next()` で作り、作った順の番号（例で 2・4）。`runtime.NumGoroutine` は本物に合わせた
- 本物のデバッガー（Delve）は、コルーチンを呼んだ側と別のゴルーチンとして並べる。画面は ADR-008 の 2 のとおり、呼んだ側のスタックの上につなげて描く（Python のジェネレーターのデバッガーと同じ見え方。XR-028）

## 5. 残った課題

- **済み（2026-12-05、ADR-008 の追記・台帳 XR-027）**：**メモリのビューの一時停止中のジェネレーターの箱**（止まっている行・変数。ADR-010 の 2）：画面の作業ブランチで（XR-027）
- 組み込みの関数の中から呼ばれた利用者の関数（`sort.Slice` の less・`String()` など）での `next()` は「まだ使えません」（入れ子の駆動役では流れを切り替えられない）
- `sum += <-ch` の 1 行の Delve との順の食い違い（エンジンと Delve の観察のどちらの問題かは未調査）
- 関数リテラルが取り込んだ変数（`counter.func1` の `count`・`Count.func1` の `start`）は、コールスタックで型の名前が付かない（Phase 8 より前から。12_closure でも同じ）
- Python・JS のジェネレーターに同じ見せ方を写すのは XR-028・XR-029（Go の画面ができたので、写せる）

## 6. 再現方法

```bash
npm test                                         # 本物の go run・Delve との比較を含む（tests/cases/135〜155）
node scripts/shot.mjs 47_iterators --human 9 --tab state           # 本体 main-range1 がイテレーターの上に積まれている
node scripts/shot.mjs 48_iter_pull --end --human-back 36 --tab state   # Count.func1 が next() でつながって動いている
node scripts/check-siblings.mjs --all            # ほかの言語の画面が変わらない
node scripts/capture-manual-screenshots.mjs      # マニュアルの画像（イテレーターの場面を含む）
```
