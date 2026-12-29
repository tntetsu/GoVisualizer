# GoVisualizer

<!-- 反映済み: ADR-016 -->

> 🚀 **[Live Demo](https://tntetsu.github.io/GoVisualizer/)** — hosted on GitHub Pages

> [日本語の README](README.md)

> 📖 **User manual: [manual/manual.en.html](manual/manual.en.html)** — also opened by the “?” button at the top right of the app

A web application for programming education that visualizes, step by step, how a Go program runs. It uses the same screen and the same **12 visualization views** as [JSVisualizer](https://github.com/tntetsu/JSVisualizer) (JavaScript), [PyVisualizer](https://github.com/tntetsu/PyVisualizer) (Python), [JavaVisualizer](https://github.com/tntetsu/JavaVisualizer) (Java) and [CppVisualizer](https://github.com/tntetsu/CppVisualizer) (C/C++), and lets you step through Go programs by expression, statement and function call.

![GoVisualizer running a program](manual/en/screen-run.png)

Just open it in a browser (no Go installation needed). All code runs inside your browser and is never sent to a server.

It comes with 34 sample programs (counterparts of the 21 JSVisualizer samples, plus Go-specific ones). See the [development plan](docs/development-plan.md) (in Japanese) for the project status.

---

## Features

### Slices and pointers as memory diagrams

Slices are where Go beginners stumble most. The Memory view draws a slice as **three cells, `len`, `cap` and `ptr`**, with an arrow from `ptr` to an element of the underlying array and a band showing the range the slice uses. You can see that after `s := arr[1:3]`, `s[0] = 20` changes `arr`; that `append` keeps sharing the same array while there is capacity; and that it moves to a new array, ending the sharing, when capacity runs out (ADR-006). For a slice in `main` that does not leave the function, the underlying array is drawn on the stack (inside the `main` frame) and the capacity after the first `append` matches real Go 1.25 and later (ADR-011).

| Pointers (`swap`) | Slices (`arr[1:3]` and `append`) | Linked list (`&Node{…}`) |
|---|---|---|
| ![a and b in swap point to x and y in main](manual/en/view-memory.png) | ![ptr of slice s points to element 1 of arr](manual/en/view-memory-slice.png) | ![Node boxes linked by Next from head](manual/en/view-memory-heap.png) |

### An interpreter written for Go, checked against real go and Delve

Programs run on a built-in Go interpreter written in JavaScript. It behaves like real Go: 64-bit `int`, sized integer types and overflow, zero values, how `float64` is printed, strings as byte sequences (`len("あ")` is 3; `for range` yields runes), `map`s, structs, methods, interfaces, `defer` / `panic` / `recover` and `error`.

Correctness is checked by running the same programs with real `go run` and comparing. Not only the output and exit status are compared, but also **the sequence of variable states read line by line with Delve** (see [Tests](#tests)).

### Errors

Syntax and compile errors (in Go, unused variables and `import`s are errors too) are explained for beginners in Japanese, and shown with the same wording as real `go build` / `go run` in English. Runtime panics use the same wording as real Go.

### Stepping and views

Stepping (four granularities — expression, human, statement, function — forward and back) and the 12 views (Variable, Exec Trace, Call Stack, Lifetime, Memory, Expr, Subst, Control Flow, Heatmap, Call Tree, Arrays, Objects) are shared with JSVisualizer. See the [manual](manual/manual.en.html) for details.

## Supported Go

Basic types (all integer types, `float64`, `string`, `rune`, `byte`, `bool`), `:=`, `var`, `const` (`iota`), `if`, `for` (including range `for`), `switch` (including type switches), arrays and slices (`append`, `copy`, `s[i:j]`), `map`s, structs and methods (value and pointer receivers, embedding), pointers, interfaces (including embedding), function values and closures, multiple return values and `error`, `defer` / `panic` / `recover`, `init`, generics (functions and types with type parameters; constraints `any`, `comparable`, `cmp.Ordered` and unions; the Call Stack shows names like `Max[int]`; ADR-007), goroutines and channels (`go`, buffered and unbuffered `chan`, send and receive, `close`, `range`, `select`; goroutines run one at a time in the same order as real Go with `GOMAXPROCS=1`, a deadlock is reported when all are waiting, and possible data races are recorded; ADR-009), iterators (ranging over functions; the loop body runs in a frame named `main-range1`, as in real Go; ADR-010).

Standard library: `fmt` (`Println`, `Printf`, `Sprintf`, `Errorf`, `Fprintln`, `Scan`, …), `strings` (including `Builder`), `strconv`, `sort`, `errors` (`Is`, `As`, `Unwrap`, `Join`), `bufio` (`Scanner`, `Reader`), `os` and `io` (standard input, `os.Stdout`, `os.Stderr`, `io.EOF`, `io.Writer`), `log` (`Println`, `Printf`, `Fatal`, `Panic`, `SetFlags`, `SetPrefix`, `log.New`, …; standard error appears in the console as red lines; dates and times come from a simulated clock), `math`, `unicode`, `cmp`, `slices` (`Sort`, `SortFunc`, `Contains`, `Index`, `Max`, `Min`, `Reverse`, `Equal`, `Clone`, `BinarySearch`, `IndexFunc`, `ContainsFunc`, `Insert`, `Delete`, `DeleteFunc`, `Compact`, `Concat`, `MaxFunc`, `MinFunc`, `All`, `Values`, `Backward`, `Collect`, `Sorted`, `AppendSeq`), `maps` (`Keys`, `Values`, `All`, `Collect`, `Insert`, `Clone`, `Copy`, `DeleteFunc`, `Equal`), `iter` (`Seq`, `Seq2`, `Pull`, `Pull2`), `sync` (`WaitGroup`, `Mutex`), `time` (`Sleep`, `After`; a simulated clock), `runtime` (`Gosched`, `NumGoroutine`), `container/heap` (`Init`, `Push`, `Pop`, `Remove`, `Fix`), `container/list` (doubly linked lists; the memory view draws the elements as a ring of `next` and `prev` arrows), `math/rand` and `math/rand/v2` (with a seed such as `rand.New(rand.NewSource(42))` or `rand.New(rand.NewPCG(1, 2))`, the same random sequence as Go; `Intn`, `IntN`, `N`, `Float64`, `Perm`, `Shuffle`, …).

Not yet supported: clock time such as `time.Now`, `sync.RWMutex`, `sync.Once`, `context`, using a generic function with two or more type arguments as a value (`f := Pair[string, int]`; with one, `f := Max[int]` works).

## Using it as a library (go-interpreter)

The same engine as the site is also shipped as a standalone Go interpreter (0.x; the trace format may change). It runs Go in the browser alone and returns the execution (the trace) at the level of each expression evaluation, so you can build it into your own visualizations, automatic grading, or analysis of learning logs. Panics and deadlocks come back as typed errors, and each event records which goroutine it belongs to.

```js
import { run, createDebugger, toJSON } from 'https://tntetsu.github.io/GoVisualizer/lib/go-interpreter-0.1.1.js';

const result = run(`package main

import "fmt"

func main() {
	a := []int{1, 2, 3}
	s := a[1:]
	fmt.Println(s[2])
}`);
result.status;   // 'runtime-error' (program errors are not thrown; you get a status and an error)
result.error;    // { type: 'RuntimeError:index', message: 'runtime error: index out of range [2] with length 2', line: 8, column: 14 }
result.trace;    // an array of events (start and end of each expression and statement, with a copy of the variables)

const dbg = createDebugger(result);   // stepping in the same "human" steps as the site
```

There is also a Node CLI (`node go-interpreter-cli-0.1.1.mjs main.go --trace out.json`). The API, trace format, goroutines, value JSON shapes (a slice points to the box of its underlying array), what is not handled (Known Limitations) and versioning are in [docs/library.en.md](docs/library.en.md); a minimal example is [lib/example.html](lib/example.html).

## Running locally

The shared core (the `feature/interp-core` branch of JSInterpreter) and the screen (the `feature/multilang` branch of JSVisualizer) must be checked out in sibling directories.

```bash
git -C ../JSInterpreter worktree add ../JSInterpreter-core feature/interp-core
git -C ../JSVisualizer worktree add ../JSVisualizer-multilang feature/multilang
npm install
node scripts/build.mjs --serve   # http://127.0.0.1:8129/
npm run doctor                   # check the development environment (go, dlv, sibling worktrees, Chromium, hooks)
```

## Tests

```bash
npm test                 # needs Node 22+, go (1.27+) and dlv
npm run coverage:check   # the same tests with line coverage of src/; lists lines not covered without a reason (tests/coverage-allowlist.json)
npm run test:dom         # screen regression: compares every sample × every tab between the last commit and the working tree
npm run mutation:check   # mutation check: deliberately breaks the engine and harness and checks that the tests notice (hand-picked mutations)
```

| Test | What it checks |
|---|---|
| `tests/oracle.test.js` | Output and exit status against real `go run` (output that depends on `map` order is not compared) |
| `tests/line-state.test.js` | The sequence of variable states against real Go stepped with Delve (`tests/tools/dlv-states.js`) |
| `tests/compile-errors.test.js` | The first line of syntax and compile errors against the real wording |
| `tests/precedence.test.js` | Many random expressions against real Go (operator precedence) |
| `tests/engine.test.js`, `tests/parse.test.js` | Unit tests of the engine and parser (including stopping with “not supported yet”) |
| `tests/messages-en.test.js` | No Japanese left in English error messages |
| `tests/adr-examples.test.js`, `tests/value-model.test.js` | User-visible examples of design decisions (ADRs) and how values are shown on screen |
| `tests/library.test.js` | Imports the standalone interpreter in Node and in a browser and checks the promised API, value JSON shapes, the CLI and the Known Limitations examples |
| `tests/ui-memory.test.js`, `tests/ui-flows.test.js`, `tests/ui-deep-recursion.test.js`, `tests/manual.test.js` | Slices and arrows, goroutine flows on screen (in a browser), deep recursion, images and links of the manual |
| `tests/harness.test.js`, `tests/docs.test.js`, `tests/loop.test.js` | The harness (hooks, CI), documents, and the loop launcher |

## How it is built

Design decisions and changes to the shared foundation are made in sessions with a person; filling in the decided scope is done by a **loop** (`scripts/loop.mjs`, which calls `claude -p` once per item of the progress file [docs/progress.md](docs/progress.md)). Each run is recorded in [docs/loops/runs/](docs/loops/runs/); the loop is specified in [docs/loops/README.md](docs/loops/README.md) (in Japanese).

## License

[MIT](LICENSE)
