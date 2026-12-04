/**
 * mutation-check.mjs — わざと壊す確認（mutation）：テストが誤りを見つけられるかを、わざと壊して確かめる（CppVisualizer の scripts/mutation-check.mjs を写した。Cpp-HAR-001・Cpp-HAR-010）
 *
 * ミューテーションテストの考え方だが、壊し方は機械的に作らず、見張り続けたい誤りを人が選んで下の表に書く（docs/harness/README.md）
 *
 *   node scripts/mutation-check.mjs [名前の一部...]   # 引数があれば、名前にそれを含むものだけ
 *
 * 一時的な作業ツリー（HEAD に、今の作業中の変更を重ねたもの）で、ソースやハーネスを 1 か所ずつわざと壊し、
 * 対応するテストが**失敗する**ことを確かめる。失敗しなかった（見逃した）ものがあれば終了コード 1。
 * テストやハーネスを変えたら流す。壊し方を足すときは、下の MUTATIONS に足す（見逃したら、テストを直す）。
 * 本物の処理系の結果（tests/.cache/）は一時的な作業ツリーにも写すので、go run・Delve は流し直さない。
 * 段階 S では、ハーネス（hooks・CI・文書のテスト）の壊し方だけ。Phase 0 でエンジンの壊し方を足した（優先順位・幅・定数・
 * 容量・ループの変数・`@lezer/go` の回避・本物との比べ方）。
 */
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { hashOf, writeStamp } from './harness-stamp.mjs';
import { dirname, join, resolve } from 'node:path';
import { overlayFiles } from './lib/worktree-overlay.mjs';

const ROOT = resolve(new URL('..', import.meta.url).pathname);

/** { name, file, from, to, test }：file の from（1 か所だけあること）を to に変えると、test が失敗するはず */
const MUTATIONS = [
  // 運用中のリポジトリを守る（Cpp-HAR-007・026）
  { name: 'hook：運用中のリポジトリの Edit を止めない', file: '.claude/hooks/protect-production.py',
    from: '        if name:\n            deny(REASON.format(name=name))\n        return', to: '        return', test: 'tests/harness.test.js' },
  { name: 'hook：heredoc の中身をコマンドと読む', file: '.claude/hooks/protect-production.py',
    from: 'for seg in split_segments(strip_heredocs(command)):', to: 'for seg in split_segments(command):', test: 'tests/harness.test.js' },
  { name: 'hook：引用符の中の文字をリダイレクト・区切りと読む（HAR-010）', file: '.claude/hooks/protect-production.py',
    from: '            else:\n                out.append("_")', to: '            else:\n                out.append(ch)', test: 'tests/loop.test.js' },
  { name: 'hook：引用符の中の ; ・ | で区切る（HAR-010）', file: '.claude/hooks/protect-production.py',
    from: 'for m in re.finditer(r"&&|\\|\\||;|\\||\\n", masked):', to: 'for m in re.finditer(r"&&|\\|\\||;|\\||\\n", command):', test: 'tests/loop.test.js' },
  { name: 'hook：兄弟のタグの一覧を止める', file: '.claude/hooks/protect-production.py',
    from: 'if sub == "tag" and (not rest', to: 'if False and (not rest', test: 'tests/harness.test.js' },
  // 危ないコマンド（Cpp-HAR-005・029）
  { name: 'hook：共有のリポジトリの push を、ほかのコマンドとつないでも止めない（Cpp-HAR-032）', file: '.claude/hooks/command-guard.py',
    from: '    if other_push and other_push[1]:', to: '    if False:', test: 'tests/harness.test.js' },
  { name: '評価器：呼び出しの深さの上限を 3000 段にする（画面の呼び出しツリーが JS のスタックを使い切る。Cpp-HAR-033、台帳 XR-021）', file: 'src/engine/interpreter.js',
    from: 'export const MAX_CALL_DEPTH = 1000;', to: 'export const MAX_CALL_DEPTH = 3000;', test: 'tests/ui-deep-recursion.test.js' },
  // メモリのビューのスライス（ADR-006）
  { name: '言語プロファイル：スライスの中身（slice）を返さない（メモリのビューが要素の写しの箱に戻る）', file: 'src/lang/go.js',
    from: '    if (!isGoSlice(v)) return null;\n    return { target: v.array', to: '    return null;\n    return { target: v.array', test: 'tests/ui-memory.test.js' },
  { name: 'CI：画面の依存を入れる手順を外す（画面のテストが CI だけで落ちる。HAR-005）', file: '.github/workflows/ci.yml',
    from: '          npm ci\n          npm run build:interp\n', to: '          echo skip\n', test: 'tests/harness.test.js' },
  // ループ（段階 L。docs/loops/README.md。start-plan.md 4 節の 2）
  { name: "ループ：hook が効くかを確かめない（止めた記録がなくても起動する）", file: 'scripts/loop.mjs',
    from: "  if (!r.denials.some(d => d.includes(PROBE))) return", to: "  if (false) return", test: 'tests/loop.test.js' },
  { name: "ループ：設定が loop-guard.py を登録しているかを見ない", file: 'scripts/loop.mjs',
    from: "  if (!JSON.stringify(settings.hooks?.PreToolUse ?? []).includes('loop-guard.py')) return", to: "  if (false) return", test: 'tests/loop.test.js' },
  { name: "ループ：3 回済まなくても人に返さない", file: 'scripts/loop.mjs',
    from: "      if (attempts >= MAX_ATTEMPTS) {", to: "      if (false) {", test: 'tests/loop.test.js' },
  { name: "ループ：hook が同じ理由で 2 回止めても人に返さない", file: 'scripts/loop.mjs',
    from: "    if (!stopReason && repeated.length) {", to: "    if (false) {", test: 'tests/loop.test.js' },
  { name: "ループ：進捗ファイルのほかの行を変えても気づかない", file: 'scripts/loop.mjs',
    from: "    return !!m && m[2] === id && m[1] === ' ' && b[i] === l.replace('- [ ] ', '- [x] ');", to: "    return true;", test: 'tests/loop.test.js' },
  { name: "ループ：確認の印が古くても済みとみなす", file: 'scripts/loop.mjs',
    from: "} else if (checked && commits.length && linesOk && stampsOk) outcome = '済み';", to: "} else if (checked && commits.length && linesOk) outcome = '済み';", test: 'tests/loop.test.js' },
  { name: "ループ：作業ツリーが汚れたまま終わっても人に返さない", file: 'scripts/loop.mjs',
    from: "    } else if (dirty) {", to: "    } else if (false) {", test: 'tests/loop.test.js' },
  { name: "ループ：API が断ったのを確かめの回で言わない（HAR-006）", file: 'scripts/loop.mjs',
    from: "  if (r.apiError) return `claude の呼び出しを API が断った", to: "  if (false) return `claude の呼び出しを API が断った", test: 'tests/loop.test.js' },
  { name: "ループ：API が断った回で試した回数を上げる（HAR-006）", file: 'scripts/loop.mjs',
    from: "    else if (r.apiError && !commits.length && !dirty) {", to: "    else if (false) {", test: 'tests/loop.test.js' },
  { name: "ループ：知らない引数でも起動する（HAR-006）", file: 'scripts/loop.mjs',
    from: "    else if (a[i] !== '--dry-run') return { unknown: a[i] };", to: "    else if (false) return { unknown: a[i] };", test: 'tests/loop.test.js' },
  { name: "ループ：ログを回の途中で書き足さない（HAR-008）", file: 'scripts/loop.mjs',
    from: "out += d; if (log) appendFileSync(log, d); });", to: "out += d; });", test: 'tests/loop.test.js' },
  { name: "ループ：実行中の印を置かない（HAR-008）", file: 'scripts/loop.mjs',
    from: "  writeFileSync(mark, `${process.pid}\\n`);", to: "", test: 'tests/loop.test.js' },
  { name: "ループ：result が 2 回あると時間を最後の区切りだけにする（HAR-008）", file: 'scripts/loop.mjs',
    from: "out.durationMs = (out.durationMs ?? 0) + ev.duration_ms;", to: "out.durationMs = ev.duration_ms;", test: 'tests/loop.test.js' },
  { name: "hook：ループの実行中も、人のセッションに引継ぎを書かせる（HAR-008）", file: '.claude/hooks/handoff-gate.py',
    from: "    if loop_running(root):\n        return 0\n", to: "", test: 'tests/harness.test.js' },
  { name: "hook：ループの古い印（プロセスがない）でも止めない（HAR-008）", file: '.claude/hooks/handoff-gate.py',
    from: "    except ProcessLookupError:\n        return False", to: "    except ProcessLookupError:\n        return True", test: 'tests/harness.test.js' },
  { name: "hook：while・until の条件の pgrep -f を止めない（HAR-009）", file: '.claude/hooks/command-guard.py',
    from: "    if pgrep_full_in_wait(command):\n", to: "    if False:\n", test: 'tests/harness.test.js' },
  { name: "hook：[ ] で自分に当たらない pgrep -f の待ちまで止める（HAR-009）", file: '.claude/hooks/command-guard.py',
    from: '            if "[" not in p.group(2):', to: '            if True:', test: 'tests/harness.test.js' },
  { name: "状態の比較：map を range で回す例を見逃す（HAR-007）", file: 'tests/line-state.test.js',
    from: "  if (node.rangeKind === 'map') return true;", to: "  if (false) return true;", test: 'tests/line-state.test.js' },
  { name: "ループ：時間の上限で止まらない", file: 'scripts/loop.mjs',
    from: "    if (remaining <= 0) { stopReason = '時間の上限'; break; }", to: "    if (false) { stopReason = '時間の上限'; break; }", test: 'tests/loop.test.js' },
  { name: "ループの hook：確認を run_in_background で流すのを止めない（LOOP-001）", file: '.claude/hooks/loop-guard.py',
    from: 'if inp.get("run_in_background") and CHECKS.search(command):', to: 'if False:', test: 'tests/loop.test.js' },
  { name: "ループの hook：git push を止めない", file: '.claude/hooks/loop-guard.py',
    from: "            if sub in (\"push\", \"remote\", \"config\"):", to: "            if sub in (\"remote\", \"config\"):", test: 'tests/loop.test.js' },
  { name: "ループの hook：リポジトリの外への書き込みを止めない", file: '.claude/hooks/loop-guard.py',
    from: "    return f\"このリポジトリの外（{p}）\"", to: "    return None", test: 'tests/loop.test.js' },
  { name: "ループの hook：.claude/ の変更を止めない", file: '.claude/hooks/loop-guard.py',
    from: "GUARDED = (\".claude/\", ", to: "GUARDED = (", test: 'tests/loop.test.js' },
  { name: "ループの hook：人とのセッションでも止める（GOVIS_LOOP を見ない）", file: '.claude/hooks/loop-guard.py',
    from: "    if os.environ.get(\"GOVIS_LOOP\") != \"1\":\n        return\n", to: "    pass\n", test: 'tests/loop.test.js' },
  { name: 'hook：pkill -f を止めない', file: '.claude/hooks/command-guard.py', from: '           for w in commands_of(command)):', to: '           for w in []):', test: 'tests/harness.test.js' },
  { name: 'hook：pgrep -f の結果をそのまま kill に渡す形を止めない（HAR-003）', file: '.claude/hooks/command-guard.py',
    from: '    if pgrep_full_into_kill(command):', to: '    if False:', test: 'tests/harness.test.js' },
  { name: 'hook：共有のリポジトリの git add -A を止めない（Cpp-HAR-029、台帳 XR-013）', file: '.claude/hooks/command-guard.py',
    from: '    bulk = bulk_stage_in_other_repo(command, cwd)\n', to: '    bulk = []\n', test: 'tests/harness.test.js' },
  { name: 'hook：push を確かめない', file: '.claude/hooks/command-guard.py',
    from: '    if "push" in git_subcommands(command):', to: '    if False:', test: 'tests/harness.test.js' },
  // コミットの前の印（Cpp-HAR-010・016・022）
  { name: 'hook：同じコマンドの中の書き換え＋コミットを止めない', file: '.claude/hooks/commit-gate.py',
    from: 'def writes_before_commit(command):\n', to: 'def writes_before_commit(command):\n    return False\n', test: 'tests/harness.test.js' },
  { name: 'hook：コミットの前に印を照らし合わせない', file: '.claude/hooks/commit-gate.py',
    from: '                r = check("coverage")\n                if not r.get("ok"):', to: '                r = check("coverage")\n                if False:', test: 'tests/harness.test.js' },
  { name: 'hook：heredoc のコミットのメッセージの test:dom を読まない', file: '.claude/hooks/commit-gate.py',
    from: 'if n and "test:dom" not in raw:', to: 'if n and "test:dom" not in command:', test: 'tests/harness.test.js' },
  { name: 'hook：文書を変えたコミットの前に、文書のテストを流さない', file: '.claude/hooks/commit-gate.py',
    from: 'if any(f.startswith(DOCS_PATHS) for f in files):', to: 'if False:', test: 'tests/harness.test.js' },
  // 台帳（Cpp-HAR-016）
  { name: 'hook：台帳の済みの項目も見せる', file: '.claude/hooks/cross-repo-ledger.py',
    from: 'if not meta or meta.get("status") != "open":', to: 'if not meta:', test: 'tests/harness.test.js' },
  { name: 'hook：台帳で、ほかのリポジトリの項目も見せる', file: '.claude/hooks/cross-repo-ledger.py',
    from: '        if repo in repos:', to: '        if True:', test: 'tests/harness.test.js' },
  // 引継ぎ（Cpp-HAR-020・027）
  { name: 'hook：引継ぎより新しい作業中のファイルを見ない', file: '.claude/hooks/handoff-gate.py',
    from: 'if os.path.isfile(full) and os.path.getmtime(full) > handoff_time:', to: 'if False:', test: 'tests/harness.test.js' },
  { name: 'hook：引継ぎに触れないコミットを見ない', file: '.claude/hooks/handoff-gate.py',
    from: 'if HANDOFF not in touched.split("\\n") and int(ct) > handoff_time:', to: 'if False:', test: 'tests/harness.test.js' },
  { name: 'hook：セッションの始まりに、引継ぎの古い節まで見せる', file: '.claude/hooks/handoff-show.py',
    from: 'if lines[i].startswith("## ")), len(lines))', to: 'if False), len(lines))', test: 'tests/harness.test.js' },
  // CI（Cpp-HAR-028）
  { name: 'CI：マニュアルの push でも走らせない', file: '.github/workflows/ci.yml',
    from: "      - '*.md'\n", to: "      - '*.md'\n      - 'manual/**'\n", test: 'tests/harness.test.js' },
  { name: 'CI：push の実行が公開の実行を取り消す', file: '.github/workflows/ci.yml',
    from: '-${{ github.ref }}-${{ github.event_name }}', to: '-${{ github.ref }}', test: 'tests/harness.test.js' },
  { name: 'CI：Go を入れない', file: '.github/workflows/ci.yml',
    from: '        uses: actions/setup-go@v6\n', to: '        uses: actions/setup-node@v5\n', test: 'tests/harness.test.js' },
  // 作業ツリーに重ねるファイル（Cpp-HAR-012）
  { name: 'わざと壊す確認：ステージした移動の新しい場所を写さない', file: 'scripts/lib/worktree-overlay.mjs',
    from: "'--name-only', '--no-renames', 'HEAD'", to: "'--name-only', 'HEAD'", test: 'tests/harness.test.js' },
  // 文書の約束（Cpp-HAR-016・021・022）
  { name: 'マニュアル：英語版の画像を 1 枚外す（日本語版と並びが違う）', file: 'manual/manual.en.html',
    from: '<figure><img src="manual/en/view-subst.png"', to: '<figure><img src="manual/en/view-subst-x.png"', test: 'tests/manual.test.js' },
  { name: 'マニュアル：日本語版だけループが書く所が残る（class="todo" の数が違う。Phase 4）', file: 'manual/manual.html',
    // ループが書き換える所（todo の段落・サンプルの数）に頼らない形にする（HAR-011：数を固定で持ち、P4-001 で人に返した）
    from: '    <section id="trouble">', to: '    <section id="trouble">\n      <p class="todo">x</p>', test: 'tests/manual.test.js' },
  { name: 'マニュアル：サンプルの数の記述が samples.json と合わない', file: 'manual/manual.html',
    from: '種類のサンプルコード', to: '種類 のサンプルコード', test: 'tests/manual.test.js' },
  { name: 'ループの hook：マニュアルの形のテストの変更を止めない（Phase 4）', file: '.claude/hooks/loop-guard.py',
    from: '"tests/manual.test.js", ', to: '', test: 'tests/loop.test.js' },
  { name: '文書：索引にない HAR', file: 'docs/harness/HAR-099-probe.md', from: null, to: '# HAR-099\n', test: 'tests/docs.test.js' },
  { name: '文書：例のテストのない ADR', file: 'docs/adr/ADR-099-probe.md', from: null, to: '# ADR-099\n\n## 利用者に見える例\n', test: 'tests/docs.test.js' },
  { name: '文書：台帳の番号のない、他のリポジトリに回した課題', file: 'docs/adr/ADR-098-probe.md', from: null,
    to: '# ADR-098\n\n## 影響\n\n- 画面の変更になるので、使ってみてから決める\n', test: 'tests/docs.test.js' },
  { name: '文書：台帳にない番号（XR-NNN）を引継ぎに書く（HAR-001・Cpp-HAR-030）', file: 'docs/handoff.md', from: '\n### 今の状態\n', to: '\n### 今の状態\n\n- 台帳 XR-999 の probe\n', test: 'tests/docs.test.js' },
  { name: '文書：引継ぎが、ないファイル（.gitignore に当たらない）を指す（HAR-012：.gitignore の場所を調べないようにした所が、ほかの場所まで見逃さない）', file: 'docs/handoff.md',
    from: '\n### 今の状態\n', to: '\n### 今の状態\n\n- `scripts/no-such-probe.mjs` を見る\n', test: 'tests/docs.test.js' },
  { name: '文書：引継ぎに古い「0.」の節を残す', file: 'docs/handoff.md', from: '\n## 0. 最新', to: "\n## 0'. 前のセッション\n\n## 0. 最新", test: 'tests/docs.test.js' },
  { name: '文書：agentic-coding-notes のファイルを、このリポジトリのファイルとして探す', file: 'tests/docs.test.js',
    from: '|agentic-coding-notes|画面（', to: '|画面（', test: 'tests/docs.test.js' },
  { name: '文書：ハーネスの写しの印が、CppVisualizer の最新の HAR より古い', file: 'docs/harness/README.md',
    from: '<!-- 反映済み: Cpp-HAR-033 -->', to: '<!-- 反映済み: Cpp-HAR-032 -->', test: 'tests/docs.test.js' },
  // ── エンジン（Phase 0。ADR-001〜004） ──
  // 式の骨組みの組み直し（ADR-001。`@lezer/go` の木は優先順位を誤る）
  { name: 'エンジン：+ と * を同じ強さにする', file: 'src/engine/parse.js',
    from: "'+': 4, '-': 4, '|': 4, '^': 4, '*': 5,", to: "'+': 5, '-': 4, '|': 4, '^': 4, '*': 5,", test: 'tests/precedence.test.js' },
  { name: 'エンジン：比べる演算子と && を同じ強さにする', file: 'src/engine/parse.js',
    from: "'||': 1, '&&': 2, '==': 3,", to: "'||': 1, '&&': 3, '==': 3,", test: 'tests/precedence.test.js' },
  { name: 'エンジン：二項演算子を右結合にする', file: 'src/engine/parse.js',
    from: 'const right = binary(BIN_PREC[op] + 1);', to: 'const right = binary(BIN_PREC[op]);', test: 'tests/precedence.test.js' },
  { name: 'エンジン：式の骨組みを組み直さない（`@lezer/go` の木をそのまま使う）', file: 'src/engine/parse.js',
    from: "const OPERATOR_NODES = new Set(['BinaryExp', 'UnaryExp', 'SelectorExpr', 'IndexExpr', 'SliceExpr', 'CallExpr', 'TypeAssertion']);",
    to: 'const OPERATOR_NODES = new Set([]);', test: 'tests/parse.test.js' },
  { name: 'エンジン：行の終わりの true・false の後にセミコロンを足さない', file: 'src/engine/parse.js',
    from: "if ((prev.t === 'name' && (prev.v === 'true' || prev.v === 'false')) || (prev.t === 'string' && prev.v[0] === '`')) at.push(prev.to);",
    to: "if (prev.t === 'string' && prev.v[0] === '`') at.push(prev.to);", test: 'tests/oracle.test.js' },
  { name: 'エンジン：自動のセミコロンが入る所の構文エラーを見逃す', file: 'src/engine/parse.js',
    from: '  if (nl && (errPos === null', to: '  if (false && nl && (errPos === null', test: 'tests/compile-errors.test.js' },
  // 値（ADR-002）
  { name: 'エンジン：32 ビットの整数を折り返さない', file: 'src/engine/values.js',
    from: 'else if (bits === 32) return signed ? n | 0 : n >>> 0;', to: 'else if (bits === 32) return n;', test: 'tests/oracle.test.js' },
  { name: 'エンジン：小数の定数を正確に計算しない（double で足す）', file: 'src/engine/check.js',
    from: "    case '+': return x.add(y);", to: "    case '+': return Rat.fromNumber(Number(x) + Number(y));", test: 'tests/adr-examples.test.js' },
  { name: 'エンジン：append の容量を 2 倍にだけする（割り当ての大きさの区分に切り上げない）', file: 'src/engine/sizes.js',
    from: '  const mem = roundupsize(newcap * size, !hasPointers(elemType));', to: '  const mem = newcap * size;', test: 'tests/oracle.test.js' },
  { name: 'エンジン：容量が足りても新しい配列を作る（共有が切れる時が違う）', file: 'src/engine/interpreter.js',
    from: '  if (s && newLen <= cap) {', to: '  if (false) {', test: 'tests/oracle.test.js' },
  { name: 'エンジン：for の := の変数を回ごとに新しくしない（Go 1.22 より前の動き）', file: 'src/engine/interpreter.js',
    from: "  const perIter = node.init?.type === 'VariableDeclaration';", to: '  const perIter = false;', test: 'tests/oracle.test.js' },
  { name: 'エンジン：文字列をバイトでなく文字で数える', file: 'src/engine/interpreter.js',
    from: "      if (isString(t)) return v.length;", to: "      if (isString(t)) return [...new TextDecoder().decode(Uint8Array.from(v, c => c.charCodeAt(0)))].length;", test: 'tests/oracle.test.js' },
  // 評価器の形（ADR-005）
  { name: 'エンジン：子のジェネレーターの例外を親へ投げ直さない（defer・recover が働かない）', file: 'src/engine/trampoline.js',
    // スケジューラー（Phase 7）にも同じ書き方があるので、前の行と組で探す
    from: '      stack.pop();\n      if (!stack.length) throw e;', to: '      stack.pop();\n      throw e;', test: 'tests/engine.test.js' },
  // スケジューラー（ADR-009 の 1）：本物の GOMAXPROCS=1 の順。同期のない順は本物でも変わるので（HAR-014）、規則は単体のテストが確かめる
  { name: 'エンジン：go 文のゴルーチンを次に動く席でなく自分の列の後ろに入れる（ADR-009）', file: 'src/engine/trampoline.js',
    from: '    this.recorder.addFlow?.(g);\n    this.#putNext(g);', to: '    this.recorder.addFlow?.(g);\n    this.local.push(g);', test: 'tests/engine.test.js' },
  // P7-003 のループの案（inbox 12-04）。同期で決まらない順は本物でも変わる（HAR-014）ので、見つけるのは単体のテスト
  { name: 'エンジン：runtime.Gosched() のゴルーチンを全体の列でなく自分の列に入れる（ADR-009）', file: 'src/engine/trampoline.js',
    from: "        g.state = 'runnable';\n        this.global.push(g);", to: "        g.state = 'runnable';\n        this.local.push(g);", test: 'tests/engine.test.js' },
  // 書き込みの追跡（write-tracking.js）：知らせ忘れると、外側のフレームが古い値のまま表示される
  { name: 'エンジン：添字への代入を、書き込みとして知らせない', file: 'src/engine/interpreter.js',
    from: 'else { noteHeapWrite(); arr[k] = v; }', to: 'else { arr[k] = v; }', test: 'tests/engine.test.js' },
  { name: 'エンジン：ポインタの先（要素・フィールド）への書き込みを知らせない', file: 'src/engine/values.js',
    from: '  noteHeapWrite();\n  if (isGoStruct(p.target))', to: '  if (isGoStruct(p.target))', test: 'tests/engine.test.js' },
  { name: 'エンジン：スコープの変数への書き込みを覚えない', file: 'src/engine/write-tracking.js',
    from: '  set(k, v) { if (this.owner) markDirty(this.owner); return super.set(k, v); }', to: '  set(k, v) { return super.set(k, v); }', test: 'tests/engine.test.js' },
  // 静的な検査（ADR-003）
  { name: 'エンジン：使わない変数を知らせない', file: 'src/engine/check.js',
    from: '      if (!v.used && v.type !== T.invalid) {', to: '      if (false) {', test: 'tests/compile-errors.test.js' },
  { name: 'エンジン：エラーを位置の順に並べない（見つけた順の最初を出す）', file: 'src/engine/check.js',
    from: '      this.errors.sort(', to: '      void (', test: 'tests/compile-errors.test.js' },
  // 本物との比べ方（ADR-004）
  { name: '比較：スライスの容量を比べない', file: 'tests/tools/state-changes.js',
    from: 'if (isGoSlice(v)) return `${v.len}/${v.cap}[', to: 'if (isGoSlice(v)) return `${v.len}/${v.len}[', test: 'tests/line-state.test.js' },
  { name: '比較：エンジンの変数の状態をフレームの最初だけ記録する', file: 'tests/tools/state-changes.js',
    from: '    if (!(first || leaving || newLine || returned)) continue;', to: '    if (!first) continue;', test: 'tests/line-state.test.js' },
  { name: '比較：複数の行にまたがる変数の宣言の途中で、まだ代入していない変数のごみを読む（HAR-013）', file: 'tests/tools/dlv-states.js',
    // 本物の Delve がごみを読むかは実行ごとに変わる（6 回に 3 回ほど）ので、読まない範囲を求める所を直接確かめるテストで見張る
    from: '      if (to > n.loc.line) rangeHeads.push(', to: '      if (false) rangeHeads.push(', test: 'tests/line-state.test.js' },
];

// 表はテストからも読む（壊す場所がソースにあるかを、全体を流す前に確かめる。tests/harness.test.js。Cpp-HAR-031）
export { MUTATIONS };
if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) main();

async function main() {
  const only = process.argv.slice(2);
  const hashAtStart = hashOf('mutation');   // 確かめるソース（途中で変わったら印を書かない。HAR-004）
  const targets = MUTATIONS.filter(m => !only.length || only.some(o => m.name.includes(o)));
  // 並べる数（HAR-009）：作業ツリーを 1 つずつ作り、それぞれで 1 通りずつ流す。1 つずつ順に流すと 72 通りで 11 分以上かかり、
  // ループの回の待ちのいちばん長い所だった。画面のテストは空いたポートを探し、本物の結果のキャッシュは作業ツリーごとなので、並べてもぶつからない
  const jobs = Math.max(1, Math.min(Number(process.env.GOVIS_MUTATION_JOBS) || Math.min(4, cpus().length), targets.length));

  // 一時的な作業ツリー：HEAD に、今の作業中の変更（追跡中・未追跡）を重ねる
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' });
  const overlay = overlayFiles(ROOT);
  const dirs = [];
  process.on('exit', () => {
    for (const p of running) p.kill('SIGKILL');
    for (const dir of dirs) { try { git('worktree', 'remove', '--force', dir); } catch { rmSync(dir, { recursive: true, force: true }); } }
  });
  // 止められたときも片付ける（止めた後に一時的な作業ツリーが 4 つ残った。HAR-009）
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(130));
  const running = new Set();
  for (let w = 0; w < jobs; w++) {
    const dir = mkdtempSync(join(tmpdir(), 'gov-mutation-'));
    git('worktree', 'add', '--detach', dir, 'HEAD');
    dirs.push(dir);
    for (const f of overlay.copy) {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      cpSync(join(ROOT, f), join(dir, f));
    }
    for (const f of overlay.remove) rmSync(join(dir, f), { force: true });
    symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
    if (existsSync(join(ROOT, 'tests/.cache'))) cpSync(join(ROOT, 'tests/.cache'), join(dir, 'tests/.cache'), { recursive: true });
  }

  /**
   * テストを流し、通ったか。時間切れは 'timeout'（見つけたことにしない。HAR-002）。
   * node --test は SIGTERM を自分で受け止めるので、忙しいと止まらない（40 分以上止まらなかった）。SIGKILL で止める
   */
  function passes(dir, test) {
    return new Promise((res) => {
      const p = spawn('node', ['--test', test], { cwd: dir, stdio: 'ignore' });
      running.add(p);
      const timer = setTimeout(() => p.kill('SIGKILL'), 600_000);
      p.on('close', (code, signal) => { clearTimeout(timer); running.delete(p); res(signal === 'SIGKILL' ? 'timeout' : code === 0); });
    });
  }
  /** 仕事の列を、作業ツリーの数だけ並べて片付ける（作業ツリーごとに 1 つずつ） */
  async function pool(items, work) {
    const queue = [...items];
    await Promise.all(dirs.map(async (dir) => { while (queue.length) await work(dir, queue.shift()); }));
  }

  // 壊す前に、使うテストがすべて通ることを確かめる（もともと失敗していたら、見つけたことにならない）
  const broken = [];
  await pool([...new Set(targets.map(m => m.test))], async (dir, t) => { if (await passes(dir, t) !== true) broken.push(t); });
  if (broken.length) { console.log(`✗ 壊す前から ${broken.join('・')} が失敗している（先に直す）`); process.exit(1); }

  let missed = 0;
  await pool(targets, async (dir, m) => {
    const p = join(dir, m.file);
    const orig = m.from === null ? null : readFileSync(p, 'utf8');
    if (orig !== null && orig.split(m.from).length !== 2) {
      console.log(`? ${m.name}：壊す場所が見つからない（${m.file}。ソースが変わったら、ここを直す）`);
      missed++;
      return;
    }
    writeFileSync(p, orig === null ? m.to : orig.replace(m.from, m.to));
    const r = await passes(dir, m.test);
    const caught = r === false;
    if (orig === null) rmSync(p); else writeFileSync(p, orig);
    console.log(`${caught ? '✓' : '✗'} ${m.name}${caught ? '' : r === 'timeout' ? `：${m.test} が 10 分で終わらない（時間切れ。テストの書き方を直す。HAR-002）` : `：${m.test} が見逃した`}`);
    if (!caught) missed++;
  });
  console.log(missed ? `\n${targets.length} 通りのうち ${missed} 通りを見逃した（テストを直す）` : `\n${targets.length} 通りすべてを、テストが見つけた（${jobs} つ並べて流した）`);
  // 全部を流して見逃しがなければ、印を書く（テスト・hook を変えたコミットの前に、hook が照らし合わせる）
  if (!missed && !only.length) {
    if (hashOf('mutation') === hashAtStart) {
      writeStamp('mutation', { mutations: targets.length }, hashAtStart);
      console.log('印を書いた（.harness/mutation.json）');
    } else {
      console.log('確かめている途中でソースが変わったので、印は書かない（もう一度流す）');
    }
  }
  process.exit(missed ? 1 : 0);
}
