#!/usr/bin/env python3
"""ループの間だけ働く PreToolUse フック（段階 L。docs/loops/README.md の 7 節）。

scripts/loop.mjs が、環境変数 GOVIS_LOOP=1 を付けて claude -p を呼ぶ。そのときだけ、次を止める（人とのセッションでは何もしない）。
ループは人の見ていない間に動くので、ループに許さないことを、指示の文章ではなく仕組みで止める。

- 止める（deny）:
    git push・git tag（一覧を見るのは通す）・git remote・git config・gh・入れ子の claude
        … push・公開は人の許可が要る。-p では ask（.claude/settings.json）を人に尋ねられない
    このリポジトリとセッションの一時ディレクトリ（/tmp/claude-*）の外への書き込み（Edit・Write と、Bash のリダイレクト・cp・mv・rm・sed -i・git の書き換えなど）
        … 兄弟のリポジトリ・作業ブランチ・台帳は、人とのセッションで変える（台帳に回したいことは docs/loops/inbox.md）
    ハーネスとループ自身の変更（GUARDED）… ループは自分を縛る仕組みを変えられない
    確かめ用の印のコマンド（GOVIS_LOOP_PROBE）… scripts/loop.mjs が起動の前に、このフックが効くことを確かめる
    確認（npm test・coverage:check・test:dom・mutation:check）を run_in_background で流すこと（LOOP-001）
        … 終わりの知らせを待つ間に、知らせが来たと思い込んで、まだ動いている確認のログを読んだ（0027・0078）。前景で終わりまで待たせる
    リポジトリの外のスクリプトを動かすこと（node・python3・bash などに渡す、または直接動かす。cd でたどる。LOOP-003。台帳 XR-041）
        … 外のスクリプトが自分で書き込むと、文面からは書き込む先が読めない（JSInterpreter の LOOP-002：台帳の index.mjs は知らない引数でも一覧を作り直した）
    わざと壊す確認（mutation）の全部の通り（--all）… 全部は高々 1 日 1 回、人の手で流す。ループは変わった通りだけ（HAR-017。Cpp-HAR-036、台帳 XR-034）

Bash のコマンドの読み方は protect-production.py の bash_target を使う（守る範囲だけを差し替える）。
入力（標準入力の JSON）: { tool_name, tool_input: { command | file_path | notebook_path }, cwd }
"""
import importlib.util
import json
import os
import re
import shlex
import sys

PROBE = "GOVIS_LOOP_PROBE"
# ループが変えてはいけないもの（このリポジトリの中。末尾の / はディレクトリ）
GUARDED = (".claude/", ".github/", ".harness/", ".git/", "scripts/loop.mjs", "docs/loops/README.md", "docs/loops/prompt.md",
           "tests/loop.test.js", "tests/harness.test.js", "tests/manual.test.js", "scripts/coverage-check.mjs", "scripts/capture-dom.mjs",
           "scripts/mutation-check.mjs", "scripts/harness-stamp.mjs", "scripts/test.mjs", "scripts/lib/alone-tests.mjs")
# 書いてよい一時の場所：セッションの一時ディレクトリ（/tmp/claude-*）だけ。/tmp の全体にすると、/tmp の下の作業ツリー
# （わざと壊す確認）から見た兄弟のリポジトリ（/tmp/JSVisualizer-multilang）まで通してしまう
TMP_OK = ("/tmp/claude-", "/dev/null")


def repo_root():
    here = os.path.dirname(os.path.abspath(__file__))
    return os.path.realpath(os.path.join(here, "..", ".."))


def load_protect():
    here = os.path.dirname(os.path.abspath(__file__))
    spec = importlib.util.spec_from_file_location("protect_production", os.path.join(here, "protect-production.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def guarded_of_path(path, cwd):
    """ループが書いてはいけない場所なら、その説明（よければ None）"""
    if not path:
        return None
    p = os.path.realpath(path if os.path.isabs(path) else os.path.join(cwd, path))
    root = repo_root()
    if p == root or p.startswith(root + os.sep):
        rel = os.path.relpath(p, root)
        for g in GUARDED:
            if (g.endswith("/") and (rel + "/").startswith(g)) or rel == g:
                return f"ハーネス・ループの仕組み（{g}）"
        return None
    if any(p == t.rstrip("/") or p.startswith(t) for t in TMP_OK):
        return None
    return f"このリポジトリの外（{p}）"


def command_words(command):
    for seg in load_protect().split_segments(command):   # 引用符の中では区切らない（HAR-010）
        try:
            words = shlex.split(seg)
        except ValueError:
            continue
        while words and re.match(r"^[A-Za-z_][A-Za-z0-9_]*=", words[0]):
            words = words[1:]
        if words:
            yield words


# スクリプトを動かすもの（最初の引数でないファイルの名前が、動かすスクリプト）
RUNNERS = ("node", "python", "python3", "bash", "sh", "zsh", "deno", "bun", "tsx", "perl", "ruby")


def outside(path, cwd):
    """リポジトリとセッションの一時ディレクトリ（ループが自分で書いたスクリプト）の外のパスか"""
    full = path if os.path.isabs(path) else os.path.join(cwd, path)
    root = repo_root()
    # リンクはたどらずにも見る（わざと壊す確認の作業ツリーの node_modules は、元のリポジトリへのリンク）
    for p in (os.path.realpath(full), os.path.normpath(full)):
        if p == root or p.startswith(root + os.sep) or any(p.startswith(t) for t in TMP_OK):
            return False
    return True


def outside_script(words, cwd):
    """リポジトリの外のスクリプトを動かすなら、そのパス（LOOP-003）"""
    cmd, args = os.path.basename(words[0]), words[1:]
    if "/" in words[0] and cmd not in RUNNERS:
        return words[0] if outside(words[0], cwd) else None
    if cmd not in RUNNERS:
        return None
    for a in args:
        if a in ("-e", "-c", "--eval", "-p", "--print", "-m"):
            return None   # 文面の中のコード・モジュール（止めきれないもの。docs/loops/README.md の 7 節）
        if a.startswith("-"):
            continue
        return a if outside(a, cwd) else None
    return None


def forbidden_command(command, cwd=None):
    """ループに許さないコマンドなら、その説明"""
    if PROBE in command:
        return f"確かめ用の印（{PROBE}）"
    cwd = cwd or repo_root()
    for words in command_words(command):
        cmd, args = os.path.basename(words[0]), words[1:]
        if cmd == "cd":
            target = args[0] if args else os.path.expanduser("~")
            cwd = os.path.realpath(target if os.path.isabs(target) else os.path.join(cwd, target))
            continue
        script = outside_script(words, cwd)
        if script:
            return f"リポジトリの外のスクリプト（{script}）を動かすこと"
        if cmd in ("gh", "claude"):
            return f"{cmd} の実行"
        if "--all" in args and ("mutation:check" in args or any(a.endswith("mutation-check.mjs") for a in args)):
            return ("わざと壊す確認（mutation）の全部の通り（--all。高々 1 日 1 回、人の手で流す。"
                    "ループでは npm run mutation:check で、変わった通りだけを流す。HAR-017）")
        if cmd == "git":
            i = 0
            while i < len(args) and args[i].startswith("-"):
                i += 2 if args[i] in ("-C", "--git-dir", "--work-tree", "-c") else 1
            sub = args[i] if i < len(args) else ""
            rest = args[i + 1:]
            if sub in ("push", "remote", "config"):
                return f"git {sub}"
            if sub == "tag" and not (not rest or rest[0] in ("-l", "--list", "-v", "--verify", "-n")
                                     or rest[0].startswith("--contains") or rest[0].startswith("--points-at")):
                return "git tag（タグを付ける）"
    return None


# 確認のコマンド（前景で流す。mutation:check は変わった通りだけだが、テストのファイルを変えるとそれを使う通りがすべて流れ、
# 時間が読めないので、coverage:check・test:dom とは別の呼び出しにする。LOOP-001・HAR-017）
CHECKS = re.compile(r"\bnpm\s+(?:run\s+(?:coverage:check|test:dom|mutation:check|test)|test)\b|scripts/(?:coverage-check|capture-dom|mutation-check|test)\.mjs")
BACKGROUND_REASON = ("ループの間は、確認（npm test・coverage:check・test:dom・mutation:check）を run_in_background で流すのを止めています"
                     "（LOOP-001：知らせを待つ間に、知らせが来たと思い込む失敗が 2 回あった）。同じコマンドを、run_in_background なしで、"
                     "timeout 600000 を付けて前景で流し、終わりまで待ってください（coverage:check -- --defer-alone と test:dom は & と wait で同時に 1 回、終わってから npm run test:alone、mutation:check は別の 1 回に分ける。mutation:check は変わった通りだけを流すが、通りの数で時間が変わる）。"
                     ".claude/hooks/loop-guard.py")


def deny(reason):
    print(json.dumps({"hookSpecificOutput": {
        "hookEventName": "PreToolUse",
        "permissionDecision": "deny",
        "permissionDecisionReason": reason}}, ensure_ascii=False))


REASON = ("ループの間は、{what}を止めています（docs/loops/README.md の 7 節。.claude/hooks/loop-guard.py）。"
          "人の判断が要るなら、docs/loops/inbox.md に理由を書き、引継ぎにも書いて終わってください。")


def main():
    if os.environ.get("GOVIS_LOOP") != "1":
        return
    data = json.load(sys.stdin)
    tool = data.get("tool_name", "")
    inp = data.get("tool_input") or {}
    cwd = data.get("cwd") or os.getcwd()
    if tool in ("Edit", "Write", "MultiEdit", "NotebookEdit"):
        what = guarded_of_path(inp.get("file_path") or inp.get("notebook_path"), cwd)
        if what:
            deny(REASON.format(what=f"{what}への書き込み"))
        return
    if tool != "Bash":
        return
    command = inp.get("command", "")
    if inp.get("run_in_background") and CHECKS.search(command):
        deny(BACKGROUND_REASON)
        return
    what = forbidden_command(command, cwd)
    if not what:
        protect = load_protect()
        protect.protected_of_path = guarded_of_path   # 書き込む先の読み方はそのまま、守る範囲だけを差し替える
        target = protect.bash_target(command, cwd)
        if target:
            what = f"{target}への書き込み"
    if what:
        deny(REASON.format(what=what))


if __name__ == "__main__":
    main()
