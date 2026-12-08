# HAR-023：タグの一覧を見るだけのコマンドを、hook がタグを作る形と取り違えて止めた

- 日付：2026-12-08
- 状態：済み

## 起きた失敗

ほかのリポジトリの兄弟の画面の比べの道具を調べるときに、`git -C JSVisualizer-multilang tag --sort=-creatordate | head -3`（タグの一覧を見るだけ）を流した。
hook（`.claude/hooks/commit-gate.py`）は、`-l`・`-d`・`-v` などがないときはタグを作る形とみなしていたので、「タグを付ける前に `check-siblings --all` を」と止めた。
`--sort`・`--contains`・`--points-at`・`-n` などの一覧の形の選択肢と、選択肢だけでタグの名前のない形を見ていなかった。

## 変えた仕組み

- `commit-gate.py`：`tag_creates` が、タグの名前（選択肢でない引数）があり、一覧の形の選択肢がないときだけ、タグを作る形とみなす。
  値を次の引数に取る選択肢（`-m`・`-F`・`-u`・`--contains` など）の値は、タグの名前とみなさない
- `tests/harness.test.js`：止めた形そのものと一覧の形は通し、`-m "x y" <名前>`・`-a -m x <名前> HEAD`・`-f <名前>` は止める
- わざと壊す確認（mutation）に 2 通り

## 確かめ方

- `node --test tests/harness.test.js`

## 次に写すときの教訓

- コマンドの形で判定する hook は、「する形」を数えるほうが「しない形」を数えるより漏れが少ない（しない形は選択肢が多い）
- CppVisualizer（ハーネスの正）の `commit-gate.py` も同じ判定なので、写し戻すかを決める
