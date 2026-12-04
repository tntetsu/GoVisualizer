# 書き込みの追跡を共通コアへ移す手順（記録の時間を再帰の深さの 2 乗にしない）

GoVisualizer で作って確かめた「書き込みの追跡」（エンジンの write-tracking.js（12-04 に共通コアへ移した）、2026-12-01、コミット 5b14985）を、後日、共通コア（JSInterpreter の `feature/interp-core`）へ移すための記録。田中さんの依頼（2026-12-01「後日に共通コアへ移したいのでやり方を記録して」）。台帳は XR-019（記録の時間が深さの 2 乗。PyVisualizer が見つけた）。

経緯：評価器をジェネレーター＋トランポリンにすると（Go の ADR-005、Python の ADR-015、C/C++ の ADR-016。台帳 XR-018）、JS のスタックでは止まらなくなる。記録のメモリは写しの共有（共通コアの ADR-018、台帳 XR-016）で抑えた。残ったのが記録の**時間**で、ここで扱う。

**2026-12-04：共通コアへ移した**（JSInterpreter の ADR-019、台帳 XR-030）。4 節の手順と違う所と、Python・Java・C/C++ の移し方は 7 節。

## 1. 問題

共通コアの `Recorder` は、イベント（enter・exit）ごとに、見えている全フレームの変数を写してから、前のイベントの写しと比べて共有を決める（`snapshotEvent` → `snapshotVars` → `SnapshotSharer.share`）。写して比べる時間はフレームの数に比例するので、深い再帰では全体が深さの 2 乗になる。

| | 書き込みの追跡なし | あり（Go） |
|---|---|---|
| Go sum(1000)（2.6 万イベント） | 5.0 秒 | 0.25 秒 |
| Go sum(3000)（7.8 万イベント） | 81 秒 | 0.6 秒・86 MB |
| Go sum(10000) | （計れない） | 5 秒・840 MB |
| Go fib(20)（54 万イベント。浅い再帰） | 5.3〜6.4 秒 | 1.8〜2.5 秒 |
| Python total(998)（台帳 XR-019） | 約 5 秒 | （未） |

## 2. 仕組み

外側のフレーム（一番内側でないフレーム）の変数の写しが変わるのは、次の 3 つのときだけ。

1. **そのフレームのスコープの変数に書き込んだ**：スコープの変数の表（`bindings`）への `set`・`delete`・`clear`。表を `Map` の派生クラス `TrackedMap` にして、書き込んだスコープを覚える（評価器の協力は要らない）
2. **配列・構造体・map などの中身を書き換えた**：ポインタ・スライス・参照の共有で、外側のフレームからも同じ物が見える。どの物かは問わず、評価器が `noteHeapWrite()` を呼んで回数を上げる（**評価器の協力が要る所**）
3. **フレームを積んだ・降ろした**：外側のフレームの写しは「次のフレームを呼んだ地点の環境」から作るので、積んだ所・降ろした所の 1 つ下のフレームは写し直す。`pushFrame`・`popFrame` で「触った一番下の位置」（`minTouched`）を覚える

イベントの写しを作るとき（`snapshotEvent`）：

- 前のイベントから、(2) の回数が変わっておらず、(1) で書き込んだスコープがすべて「今の環境から一番内側のフレームの呼び出しの環境までの鎖」の中か、グローバル（親のないスコープ。フレームの写しには入らない）なら、フレームの位置 `0`〜`keep - 1`（`keep = min(minTouched, n - 1, 前のイベントのフレームの数 - 1)`）は前のイベントの写しをそのまま使う
- 一番内側のフレーム（と、積んだ・降ろした所から上）、今の環境（`env`）、グローバルのブロック（`globalBlockVars`）、exit の値だけを写し、`SnapshotSharer.share` に渡す（前のイベントのフレームの配列の `keep` から後ろと比べる）
- コールスタックの写しも、位置 `keep` より下は前のイベントのものを使い、上だけ浅く比べる
- 条件を満たさないとき（書き込んだスコープが 64 個を超えた・鎖の外のスコープに書いた・中身を書き換えた）は、今までどおり全部を写す（正しさは今までと同じ。遅いだけ）

もう 1 つ、**深さごとの配列の使い回し**：トレースはイベントごとに、フレームの数の長さの配列（`frameEnvs`・`callStack`）を持つ。フレームを降ろした後の配列は、積む前と同じ要素になることが多いので、深さごとに最後に使った配列を覚えておき、要素がすべて同じ物なら使い回す（新しい配列を作ったときだけ比べる）。sum(10000) のメモリが 1.6 GB → 840 MB になった。

正しさの理屈：外側のフレームの写しは、元の物ごとの「正の写し」（`SnapshotSharer` の `canon`）を指している。元の物の中身が変われば (2) で全部を写し直すので、使い回した外側の写しが指す正の写しは、いつも今の中身と同じ。1 つのイベントの中の同一性（同じ物は同じ写し）も、`share` が新しい写しを正の写しに付け替えるので保たれる。

## 3. 評価器の約束（各言語の評価器がすること）

1. **見えている物の中身を書き換えたら、必ず `noteHeapWrite()` を呼ぶ**。知らせ忘れると、外側のフレームが古い値のまま表示される（落ちないので気づきにくい）。まだ誰からも見えない新しい物（作ったばかりの物への印付けなど）は数えなくてよい
2. **スコープの `bindings` を `TrackedMap` にする**（共通コアの `Scope` で既定にすれば、各言語は何もしなくてよい）。`bindings` を別の `Map` に差し替えない
3. **フレームの物（`pushFrame` に渡す物）は、一番内側でなくなった後に書き換えない**（Go は `frame.panicking` を一番内側のときだけ書く）
4. 追跡を使うと宣言する（`new Recorder(n, { trackWrites: true })`）。宣言しない言語は今までどおり（全部を写す）

Go で `noteHeapWrite()` を呼んでいる所（洗い出しは「配列の要素・フィールド・map への代入、`splice`・`push`・`sort` などの書き換えるメソッド」を `grep` した）：

| ファイル | 所 |
|---|---|
| `src/engine/values.js` | `assignInPlace`（配列・構造体の中身を写す）・`mapSet`・`mapDelete`・`ptrStore`（要素・フィールドを指すポインタへの書き込み。変数を指すポインタはスコープへの書き込みなので `TrackedMap` が数える） |
| `src/engine/interpreter.js` | 添字への代入・フィールドへの代入（`place` の `set`）・`append`（容量が足りて同じ配列に書くとき）・`copy`・`clear` |
| `src/engine/builtins.js` | `sort.Ints` などの並べ替え |

他の言語で洗い出すときの見当：

- **Python**：`list`・`dict`・`set`・`deque` の書き換えるメソッド（`append`・`extend`・`insert`・`pop`・`remove`・`sort`・`reverse`・`clear`・`update`・`setdefault`・`popitem`・`add`・`discard`・`appendleft` など）、添字・スライスへの代入と `del`、属性への代入（`self.x = …`。インスタンスの属性の表）、`+=` が中身を書き換える型（`list += …`）
- **Java**：配列の要素への代入、フィールドへの代入、`ArrayList`・`HashMap` などの標準ライブラリの書き換えるメソッド、`Arrays.sort`・`Collections.sort`
- **C/C++**：ポインタの先への書き込み（`*p = …`・`p->x = …`・`a[i] = …`）、`memcpy`・`strcpy` などのメモリを書き換える関数、`std::vector`・`std::string` の書き換えるメソッド、`std::sort`。C はほぼすべての書き込みが「ポインタの先」なので、書き込みの入口（メモリのセルへの `store`）が 1 か所にまとまっていれば、そこで呼べばよい
- **JS（JSInterpreter）**：オブジェクトのプロパティへの代入・`delete`、配列の書き換えるメソッド。JS の評価器は本物の JS の配列・メソッドを使う所があり、書き換えがホストの関数の中で起きるので、洗い出しがいちばん難しい。最初は「組み込みのメソッドを呼んだら `noteHeapWrite()`」と控えめに数えてもよい（遅くなるだけで、誤りにはならない）

## 4. 共通コアへ移す手順

1. 台帳 XR-019 に「移す」と書き、田中さんの許可を得る（共通コアは全言語に及ぶ。作業ツリーはほかのセッションと共有）
2. `src/core/write-tracking.js` に、GoVisualizer の `write-tracking.js` の `noteHeapWrite`・`TrackedMap` と、`TrackingRecorder` の中身を移す。`TrackingRecorder` の処理は `Recorder` 本体の `snapshotEvent`・`pushFrame`・`popFrame` に入れ、`options.trackWrites`（既定は `false`。各言語が約束を満たしてから `true` にする）で切り替える。`Recorder.shareSnapshots` と同じく、比べるテストのための既定の切り替え（`Recorder.trackWrites`）も置く
3. `Scope` の `bindings` を既定で `TrackedMap` にする（追跡しない言語には、書き込みのたびに集合へ足すだけの小さな費用）
4. 回数と書き込んだスコープの集合は、今はモジュールの変数（1 つのプロセスに 1 つ）。1 つのプロセスで記録を 2 つ同時に進めない前提で、そのままでよい（Go の入れ子の駆動役も同じ記録の中）。移すときに、この前提を `Recorder` の説明に書く
5. 共通コアのテスト（`src/core/core.test.js`）：小さな言語で、外側のフレームを内側から書き換える形を作り、追跡あり・なしのトレースが同一性の形まで同じこと。写す回数（`Scope.prototype.snapshotFrom` を数える）が深さに比例しないこと。書き込んだスコープが多すぎるときに全部を写し直すこと（GoVisualizer の `tests/engine.test.js` の「書き込みの追跡」の 3 つを写す）
6. GoVisualizer は `write-tracking.js` を消し、共通コアの `noteHeapWrite`・`TrackedMap`（`Scope` の既定）と `trackWrites: true` を使う。わざと壊す確認の 3 通り（知らせ忘れ）のうち、Go の評価器の 2 通りは残し、`TrackedMap` の 1 通りは共通コアのテストへ移す
7. 各言語は、それぞれのセッションで 3 節の洗い出しをして `noteHeapWrite()` を足し、`trackWrites: true` にする。確かめ方は 5 節
8. タグを付け、各言語の CI の参照を上げる（XR-016 と同じ流れ）

## 5. 確かめ方（各言語）

- **追跡あり・なしのトレースの比較**：全サンプル・全テストのプログラムで、イベントごとに同一性の形まで同じ（GoVisualizer の `tests/tools/trace-serialize.js`。Go は 84 本・23.7 万イベントで同じだった）。大きなトレースは一部のイベントを抜き出してよい
- **内側から外側を書き換える形を集めたテスト**：その言語で、外側のフレームの変数が内側の呼び出しから変わる形をすべて書き、追跡あり・なしを比べる（Go は、変数へのポインタ・要素とフィールドへのポインタ・スライス・map・構造体・クロージャ・`append`・`copy`・`clear`・`sort`・`fmt.Scan`・defer と recover）
- **わざと壊す確認**：`noteHeapWrite()` の呼び出しを 1 つずつ外し、上のテストが見つけることを確かめる。Go では、最初のテストに「要素・フィールドを指すポインタへの書き込み」がなく、その知らせ忘れを見逃した（テストに足して直した）。テストに入っていない書き換えの形は、知らせ忘れても見つからないので、洗い出しの一覧とテストの形を突き合わせる
- 本物と比べる変数の変化のテスト（Go の Delve・C の gdb・Java の jdb など）がある言語は、それも知らせ忘れを見つける
- 速さ：深い再帰（Go の sum(3000)・Python の total(998)）と、浅いがイベントの多いプログラム（fib(20) など）を、追跡あり・なしで測る

## 6. 残る壁（共通コアへ移しても残る）

- **メモリはまだ深さの 2 乗**：トレースが、イベントごとにフレームの数の長さの配列（`frameEnvs`・`callStack`）を持つので、フレームを積むたびに深さの長さの配列ができる（Go sum(10000) で 840 MB）。Go の呼び出しの深さの上限は 3,000 段（無限の再帰が 1.2 秒・105 MB で止まる）。これを越えるには、トレースの形（フレームの配列を、前のイベントとの差分や、親を指す鎖にする）を変える必要があり、画面（JSVisualizer の作業ブランチ）に及ぶ
- 大きな物を多くのフレームが持つときに、中身を書き換えるたびに全部を写し直す（(2) はどの物かを問わない）。物ごとの世代の番号にすれば減らせるが、元の物に番号を付ける必要がある

## 7. 移した結果と、各言語の移し方（2026-12-04。JSInterpreter の ADR-019）

**4 節の手順と違う所**：`Recorder` 本体には入れず、共通コアの `TrackingRecorder`（`Recorder` の派生クラス。`src/core/write-tracking.js`）にした。`Scope` の既定も変えない（JS 版に一切影響しない形）。
各言語は `TrackingRecorder` を使い、スコープの `bindings` を `TrackedMap` にする。言語ごとの小さな足し分（`invalidate()`・`TrackedMap` の `shared`）はコアにある。
駆動役も共通コアに置いた（`src/core/trampoline.js` の `drive(gen, onSignal)`・`Trampoline`）。

**GoVisualizer**（済み）：`trampoline.js` は合図（`nestedSignal`・`schedSignal`）とスケジューラーだけ、`flows.js` の `GoRecorder`（流れの記録）が `TrackingRecorder` を継ぐ。
移す前と後のトレースが 194 本で同一性の形まで同じ（比べ方は下の手順 3）。わざと壊す確認（mutation）のうち、駆動役と `TrackedMap` の 2 通りは共通コアのテストへ移した。

**Python・Java・C/C++ の移し方**（それぞれのリポジトリのセッションで。田中さんの判断 2026-12-04）：

1. 兄弟の作業ツリー `../JSInterpreter-core` が ADR-019 の入ったコミット（タグ `multilang-core-*` の最新）にあることを確かめる
2. 移す前のトレースを控える：全サンプル・全テストの例を実行し、各イベントを `tests/tools/trace-serialize.js`（なければ GoVisualizer のものを写す）で文字列にしてハッシュを取る
3. `trampoline.js` の `drive` を共通コアの `drive` に置き換える（合図を使わない言語は `onSignal` なし。yield の検査は同じ）。入れ子の駆動役もそのまま `drive`
4. `write-tracking.js` を消し、`TrackingRecorder`・`TrackedMap`・`noteHeapWrite` を `js-interpreter/core` から取る。言語の足し分：
   - **Java**：`invalidate()` はコアにある（呼ぶ所はそのまま）
   - **Python**：足し分なし
   - **C/C++**：`TrackedMap` の `shared` はコアにある。`CachingSeen`・書き込みの通し番号・`recorded`（一度も写していない箱）は C に残す：`TrackingRecorder` を継いで `createSeen()`（`CachingSeen` を返す）と `afterSnapshot(seen)`（印付け）を上書きし、`TrackedMap` を継いで `noteWrite(k)` で通し番号を進め（`this.owner?.refs?.has(k)`）、`noteHeapWrite(block)` は C の関数で `recorded` を見てからコアの `noteHeapWrite()` を呼ぶ
5. 手順 2 と同じ物を移した後に作り、全部が同じことを確かめる。全テスト・わざと壊す確認（駆動役と `TrackedMap` の壊し方は共通コアのテストへ移ったので外す）
6. 深さの上限を 3,000 段にする（Python は本物の `RecursionError` のまま）。`tests/ui-deep-recursion.test.js` が通ることを確かめる（画面の作業ブランチのタグを、XR-021 を直したもの以降に上げる）
7. CI の参照（共通コア・画面のタグ）を上げる
