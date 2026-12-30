/**
 * mutation-check.mjs — わざと壊す確認（mutation）：テストが誤りを見つけられるかを、わざと壊して確かめる（CppVisualizer の scripts/mutation-check.mjs を写した。Cpp-HAR-001・Cpp-HAR-010・Cpp-HAR-036）
 *
 * ミューテーションテストの考え方だが、壊し方は機械的に作らず、見張り続けたい誤りを人が選んで下の表に書く（docs/harness/README.md）
 *
 *   node scripts/mutation-check.mjs                   # ふだん：前に通ってから「壊すファイル・テストのファイル・壊し方」が変わった通りだけ
 *   node scripts/mutation-check.mjs --all             # 全部の通り（高々 1 日 1 回、人の手で。ループでは流さない。CI には載せない。台帳 XR-034）
 *   node scripts/mutation-check.mjs [名前の一部...]   # 名前にそれを含むものだけ
 *   node scripts/mutation-check.mjs --defer-alone     # 単独で流すテスト（lib/alone-tests.mjs）を使う通りを後回しにする（--alone はその通りだけ。npm run test:alone が使う。HAR-025。Cpp-HAR-043）
 *   node scripts/mutation-check.mjs --status [ファイル...]   # 印の確かめ（commit-gate.py・scripts/loop.mjs が使う）：ファイルに関わる通りのうち、
 *                                                            # まだ流していないもの。ファイルを渡さなければ全部の通りのうち（ループのすべて済みの確かめ）
 *
 * 一時的な作業ツリー（HEAD に、今の作業中の変更を重ねたもの）で、ソースやハーネスを 1 か所ずつわざと壊し、
 * 対応するテストが**失敗する**ことを確かめる。失敗しなかった（見逃した）ものがあれば終了コード 1。
 * 壊し方を足すときは、下の MUTATIONS に足す（見逃したら、テストを直す）。
 * 本物の処理系の結果（tests/.cache/）は一時的な作業ツリーにも写すので、go run・Delve は流し直さない。
 * 段階 S では、ハーネス（hooks・CI・文書のテスト）の壊し方だけ。Phase 0 でエンジンの壊し方を足した（優先順位・幅・定数・
 * 容量・ループの変数・`@lezer/go` の回避・本物との比べ方）。
 *
 * 印（.harness/mutation.json）は通りごとに「壊し方＋壊すファイル＋テストのファイル」のハッシュを持つ（HAR-017。Cpp-HAR-036 を写した）。
 * テストが読むほかのファイル（tests/cases/ など）は見ない（利用者の決定。台帳 XR-034）。全部を流して見逃しがなかった日時は fullAt
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { stampDir } from './harness-stamp.mjs';
import { basename, dirname, join, resolve } from 'node:path';
import { overlayFiles } from './lib/worktree-overlay.mjs';
import { ALONE_TESTS } from './lib/alone-tests.mjs';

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
  { name: '評価器：呼び出しの深さの上限をなくす（止まらない再帰が、深くなりすぎたと説明せずに最大ステップ数で止まる。Cpp-HAR-033）', file: 'src/engine/interpreter.js',
    from: 'export const MAX_CALL_DEPTH = 3000;', to: 'export const MAX_CALL_DEPTH = Infinity;', test: 'tests/ui-deep-recursion.test.js' },
  // 深い再帰の画面のテストを単独で流す（HAR-025。Cpp-HAR-043）
  ...[
    ['単独で流すテストを、ほかと並べて流す', "f.endsWith('.test.js') && !ALONE_TESTS.includes(f)", "f.endsWith('.test.js')"],
    ['後回しにしても、全部を確かめた印を書く', "deferAlone ? 'coverage-part' : 'coverage'", "'coverage'"],
    ['後回しにした確認のあとでソースが変わっても、印を仕上げる', '  if (!r.ok) return false;', '  if (!r.stamp) return false;'],
  ].map(([name, from, to]) => ({ name: `単独のテスト：${name}`, file: 'scripts/lib/alone-tests.mjs', from, to, test: 'tests/harness.test.js' })),
  // 画面のテストの一時的な JSON を残さない（台帳 XR-077）
  { name: '画面の道具：書いたプログラムの一時的な JSON を、閉じても消さない', file: 'scripts/lib/go-page.mjs',
    from: 'await ctx.dispose(); removeTemps();', to: 'await ctx.dispose();', test: 'tests/ui-deep-recursion.test.js' },
  { name: 'ビルド：動いていないプロセスの一時的な JSON を消さない', file: 'scripts/build.mjs',
    from: "    removeStaleTemps(join(site.out, 'samples'));\n", to: '', test: 'tests/ui-deep-recursion.test.js' },
  { name: 'ビルド：動いているプロセスの一時的な JSON まで消す', file: 'scripts/build.mjs',
    from: "if (e.code === 'ESRCH') rmSync(join(dir, f), { force: true }); }", to: "{} } rmSync(join(dir, f), { force: true });", test: 'tests/ui-deep-recursion.test.js' },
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
  { name: '状態の比較：パッケージの関数が呼んだ関数から戻った停止を、同じ行から次に呼ぶからと記録しない（題材 86）', file: 'tests/tools/state-changes.js',
    from: ' || calledByPackage(trace, i, before, ev.callStack.length))', to: ')', test: 'tests/line-state.test.js' },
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
  // 印の番号は CppVisualizer に HAR が増えるたびに上がるので、番号を固定で持たない（HAR-016）。番号の後ろに 9 を足して食い違わせる
  { name: '文書：ハーネスの写しの印が、CppVisualizer の最新の HAR と食い違う', file: 'docs/harness/README.md',
    from: ' -->\n# ハーネス（エージェントが動く環境）の記録', to: '9 -->\n# ハーネス（エージェントが動く環境）の記録', test: 'tests/docs.test.js' },
  { name: '文書：HAR の印の相手に、CppVisualizer の書きかけ（未コミット）の HAR も数える（HAR-020）', file: 'tests/docs.test.js',
    from: "execFileSync('git', ['ls-tree', '--name-only', 'HEAD', '.'], { cwd: harnessDir, encoding: 'utf8' })\n  .split('\\n')",
    to: 'readdirSync(harnessDir)', test: 'tests/docs.test.js' },
  // 画面の比べの認めた違いの一覧（Cpp-HAR-039 の写し。JSInterpreter の HAR-005。台帳 XR-038）
  ...[
    ['認めた違いの後の表示を見ない（認めた違いに別の変化が混ざっても通す）', 'scripts/lib/siblings.mjs', ' && s.before === d.before && s.after === d.after;', ' && s.before === d.before;'],
    ['別の相手（タグ）の一覧も使う', 'scripts/lib/siblings.mjs', '  const entry = accepted?.base === base ? accepted.entries?.[key] : undefined;', '  const entry = accepted?.entries?.[key];'],
    ['理由のない一覧の題材も通す', 'scripts/lib/siblings.mjs', '    return Boolean(entry?.why) && s !== undefined', '    return s !== undefined'],
    ['印の対象にエンジンと一覧を入れない（エンジンを変えても印が古くならない）', 'scripts/harness-stamp.mjs', '  const { repo, paths, also = [] } = TARGETS[name];', '  const { repo, paths } = TARGETS[name]; const also = [];'],
    ['前のタグにあるサンプルも「新しい」に入れる（比べずに通してしまう）', 'scripts/lib/siblings.mjs', '  return { both: now.filter(s => had.has(s)), added: now.filter(s => !had.has(s)) };', '  return { both: now.filter(s => had.has(s)), added: now };'],
    ['新しいサンプルのページのエラーを見ない', 'scripts/lib/siblings.mjs', 'export const addedOk = (record) => !record.pageerrors;', 'export const addedOk = (record) => true;'],
    ['前の回の残りの作業ツリーを、作ったプロセスが生きていても片付ける（ほかのセッションが流している最中の作業ツリーを消す。HAR-024）', 'scripts/lib/siblings.mjs', '    return m[1] ? !alive(Number(m[1])) : ageMs(dir) > 3 * 60 * 60 * 1000;', '    return true;'],
    ['起動のときに前の回の残りを片付けない（HAR-024）', 'scripts/check-siblings.mjs', '  const stale = staleSiblingDirs([...listed.keys(), ...inTmp], isAlive, ageMs);', '  const stale = [];'],
    ['--all を受け付けない', 'scripts/lib/siblings.mjs', "    else if (a === '--all') opts.all = true;\n", ''],
  ].map(([name, file, from, to]) => ({ name: `画面の比べ：${name}`, file, from, to, test: 'tests/siblings.test.js' })),
  // 0.1.0 で見つけた抜けの直し（ADR-012 の追記。0.1.1）
  ...[
    ['本物にある名前を「ない」と言う（std-names の一覧を見ない）', 'src/engine/check.js', '        if (!m && STD_MEMBERS[e.path]?.includes(name)) throw new GoUnsupportedError', '        if (false) throw new GoUnsupportedError'],
    ['本物にある型のメソッドを「ない」と言う', 'src/engine/check.js', '  if (STD_METHODS[key]?.includes(name)) throw', '  if (false) throw'],
    ['誤りの文の中で読んだ変数を、使ったことにしない', 'src/engine/check.js', "if (v?.kind === 'var') v.used = true; }", '}'],
    ['総称関数への添字を型引数と読まない（f := Max[int] が添字の誤りになる。XR-055）', 'src/engine/check.js', "if (n.object.type === 'Identifier' && env.lookup(n.object.name)?.generic && env.lookup(n.object.name).kind === 'func') {", 'if (false) {'],
    ['ゼロ値の NumError の Error() で panic しない（内部エラーになる）', 'src/engine/builtins.js', '      if (e.Err === null) throw ctx.panic(', '      if (false) throw ctx.panic('],
  ].map(([name, file, from, to]) => ({ name: `エンジン：${name}`, file, from, to, test: 'tests/engine.test.js' })),
  // container/heap（ADR-013）・math/rand（ADR-014）と、そのときに見つけた抜けの直し（0.1.2）
  ...[
    ['ヒープの上りで、親と子を逆に比べる', 'src/engine/goheap.js', 'if (i === j || !h.less(j, i)) break;', 'if (i === j || !h.less(i, j)) break;', 'tests/engine.test.js'],
    ['ヒープの下りで、小さい方の子を選ばない', 'src/engine/goheap.js', 'if (j2 < n && h.less(j2, j1)) j = j2;', 'if (false) j = j2;', 'tests/engine.test.js'],
    ['heap.Pop で、先に先頭と末尾を入れ替えない', 'src/engine/goheap.js', '  h.swap(0, n);\n  down(h, 0, n);\n  return h.pop();', '  down(h, 0, n);\n  return h.pop();', 'tests/engine.test.js'],
    ['&[]int{…} のポインタを、値を入れる箱にしない（*p = … が内部エラー）', 'src/engine/interpreter.js', 'if (isGoArray(v) || isGoStruct(v)) { v.__g.heap = true; return ptrTo(v); }', 'if (true) { if (v?.__g) v.__g.heap = true; return ptrTo(v); }', 'tests/engine.test.js'],
    ['変数のない for range の前に `_ = ` を足さない', 'src/engine/parse.js', "if (t.t === 'keyword' && t.v === 'range' && prev.t === 'keyword' && prev.v === 'for') at.push({ p: t.from, s: '_ = ' });", '', 'tests/engine.test.js'],
    ['足した文字の分、行・桁を元のソースに戻さない', 'src/engine/parse.js', 'this.pm = { loc: (p) => base.loc(this.orig(p)), end: (p) => base.end(this.orig(p)) };', 'this.pm = positionMapper(src);', 'tests/engine.test.js'],
    ['式を組み直すときに、元のソースの位置（range）を読んだ文字列の位置として使う', 'src/engine/parse.js', '  tfrom(e) { return this.textRange.get(e)[0]; }', '  tfrom(e) { return e.range[0]; }', 'tests/engine.test.js'],
    ['math/rand/v2 の import の名前を v2 にする', 'src/engine/check.js', "return parts.length > 1 && /^v[2-9]\\d*$/.test(last) ? parts.at(-2) : last;", 'return last;', 'tests/engine.test.js'],
    ['rand.N の引数が整数の型かを調べない', 'src/engine/check.js', "else if (constraint === 'integer') this.satisfy(", 'else if (false) this.satisfy(', 'tests/compile-errors.test.js'],
    ['rand.Rand のメソッドを、本物の名前の一覧で引かない（v1・v2 を分けない）', 'src/engine/check.js', 'const key = base && (base.stdKey ?? typeString(base));', 'const key = base && typeString(base);', 'tests/engine.test.js'],
    ['rngCooked の表の数（最初の取り出しで使う最後の数）の符号が違う', 'src/engine/gorand.js', ' 4152330101494654406n,', ' -4152330101494654406n,', 'tests/adr-examples.test.js'],
    ['seedrand で、負の数に 2^31-1 を足さない', 'src/engine/gorand.js', '  if (x < 0) x += INT32_MAX;', '  if (x < 0) x = -x;', 'tests/adr-examples.test.js'],
    ['Intn で、2^31-1 以下でも Int63n を使う', 'src/engine/gorand.js', 'if (n <= BigInt(INT32_MAX)) return this.int31n(n);', 'if (false) return this.int31n(n);', 'tests/adr-examples.test.js'],
    ['PCG の掛ける数が 1 つ違う', 'src/engine/gorand.js', 'const mulHi = 2549297995355413924n', 'const mulHi = 2549297995355413925n', 'tests/adr-examples.test.js'],
    ['rand.Seed で種を決め直す（本物の Go 1.24 以降は何もしない）', 'src/engine/builtins.js', "    case 'math/rand.Seed': return undefined;", "    case 'math/rand.Seed': globalRand(ctx).v1.seed(BigInt(args[0])); return undefined;", 'tests/adr-examples.test.js'],
    ['0 以下の引数の panic を、文字列の値でなく runtime error にする', 'src/engine/builtins.js', 'const randArgPanic = (method, ctx) => ctx.stringPanic(', "const randArgPanic = (method, ctx) => ctx.panic('other', ", 'tests/engine.test.js'],
    ['自分で書いた Source を「まだ対応していません」にしない', 'src/engine/builtins.js', 'throw unsupportedRandSource(ctx.loc);', '{}', 'tests/engine.test.js'],
  ].map(([name, file, from, to, test]) => ({ name: `エンジン：${name}`, file, from, to, test })),
  // container/list（ADR-015。0.1.3）
  ...[
    ['Remove で、別のリストの要素かを調べない', 'src/engine/golist.js', "    if (eq(get(e, 'list'), l)) remove(l, e);", '    remove(l, e);', 'tests/adr-examples.test.js'],
    ['ゼロ値の List の最初の Push で、番兵をつながない（lazyInit）', 'src/engine/golist.js', "    if (get(root(l), 'next') === null) init(l);", '    if (false) init(l);', 'tests/adr-examples.test.js'],
    ['move で、同じ場所への移動を早めに終えない', 'src/engine/golist.js', '    if (eq(e, at)) return;', '    if (false) return;', 'tests/engine.test.js'],
    ['nil のポインタの指す先を読んでも、nil の参照の panic にしない', 'src/engine/golist.js', '  const box = (p) => { if (p === null) throw nilPanic(); return ptrLoad(p); };', '  const box = (p) => ptrLoad(p);', 'tests/engine.test.js'],
    ['要素の list のマスを隠さない', 'src/lang/go.js', "return Object.entries(v.fields).filter(([k]) => k !== 'list' && !(sentinel && k === 'Value'));", "return Object.entries(v.fields).filter(([k]) => !(sentinel && k === 'Value'));", 'tests/adr-examples.test.js'],
    ['番兵を、つないだ形（list が nil で next が nil でない）から見分けない', 'src/lang/go.js', 'const sentinel = listRoots.has(v) || (v.fields.list === null && v.fields.next !== null);', 'const sentinel = listRoots.has(v);', 'tests/adr-examples.test.js'],
    ['つなぐ前のゼロ値の List の番兵を覚えない', 'src/lang/go.js', "  if (name === 'list.List') { listRoots.add(v.fields.root); return null; }", "  if (name === 'list.List') return null;", 'tests/adr-examples.test.js'],
    ['小文字のフィールドで、綴りが大文字だけ違うメソッドを言わない（but does have method Len）', 'src/engine/check.js', '        if (other) {\n          throw this.error(`${name} は ${typeString(base)', '        if (false) {\n          throw this.error(`${name} は ${typeString(base)', 'tests/compile-errors.test.js'],
  ].map(([name, file, from, to, test]) => ({ name: `エンジン：${name}`, file, from, to, test })),
  // slices.Clone（台帳 XR-064。0.1.4）
  ...[
    ['slices.Clone で、nil のスライスを空のスライスにする', 'src/engine/interpreter.js', '  if (s === null) return null;\n  const et = under(st).elem;\n  const cap = s.len', '  if (s === null) return makeSlice(st, backingArray(under(st).elem, 0), 0, 0, 0);\n  const et = under(st).elem;\n  const cap = s.len', 'tests/engine.test.js'],
    ['slices.Clone の容量を len ちょうどにする', 'src/engine/interpreter.js', 'const cap = s.len === 0 ? 0 : growCap(s.len, 0, et);', 'const cap = s.len;', 'tests/engine.test.js'],
    ['slices.Clone で、構造体の要素を写さずに共有する', 'src/engine/interpreter.js', 'arr[i] = copyValue(s.array[s.offset + i]);\n  return makeSlice(st, arr, 0, s.len, cap);', 'arr[i] = s.array[s.offset + i];\n  return makeSlice(st, arr, 0, s.len, cap);', 'tests/engine.test.js'],
    ['copy で、構造体の要素の箱を取り替える（&s[0] から見えない）', 'src/engine/interpreter.js', 'storeElem(dst.array, dst.offset + i, tmp[i]);', 'dst.array[dst.offset + i] = tmp[i];', 'tests/engine.test.js'],
    ['要素への書き込みで、箱を取り替える（copy・clear・append・slices.Insert などのすべて）', 'src/engine/values.js', '  if (isGoArray(box) || isGoStruct(box)) assignInPlace(box, v);\n  else arr[i] = v;', '  arr[i] = v;', 'tests/engine.test.js'],
    ['slices.Delete で、空いた要素をゼロ値にしない', 'src/engine/interpreter.js', '      zero(len - (j - i));\n', '', 'tests/engine.test.js'],
    ['slices.Insert で、ずらした後の値を挿入する', 'src/engine/interpreter.js', "const v = sliceElems(args[2]).map(copyValue);   // 先に写す（同じ配列の一部を挿入しても、ずらす前の値になる）\n      const m = v.length;", "const m = args[2]?.len ?? 0;\n      const v = { forEach: (g) => { for (let k = 0; k < m; k++) g(args[2].array[args[2].offset + k], k); } };", 'tests/engine.test.js'],
    ['slices の関数で、型の付いた引数と要素の型が違っても通す', 'src/engine/check.js', '    if (E !== null && !identical(E, under(S).elem)) {', '    if (false) {', 'tests/compile-errors.test.js'],
    ['文字列の切り出しで、負の始まりを通す', 'src/engine/interpreter.js', '  if (lo < 0) throw sliceBoundsPanic(`[${lo}:${colon}]`, loc);\n', '', 'tests/engine.test.js'],
    ['s = slices.Insert(s, …) で、s がエスケープすると見なす', 'src/engine/escape.js', 'return assignsTo(gp, parent, v);\n      return idx === 0 && NO', 'return false;\n      return idx === 0 && NO', 'tests/engine.test.js'],
    ['slices.Clone に渡したスライスを、エスケープすると見なす', 'src/engine/escape.js', "'slices.Sort', 'slices.Clone', ", "'slices.Sort', ", 'tests/engine.test.js'],
    // 台帳 XR-071・ADR-016（log と標準エラー出力）
    ['fmt の引数番号 %[n]d を使わない（順に読む）', 'src/engine/fmt.js', '      if (ok && index >= 0 && index < args.length) argNum = index;', '      if (false) argNum = index;', 'tests/engine.test.js'],
    ['fmt の引数番号を使っても、余った引数（EXTRA）を調べる', 'src/engine/fmt.js', '  if (!reordered && argNum < args.length) {', '  if (argNum < args.length) {', 'tests/engine.test.js'],
    ['time.Time に String がない（{0 0 <nil>} と書く）', 'src/engine/packages.js', "nativeMethods(TIME_TIME, [['String', f([], [T.string])], ['IsZero', f([], [T.bool])]], false);", "nativeMethods(TIME_TIME, [['IsZero', f([], [T.bool])]], false);", 'tests/engine.test.js'],
    ['後で宣言する型の map のキーを、中身が決まる前に調べる（内部の誤り）', 'src/engine/check.js', '        if (unresolvedType(k)) this.pendingMapKeys.push({ k, node: te.key });', '        if (false) this.pendingMapKeys.push({ k, node: te.key });', 'tests/engine.test.js'],
    ['後回しにした map のキーの検査をしない（比べられない型を通す）', 'src/engine/check.js', '    for (const { k, node } of list) this.guard(() => { if (!unresolvedType(k)) this.checkMapKey(k, node); });', '', 'tests/engine.test.js'],
    ['添字で取り出した関数の呼び出し s[i](x) を、型引数と読む', 'src/engine/check.js', "    return e?.kind === 'var' || e?.kind === 'const';", '    return false;', 'tests/engine.test.js'],
    ['型の決まっていない定数のシフトを、すぐに int にする（m |= 1 << i が型のエラー）', 'src/engine/check.js', "    if (isUntyped(a.type) && a.type.cls === 'int' && n.type === 'BinaryExpression') {", '    if (false) {', 'tests/engine.test.js'],
    ['型の決まっていないシフトを、小数の型でも通す（var f float64 = 1 << i）', 'src/engine/check.js', '      if (ops.shift && !isInteger(t)) {', '      if (false) {', 'tests/engine.test.js'],
    ['定数の文字列の添字を扱わない（"-0+"[d+1]）', 'src/engine/check.js', "    if (isString(t)) {\n      n.indexKind = 'string';", "    if (isString(t) && !isUntyped(t)) {\n      n.indexKind = 'string';", 'tests/engine.test.js'],
    ['標準エラー出力を、コンソールにふつうの行として出す（エラーの行にしない）', 'src/engine/interpreter.js', "      if (text) recorder.write(text, 'error');", '      if (text) recorder.write(text);', 'tests/adr-examples.test.js'],
    ['log の既定の出し先を標準出力にする', 'src/engine/builtins.js', "out: box(osFile(rt, 'os.Stderr'), pointerTo(OS_FILE)) })));", "out: box(osFile(rt, 'os.Stdout'), pointerTo(OS_FILE)) })));", 'tests/adr-examples.test.js'],
    ['log.Fatal が終了コード 0 で終わる', 'src/engine/builtins.js', "  if (m[1] === 'Fatal') throw new ExitSignal(1);", "  if (m[1] === 'Fatal') throw new ExitSignal(0);", 'tests/adr-examples.test.js'],
    ['log.Panic が panic しない（書くだけ）', 'src/engine/builtins.js', "  if (m[1] === 'Panic') throw ctx.textPanic(s);\n", '', 'tests/adr-examples.test.js'],
    ['log の日付と時刻が、仮の時計で進まない', 'src/engine/builtins.js', 'const { date, nanos } = clockParts(ctx.rt.sched?.now ?? 0);', 'const { date, nanos } = clockParts(0);', 'tests/adr-examples.test.js'],
    ['自分で書いた io.Writer を、黙って捨てる（まだ対応していませんと言わない）', 'src/engine/builtins.js', '  throw unsupportedWriter(ctx.loc);', '  return () => {};', 'tests/adr-examples.test.js'],
    // 台帳 XR-084（% x・'\''・インターフェース型への型アサーションの panic）
    ['% x の空白のフラグで、バイトの間を区切らない（6162）', 'src/engine/fmt.js', '      let h = f.space ? hex.map(b => pre + b).join(\' \') : (n > 0 ? pre : \'\') + hex.join(\'\');', '      let h = (n > 0 ? pre : \'\') + hex.join(\'\');', 'tests/engine.test.js'],
    ['文字列の %.2x の精度（バイトの数の上限）を見ない', 'src/engine/fmt.js', '      const n = f.prec !== undefined && f.prec >= 0 ? Math.min(f.prec, s.length) : s.length;', '      const n = s.length;', 'tests/engine.test.js'],
    ['文字列を 0 で埋めない（%05s が空白になる）', 'src/engine/fmt.js', '  if (!f.zero || f.minus || !f.width) return pad(s, f);', '  if (true) return pad(s, f);', 'tests/engine.test.js'],
    ['%#v の入れ子の nil のインターフェースに型を付けない（<nil>）', 'src/engine/fmt.js', '    if (f.sharpV && depth > 0 && declared) return ASCII(`${typeString(declared, true)}(nil)`);', '', 'tests/engine.test.js'],
    ['ルーンのリテラルを文字列の引用符で読む（\'\\\'\' が誤りになる）', 'src/engine/lexer.js', '  const r = unquote(`\'${body}\'`);', '  const r = unquote(`"${body}"`);', 'tests/engine.test.js'],
    ['エスケープの誤りの位置を、リテラルの先頭にする', 'src/engine/parse.js', 'this.pm.loc(n.from + r.at), r.error, { raw: true });\n        return this.node(\'Literal\', n.from, n.to, { kind: \'string\'', 'this.pm.loc(n.from), r.error, { raw: true });\n        return this.node(\'Literal\', n.from, n.to, { kind: \'string\'', 'tests/engine.test.js'],
    ['nil のインターフェース型への変換の panic に、元の型を書く（interface {} is nil）', 'src/engine/interpreter.js', '    if (isIface(t) && v === null) {', '    if (false) {', 'tests/engine.test.js'],
    ['インターフェース型への変換の panic に、足りないメソッドを書かない', 'src/engine/interpreter.js', '    } else if (isIface(t)) {\n      const miss', '    } else if (false) {\n      const miss', 'tests/engine.test.js'],
    ['%T の名前のないインターフェース型のメソッドを、名前の順に並べない', 'src/engine/types.js', '        const ms = [...t.methods].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));', '        const ms = [...t.methods];', 'tests/engine.test.js'],
    ['%T の名前のない構造体型を、空白なしで書く（struct{x int}）', 'src/engine/types.js', '      if (qualified) return t.fields.length ? `struct { ', '      if (false) return t.fields.length ? `struct { ', 'tests/engine.test.js'],
  ].map(([name, file, from, to, test]) => ({ name: `エンジン：${name}`, file, from, to, test })),
  // インタープリター単体（ADR-012）。CppVisualizer の「ライブラリ：」の写し
  ...[
    ['エラーメッセージの既定の言語を日本語にする（決定 3）', 'src/lib/go-interpreter.js', "lang = 'en' } = {}) {", "lang = 'ja' } = {}) {"],
    ['上限で止まったのを step-limit にしない（internal-error になる）', 'src/lib/go-interpreter.js', 'if (cause instanceof RangeError && MAX_STEPS_MESSAGE.test(cause.message)) {', 'if (false) {'],
    ['静的な検査の「まだ対応していません」を CompileError・SyntaxError にする（Unsupported と分けない。決定 3）', 'src/lib/go-interpreter.js', "const type = e.unsupported ? 'Unsupported' : e instanceof GoCompileError ? 'CompileError' : 'SyntaxError';", "const type = e instanceof GoCompileError ? 'CompileError' : 'SyntaxError';"],
    ['実行中の「まだ対応していません」を syntax-error にする（そこまでのトレースを返さない）', 'src/lib/go-interpreter.js', 'if (e.duringRun && e.unsupported) {', 'if (false) {'],
    ['デッドロックを RuntimeError にする（決定 3）', 'src/lib/go-interpreter.js', "    case 'deadlock': return 'Deadlock';\n", ''],
    ['panic の英語に panic: を残す（決定 4）', 'src/lib/go-interpreter.js', ".split('\\n')[0].replace(/^panic: /, '')", ".split('\\n')[0]"],
    ['利用者の panic の値を error.value に書かない（決定 3）', 'src/lib/go-interpreter.js', "    if (error.type === 'Panic') error.value = toJSON(cause.value);\n", ''],
    ['データ競合の候補に、見つけたイベントの位置を書かない', 'src/lib/go-interpreter.js', 'out.push({ ...raceJSON(r), atIndex: i })', 'out.push({ ...raceJSON(r), atIndex: 0 })'],
    ['types を env の名前に絞らない（まだ宣言していない変数の型が入る。決定 7）', 'src/lib/go-interpreter.js', '  for (const s of envs) for (const k of Object.keys(s)) if (table[k] !== undefined && !(k in out)) out[k] = table[k];\n  return out;', '  return table;'],
    ['break・continue の印を値として書く（unknown が出る）', 'src/lib/go-interpreter.js', '&& !isSignal(ev.value);', ';'],
    ['±2^53 の外の整数を JSON の数にする（桁が丸められる。決定 5）', 'src/lib/to-json.js', "case 'bigint': return { type: 'int', value: String(v) };", "case 'bigint': return Number(v);"],
    ['同じ箱の 2 度目を ref にしない（循環で止まらない。決定 5）', 'src/lib/to-json.js', "      if (done.has(id)) return { type: 'ref', id };\n", ''],
    ['正しくない UTF-8 の文字列を、置き換えの文字にして JS の文字列にする（決定 5）', 'src/lib/to-json.js', 'return utf8.decode(bytes);', 'return new TextDecoder().decode(bytes);'],
    ['repr で、利用者の String() の結果を使う（決定 6）', 'src/lib/to-json.js', 'const NO_METHODS = { callMethod: () => undefined };', "const NO_METHODS = { callMethod: () => 'String()' };"],
    ['配布物の先頭に、中に含めた部品のライセンスを書かない', 'scripts/build-lib.mjs', "    ...packages.map(p => ` *   ${p.name} (${p.license}) ${p.copyright}`),\n", ''],
    ['Release の後の共通コアのタグの変化を、出していない変更に数えない', 'scripts/lib/unreleased.mjs', "const coreChanged = coreAt(last) !== coreAt('HEAD');", 'const coreChanged = false;'],
  ].map(([name, file, from, to]) => ({ name: `ライブラリ：${name}`, file, from, to, test: 'tests/library.test.js' })),
  { name: "ループの hook：リポジトリの外のスクリプトを動かすのを止めない（LOOP-003）", file: '.claude/hooks/loop-guard.py',
    from: '            return f"リポジトリの外のスクリプト（{script}）を動かすこと"', to: '            pass', test: 'tests/loop.test.js' },
  { name: "ループの hook：外のスクリプトで cd をたどらない（LOOP-003）", file: '.claude/hooks/loop-guard.py',
    from: '            cwd = os.path.realpath(target if os.path.isabs(target) else os.path.join(cwd, target))', to: '            pass', test: 'tests/loop.test.js' },
  // 共有のリポジトリのブランチの push は、確かめたコミットを名指しする（Cpp-HAR-040 の写し。HAR-022）
  { name: 'hook：共有のリポジトリで、名指ししないブランチの push を止めない', file: '.claude/hooks/command-guard.py',
    from: '    if other_push and unpinned_branch_push(other_push[0], other_push[2]):', to: '    if False:', test: 'tests/harness.test.js' },
  { name: 'hook：共有のリポジトリで、行き先だけの push（今のブランチ）を名指しとみなす', file: '.claude/hooks/command-guard.py',
    from: '        return True       # 今のブランチを、その時の先頭まで出す', to: '        return False', test: 'tests/harness.test.js' },
  // 画面の作業ブランチのタグの前の印は、タグを作るときだけ求める（一覧を見るだけの形を止めない。HAR-023）
  { name: 'hook：タグの一覧の形（--sort・--contains など）も、タグを作る形とみなす', file: '.claude/hooks/commit-gate.py',
    from: '    if any(a.split("=")[0] in TAG_LIST_OPTS or (a.startswith("-n") and a[2:].isdigit()) for a in args):\n        return False\n', to: '', test: 'tests/harness.test.js' },
  { name: 'hook：タグの選択肢の値（-m のメッセージ）を、タグの名前とみなさない', file: '.claude/hooks/commit-gate.py',
    from: '        if a in TAG_VALUE_OPTS:\n            skip = True\n            continue\n', to: '', test: 'tests/harness.test.js' },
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
    from: "if ((prev.t === 'name' && (prev.v === 'true' || prev.v === 'false')) || (prev.t === 'string' && prev.v[0] === '`')) at.push({ p: prev.to, s: ';' });",
    to: "if (prev.t === 'string' && prev.v[0] === '`') at.push({ p: prev.to, s: ';' });", test: 'tests/oracle.test.js' },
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
  // スライスの元の配列をスタックに置く形（ADR-011）
  { name: 'エンジン：エスケープしないスライスでも、append でスタックの入れ物を使わない（cap が 1・2・4 に戻る）', file: 'src/engine/interpreter.js',
    from: '  if (node.stackBuf && rt.optimize && len === 0', to: '  if (false && node.stackBuf && rt.optimize && len === 0', test: 'tests/oracle.test.js' },
  { name: 'エンジン：スタックの入れ物を何度でも使う（ループの中の var a []int で毎回 cap 4）', file: 'src/engine/interpreter.js',
    from: ' && !rt.stackBufUsed.has(node)) {', to: ') {', test: 'tests/oracle.test.js' },
  { name: '判定：使い方を調べず、main のどのスライスもエスケープしないとする（fmt.Println(s) に渡しても cap 4）', file: 'src/engine/escape.js',
    from: '      if (inClosure || !okUse(n, parent, key, idx, gp)) bad.add(n.ref);', to: '      if (false) bad.add(n.ref);', test: 'tests/oracle.test.js' },
  { name: '判定：入れ物を、最初の append の場所でなく最後の場所に付ける', file: 'src/engine/escape.js',
    from: '    const first = appends.get(v)?.[0];', to: '    const first = appends.get(v)?.at(-1);', test: 'tests/oracle.test.js' },
  { name: '言語プロファイル：元の配列の見出しを、英語の画面でも日本語で書く', file: 'src/lang/go.js',
    from: "lang === 'en' ? ' (underlying array)' : '（元の配列）'", to: "'（元の配列）'", test: 'tests/value-model.test.js' },
  { name: '言語プロファイル：スタックに置いた元の配列を、フレームの中の箱として返さない', file: 'src/lang/go.js',
    from: '      if (isGoSlice(v) && v.array?.__g?.stack && !out.includes(v.array)) out.push(v.array);', to: '', test: 'tests/adr-examples.test.js' },
  { name: 'エンジン：for の := の変数を回ごとに新しくしない（Go 1.22 より前の動き）', file: 'src/engine/interpreter.js',
    from: "  const perIter = node.init?.type === 'VariableDeclaration';", to: '  const perIter = false;', test: 'tests/oracle.test.js' },
  { name: 'エンジン：文字列をバイトでなく文字で数える', file: 'src/engine/interpreter.js',
    from: "      if (isString(t)) return v.length;", to: "      if (isString(t)) return [...new TextDecoder().decode(Uint8Array.from(v, c => c.charCodeAt(0)))].length;", test: 'tests/oracle.test.js' },
  // 評価器の形（ADR-005）
  // 駆動役（drive・Trampoline。子の例外を親へ投げ直す）と、書き込みの追跡の TrackedMap は共通コアへ移した（JSInterpreter の ADR-019）。
  // 壊したときに見つけるのは共通コアのテスト（src/core/core.test.js）
  // スケジューラー（ADR-009 の 1）：本物の GOMAXPROCS=1 の順。同期のない順は本物でも変わるので（HAR-014）、規則は単体のテストが確かめる
  { name: 'エンジン：go 文のゴルーチンを次に動く席でなく自分の列の後ろに入れる（ADR-009）', file: 'src/engine/trampoline.js',
    from: '    this.recorder.addFlow?.(g);\n    this.#putNext(g);', to: '    this.recorder.addFlow?.(g);\n    this.local.push(g);', test: 'tests/engine.test.js' },
  // P7-003 のループの案（inbox 12-04）。同期で決まらない順は本物でも変わる（HAR-014）ので、見つけるのは単体のテスト
  { name: 'エンジン：runtime.Gosched() のゴルーチンを全体の列でなく自分の列に入れる（ADR-009）', file: 'src/engine/trampoline.js',
    from: "        g.state = 'runnable';\n        this.global.push(g);", to: "        g.state = 'runnable';\n        this.local.push(g);", test: 'tests/engine.test.js' },
  // 書き込みの追跡（共通コアの TrackingRecorder。評価器の noteHeapWrite()）：知らせ忘れると、外側のフレームが古い値のまま表示される
  { name: 'エンジン：添字への代入を、書き込みとして知らせない', file: 'src/engine/interpreter.js',
    from: 'else { noteHeapWrite(); arr[k] = v; }', to: 'else { arr[k] = v; }', test: 'tests/engine.test.js' },
  { name: 'エンジン：ポインタの先（要素・フィールド）への書き込みを知らせない', file: 'src/engine/values.js',
    from: '  noteHeapWrite();\n  if (isGoStruct(p.target))', to: '  if (isGoStruct(p.target))', test: 'tests/engine.test.js' },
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
  // わざと壊す確認そのものの選び方（HAR-017。Cpp-HAR-036、台帳 XR-034）。壊す場所の文字列は、この表の中に同じ並びで書かない
  // （表もこのファイルにあるので 2 か所になる。' + ' で分ける）
  ...[
    ['テストのファイルが変わっても流し直さない', 'scripts/mutation-check.mjs', 'for (const f of [m.file, ' + 'm.test]) if', 'for (const f of [m.file]) if', 'tests/harness.test.js'],
    ['コミットするテストのファイルに関わる通りを選ばない', 'scripts/mutation-check.mjs', '(f === m.file || ' + 'f === m.test ||', '(f === m.file ||', 'tests/harness.test.js'],
    ['前に通った鍵と比べず、新しい通りだけを流す', 'scripts/mutation-check.mjs', '&& keys[m.name] ' + '!== mutationKey(m, root));', '&& !(m.name in keys));', 'tests/harness.test.js'],
    ['見逃した通りの鍵を印に残す', 'scripts/mutation-check.mjs', ' && !drop.' + 'includes(n)));', '));', 'tests/harness.test.js'],
    ['コミットの前に通りの印を照らし合わせない', '.claude/hooks/commit-gate.py', 'r = mutation_status(files)\n            if not r.get("ok"):', 'r = mutation_status(files)\n            if False:', 'tests/harness.test.js'],
    ['全部を流してから 1 日たっても知らせない', '.claude/hooks/handoff-show.py', 'timedelta(days=1)', 'timedelta(days=7)', 'tests/harness.test.js'],
    // このリポジトリだけ：ループも、済んだ回のコミットに関わる通りの印を見る（commit-gate を通らない作り方でも、済みとみなさない）
    ['ループが、済んだ回のコミットに関わる通りの印を見ない', 'scripts/loop.mjs', "['mutation', " + "mutationOk(files)]", "['mutation', true]", 'tests/loop.test.js'],
    ['ループで全部の通りを流すのを止めない', '.claude/hooks/loop-guard.py', 'if "--all" in ' + 'args and', 'if False and', 'tests/loop.test.js'],
    // 一時的な作業ツリーの片付け（HAR-019。Cpp-HAR-037、台帳 XR-035）
    ['前の回が残した作業ツリーを片付けない', 'scripts/mutation-check.mjs', 'return m && !(m[1] && ' + 'alive(Number(m[1])));', 'return false;', 'tests/harness.test.js'],
    ['テストを止めるとき、node --test の親だけを止める', 'scripts/mutation-check.mjs', "try { process.kill(-p.pid, " + "'SIGKILL'); }", "try { process.kill(p.pid, 'SIGKILL'); }", 'tests/harness.test.js'],
  ].map(([name, file, from, to, test]) => ({ name: `わざと壊す確認：${name}`, file, from, to, test })),
  // 画面が JS のエンジンから読み込む名前を集める（HAR-018。Cpp-HAR-038 の追記）。壊す場所の文字列は ' + ' で分ける（上と同じわけ）
  { name: 'ビルド：JS のエンジンの代わりで、as の別名を名前と読む', file: 'scripts/build.mjs',
    from: "const name = part.trim()" + ".split(/\\s+as\\s+/)[0];", to: 'const name = part.trim().split(/\\s+/).pop();', test: 'tests/harness.test.js' },
  { name: 'ビルド：JS のエンジンの代わりで、入れ子のディレクトリを見ない', file: 'scripts/build.mjs',
    from: 'if (e.isDirectory()) ' + 'walk(join(d, e.name));', to: 'if (e.isDirectory()) continue;', test: 'tests/harness.test.js' },
];

// 表はテストからも読む（壊す場所がソースにあるかを、全体を流す前に確かめる。tests/harness.test.js。Cpp-HAR-031）
export { MUTATIONS };

// ── 通りごとの印（HAR-017。Cpp-HAR-036、台帳 XR-034） ──

const STAMP = () => join(stampDir(), 'mutation.json');
const contents = (root, f) => existsSync(join(root, f)) ? readFileSync(join(root, f)) : Buffer.from('\0absent\0');

/**
 * 文書（引継ぎ・マニュアル・ADR）は、文書のテストに読ませる材料として壊すだけなので、中身は鍵に入れない
 * （引継ぎはセッションごとに変わり、文書だけのコミットのたびに流すことになる。文書のテストは commit-gate.py がその場で流す。
 * 壊す場所が残っているかは tests/harness.test.js の Cpp-HAR-031 のテストが見る）
 */
export const isDoc = (f) => /^(docs\/|manual\/|CLAUDE\.md$|README(\.en)?\.md$)/.test(f);

/** 通りの鍵：壊し方（ファイル・壊す前後・テスト）と、壊すファイル・テストのファイルの中身のハッシュ */
export function mutationKey(m, root = ROOT) {
  const h = createHash('sha256').update(JSON.stringify([m.file, m.from, m.to, m.test])).update('\0');
  for (const f of [m.file, m.test]) if (!isDoc(f)) h.update(f).update('\0').update(contents(root, f)).update('\0');
  return h.digest('hex');
}

/**
 * 通りが、変えたファイルに関わるか（壊すファイル・テストのファイル。表そのものを変えたら、どれも関わる。文書は見ない）。
 * ループの起動スクリプト（scripts/loop.mjs）は、それを壊す通りの file なので、変えればその通りが関わる
 */
export function touches(m, files) {
  return files.some(f => !isDoc(f) && (f === m.file || f === m.test || f === 'scripts/mutation-check.mjs'));
}

/** まだ流していない（前に通ってから鍵が変わった）通り。files があれば、それに関わる通りだけ */
export function selectStale(list, keys, { files = null, root = ROOT } = {}) {
  return list.filter(m => (!files || touches(m, files)) && keys[m.name] !== mutationKey(m, root));
}

export function readMutationStamp() {
  try { return JSON.parse(readFileSync(STAMP(), 'utf8')); } catch { return { keys: {} }; }
}

/** 通った通りの鍵を印に足し、見逃した通り（drop）と表にない名前は消す。full なら、全部を流して見逃しがなかった日時も書く */
export function writeMutationStamp(passed, { full = false, drop = [], list = MUTATIONS } = {}) {
  const old = readMutationStamp();
  const names = new Set(list.map(m => m.name));
  const keys = Object.fromEntries(Object.entries({ ...old.keys, ...passed }).filter(([n]) => names.has(n) && !drop.includes(n)));
  const stamp = { name: 'mutation', at: new Date().toISOString(), fullAt: full ? new Date().toISOString() : old.fullAt ?? null, keys };
  mkdirSync(stampDir(), { recursive: true });
  writeFileSync(STAMP(), JSON.stringify(stamp, null, 2));
  return stamp;
}

// ── 一時的な作業ツリーの片付け（HAR-019。Cpp-HAR-037 を写した、台帳 XR-035） ──

/**
 * 前の回が残した一時的な作業ツリー・ディレクトリ。名前に作ったプロセスの番号を入れ、その番号のプロセスがもういない
 * （または番号のない古い名前の）ものを返す。SIGKILL で止められると exit の片付けが動かず残る
 * @param {string[]} dirs 候補（/tmp の gov-mutation-* と、git worktree list の作業ツリー）
 * @param {(pid: number) => boolean} alive
 */
export function staleMutationDirs(dirs, alive) {
  return [...new Set(dirs)].filter(dir => {
    const m = basename(dir).match(/^gov-mutation-(?:(\d+)-)?/);
    return m && !(m[1] && alive(Number(m[1])));
  });
}
const isAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

/** テストを自分のプロセスグループで動かす（止めるときに、node --test の子のテストのプロセスまで止めるため） */
export function spawnGroup(cmd, args, opts) {
  return spawn(cmd, args, { ...opts, detached: true });
}
/**
 * プロセスグループごと止める。node --test の親だけを止めると、子のテストのプロセスが動き続け、
 * 消した後の作業ツリーに本物の結果（tests/.cache/）を書いてディレクトリを作り直していた（CppVisualizer で /tmp に 4 つ残っていた）
 */
export function killGroup(p) {
  try { process.kill(-p.pid, 'SIGKILL'); } catch { try { p.kill('SIGKILL'); } catch { /* もう終わった */ } }
}

if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) main();

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--status') {
    // commit-gate.py・scripts/loop.mjs が使う：変えたファイル（引数）に関わる通りのうち、まだ流していないもの（引数がなければ全部の通りのうち）
    const files = args.length > 1 ? args.slice(1) : null;
    const stale = selectStale(MUTATIONS, readMutationStamp().keys ?? {}, { files });
    console.log(JSON.stringify({ ok: !stale.length, stale: stale.map(m => m.name) }));
    process.exit(stale.length ? 1 : 0);
  }
  const all = args.includes('--all');
  const deferAlone = args.includes('--defer-alone'), aloneOnly = args.includes('--alone');
  const only = args.filter(a => !['--all', '--defer-alone', '--alone'].includes(a));
  const isAlone = (m) => ALONE_TESTS.includes(m.test);
  const keysAtStart = new Map(MUTATIONS.map(m => [m.name, mutationKey(m)]));   // 確かめる中身（途中で変わった通りは印に書かない。HAR-004）
  const selected = all ? MUTATIONS
    : only.length ? MUTATIONS.filter(m => only.some(o => m.name.includes(o)))
    : selectStale(MUTATIONS, readMutationStamp().keys ?? {});
  const targets = selected.filter(m => deferAlone ? !isAlone(m) : aloneOnly ? isAlone(m) : true);
  if (deferAlone && targets.length < selected.length) console.log(`単独で流すテストを使う ${selected.length - targets.length} 通りは後回し（ほかの確認が終わったら npm run test:alone）`);
  if (!targets.length) {
    console.log(only.length ? '名前に合う通りがない' : `前に通ってから変わった通りはない（${MUTATIONS.length} 通り。全部を流すときは --all）`);
    process.exit(only.length ? 1 : 0);
  }
  if (!all && !only.length) console.log(`前に通ってから変わった ${targets.length} 通り（${MUTATIONS.length} 通りのうち）を流す（全部は --all）`);
  // 並べる数（HAR-009）：作業ツリーを 1 つずつ作り、それぞれで 1 通りずつ流す。1 つずつ順に流すと 72 通りで 11 分以上かかり、
  // ループの回の待ちのいちばん長い所だった。画面のテストは空いたポートを探し、本物の結果のキャッシュは作業ツリーごとなので、並べてもぶつからない
  const jobs = Math.max(1, Math.min(Number(process.env.GOVIS_MUTATION_JOBS) || Math.min(4, cpus().length), targets.length));

  // 一時的な作業ツリー：HEAD に、今の作業中の変更（追跡中・未追跡）を重ねる
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' });
  const overlay = overlayFiles(ROOT);
  const dirs = [];
  // 前の回が SIGKILL で止められて残した作業ツリー・ディレクトリを片付ける（HAR-019。Cpp-HAR-037）
  const listed = [...git('worktree', 'list', '--porcelain').matchAll(/^worktree (.+)$/gm)].map(m => m[1]);
  const inTmp = readdirSync(tmpdir()).filter(n => n.startsWith('gov-mutation-')).map(n => join(tmpdir(), n));
  for (const dir of staleMutationDirs([...listed, ...inTmp], isAlive)) {
    try { git('worktree', 'remove', '--force', dir); } catch { rmSync(dir, { recursive: true, force: true }); }
  }
  git('worktree', 'prune');
  process.on('exit', () => {
    for (const p of running) killGroup(p);
    for (const dir of dirs) { try { git('worktree', 'remove', '--force', dir); } catch { rmSync(dir, { recursive: true, force: true }); } }
  });
  // 止められたときも片付ける（止めた後に一時的な作業ツリーが 4 つ残った。HAR-009）
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(130));
  const running = new Set();
  for (let w = 0; w < jobs; w++) {
    const dir = mkdtempSync(join(tmpdir(), `gov-mutation-${process.pid}-`));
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
      const p = spawnGroup('node', ['--test', test], { cwd: dir, stdio: 'ignore' });
      running.add(p);
      const timer = setTimeout(() => killGroup(p), 600_000);
      p.on('close', (code, signal) => { clearTimeout(timer); running.delete(p); res(signal === 'SIGKILL' ? 'timeout' : code === 0); });
    });
  }
  /** 仕事の列を、作業ツリーの数だけ並べて片付ける（作業ツリーごとに 1 つずつ）。単独で流すテストの仕事は、ほかが終わってから 1 つずつ（HAR-025） */
  async function pool(items, testOf, work) {
    const queue = items.filter(x => !ALONE_TESTS.includes(testOf(x)));
    await Promise.all(dirs.map(async (dir) => { while (queue.length) await work(dir, queue.shift()); }));
    for (const x of items.filter(x => ALONE_TESTS.includes(testOf(x)))) await work(dirs[0], x);
  }

  // 壊す前に、使うテストがすべて通ることを確かめる（もともと失敗していたら、見つけたことにならない）
  const broken = [];
  await pool([...new Set(targets.map(m => m.test))], t => t, async (dir, t) => { if (await passes(dir, t) !== true) broken.push(t); });
  if (broken.length) { console.log(`✗ 壊す前から ${broken.join('・')} が失敗している（先に直す）`); process.exit(1); }

  let missed = 0;
  const passed = {}, failed = [];
  await pool(targets, m => m.test, async (dir, m) => {
    const p = join(dir, m.file);
    const orig = m.from === null ? null : readFileSync(p, 'utf8');
    if (orig !== null && orig.split(m.from).length !== 2) {
      console.log(`? ${m.name}：壊す場所が見つからない（${m.file}。ソースが変わったら、ここを直す）`);
      missed++;
      failed.push(m.name);
      return;
    }
    writeFileSync(p, orig === null ? m.to : orig.replace(m.from, m.to));
    const r = await passes(dir, m.test);
    const caught = r === false;
    if (orig === null) rmSync(p); else writeFileSync(p, orig);
    console.log(`${caught ? '✓' : '✗'} ${m.name}${caught ? '' : r === 'timeout' ? `：${m.test} が 10 分で終わらない（時間切れ。テストの書き方を直す。HAR-002）` : `：${m.test} が見逃した`}`);
    if (!caught) { missed++; failed.push(m.name); }
    else if (mutationKey(m) === keysAtStart.get(m.name)) passed[m.name] = keysAtStart.get(m.name);
  });
  console.log(missed ? `\n${targets.length} 通りのうち ${missed} 通りを見逃した（テストを直す）` : `\n${targets.length} 通りすべてを、テストが見つけた（${jobs} つ並べて流した）`);
  // 見つけた通りの鍵を印に書く（コミットの前に、hook がコミットするファイルに関わる通りを照らし合わせる）
  const full = all && targets.length === MUTATIONS.length;   // 後回しにした通りがあれば、全部を流したことにしない
  const changed = targets.filter(m => keysAtStart.get(m.name) !== mutationKey(m)).length;
  writeMutationStamp(passed, { full: full && !missed && !changed, drop: failed });
  console.log(`印を書いた（.harness/mutation.json。${Object.keys(passed).length} 通り${full && !missed && !changed ? '。全部の通りを流した日時も' : ''}）`);
  if (changed) console.log(`確かめている途中で ${changed} 通りのファイルが変わったので、その通りは印に書かない（もう一度流す）`);
  process.exit(missed ? 1 : 0);
}
