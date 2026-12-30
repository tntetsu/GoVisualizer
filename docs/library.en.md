# go-interpreter: a standalone Go interpreter (library and CLI)

> [日本語](library.md)

The GoVisualizer engine, packaged on its own as a "Go interpreter" ([ADR-012](adr/ADR-012-interpreter-library.md), in Japanese). It runs Go programs **in the browser alone** and returns the execution (the trace) **one expression evaluation at a time**, so you can build it into your own visualizations, automated grading, or learning-log analysis.

- **Goroutines and channels in a fixed order**: it follows the rules of the real scheduler with `GOMAXPROCS=1`, so the same program always gives the same trace. You can see which goroutine each event belongs to (`flow`), what every goroutine is waiting for (`flows`), which send a received value came from (`comm`), possible data races (`races`), and deadlocks (`Deadlock`)
- **Slice sharing as boxes and arrows**: a slice is written as a reference to the box of its underlying array (`len`, `cap`, `offset`), and box numbers stay the same for the whole run. You can tell whether `append` shared the array or made a new one
- It is the same engine as the GoVisualizer screen (tested against the real `go run` for output and exit behavior, and against Delve for the sequence of variable changes). English error messages are the same text as `go build` and `go run`
- **In 0.x versions the trace format may change.** To reproduce results in research, use a URL with a fixed version

## Usage

### Browser

One ES module with no other dependencies (the shared core and `@lezer/go` are bundled in).

```html
<script type="module">
  import { run, createDebugger, toJSON } from 'https://tntetsu.github.io/GoVisualizer/lib/go-interpreter-0.1.7.js';

  const result = run(`package main

import "fmt"

func main() {
	x := 1 + 2*3
	fmt.Println(x)
}`);
  console.log(result.status);        // 'ok'
  console.log(result.output);        // ['7']
  console.log(result.exitCode);      // 0
  console.log(result.trace.length);  // number of evaluation events
</script>
```

| URL | Contents |
|---|---|
| `https://tntetsu.github.io/GoVisualizer/lib/go-interpreter-X.Y.Z.js` | That version (never changes; use this for research) |
| `https://tntetsu.github.io/GoVisualizer/lib/go-interpreter.js` | The latest released version (changes when a new version is released) |
| `https://tntetsu.github.io/GoVisualizer/lib/example.html` | A minimal example (runs a program and lists the trace with a goroutine column; one HTML file) |

### Node

Download `go-interpreter-X.Y.Z.js` from the [GitHub Releases](https://github.com/tntetsu/GoVisualizer/releases) (tag `go-interpreter-vX.Y.Z`) and import it (not on npm yet; Node 22 or later).

```js
import { run } from './go-interpreter-0.1.7.js';
const { status, output, error } = run(source, { stdin: '3 4\n' });
```

### CLI

`go-interpreter-cli-X.Y.Z.mjs` in the Release (one file with the library bundled in).

```bash
node go-interpreter-cli-0.1.7.mjs main.go                    # print the output
node go-interpreter-cli-0.1.7.mjs main.go input.txt          # fmt.Scan reads input.txt (same as --stdin input.txt)
node go-interpreter-cli-0.1.7.mjs main.go --trace out.json   # write the trace as JSON (the traceToJSON format)
```

| Option | Meaning |
|---|---|
| `--stdin FILE` | Input file read by `fmt.Scan` and `bufio` (same as the second argument) |
| `--lang en\|ja` | Language of error messages (default `en`) |
| `--max-steps N` | Maximum number of recorded events (default 2,000,000) |
| `--trace FILE` | Write `{ version, status, output, stderr, error, exitCode, races, trace }` as JSON |
| `--no-env` | With `--trace`, leave out the variables (`env`) and types (`types`) of each event |
| `--no-flows` | With `--trace`, leave out the goroutine snapshot (`flows`) of each event |
| `--version` | Print the version |

Without an input file, `main.stdin` is read if it exists. The program's output goes to standard output; what the program writes to standard error (`log`, `fmt.Fprintln(os.Stderr, …)`, `print`/`println`), errors and the event count go to standard error. English errors look like the real tools (`./main.go:4:2: declared and not used: x` for syntax and compile errors, `panic: runtime error: index out of range [5] with length 3` for panics). The exit code is the program's own when it finishes normally (0 or the argument of `os.Exit`), 2 for a panic or deadlock (the same as a real program), 1 for syntax/compile errors and the step limit, and 2 for usage errors. Inside the repository, `node scripts/run.mjs` is the same tool.

## API

Only the following exports are promised. The engine's internals (the internal value representation, the AST) are not.

| Export | Description |
|---|---|
| `run(source, options?)` | Runs the program and returns the result. **Does not throw for errors in the program (syntax, compile, panic, deadlock)** |
| `createDebugger(result)` | Creates a stepping tool from a `run` result (also from a trace that stopped with an error) |
| `toJSON(value)` | Converts a trace value into a fixed JSON-ready shape (see "Value JSON shape") |
| `repr(value)` | The value as Go's `%v` writes it (`[1 2 3]`, `map[a:1]`, `{1 2}`, `&{1 2}`, `<nil>`). Never calls user code (`String()`, `Error()`) |
| `typeName(value)` | The value's type name (`[]int`, `map[string]int`, `*Point`, the dynamic type inside an interface). `null` for numbers, strings, bools and nil, whose type the value alone does not tell |
| `traceToJSON(trace, options?)` | Converts the whole trace into a JSON-ready form (for storing learning logs) |
| `VERSION` | The version (`'0.1.5'`) |
| `BUILD` | Build information `{ version, core, coreCommit, commit, source }` (the shared core's tag and commit, the GoVisualizer commit) |

### run(source, options?)

`source` is the contents of one file. It needs `package main` and `func main()`. Only standard packages can be imported (no `go.mod`, own packages or multiple files). Command-line arguments (`os.Args`) cannot be passed. Optimization is as in `go run` (whether a slice's underlying array is kept on the stack; [ADR-011](adr/ADR-011-stack-backing-store.md)).

| Option | Default | Meaning |
|---|---|---|
| `maxSteps` | 100,000 | Maximum number of recorded events (when it stops, the trace is near the limit, sometimes slightly over). Beyond it the run stops with `status: 'step-limit'` (protection against infinite loops) |
| `stdin` | `''` | Text read by `fmt.Scan`, `bufio.Scanner` and `bufio.Reader`. What is read does not appear in the output (as when piping standard input into the real program) |
| `lang` | `'en'` | Language of error messages: `'en'` is the same text as `go build`/`go run`, `'ja'` is a beginner-friendly Japanese explanation |

The result `{ status, source, trace, output, consoleLogs, error, exitCode, stderr, races }`:

| Field | Description |
|---|---|
| `status` | `'ok'`, `'syntax-error'` (syntax errors, compile errors, syntax and packages not supported yet), `'runtime-error'` (panics, deadlocks, …), `'step-limit'`, `'internal-error'` (an engine bug; please report it) |
| `trace` | Array of events (see "Trace format"). On errors, the events up to the stop. Empty for `syntax-error` |
| `output` | Lines of standard output (bytes read as UTF-8 and split at newlines; a last line without a newline is still a line) |
| `consoleLogs` | Output fragments `{ atIndex, level, text, eol }`. `level` is `'log'` for standard output and `'error'` for standard error (since 0.1.6; in the order written). `atIndex` is the position of the event that printed |
| `error` | `null`, or `{ type, message, line, column }` (table below). Only for `panic(v)` it also has `value` (the `toJSON` of the value given to `panic`). `message` is the text without the kind and line (the wording may change between versions) |
| `exitCode` | 0 when the program finishes normally, or the argument of `os.Exit` (0–255). `null` when it stopped with an error |
| `stderr` | Lines written to standard error (`log`, `fmt.Fprint*(os.Stderr, …)`, `os.Stderr.Write*`, `print`/`println`; panic messages are not included) |
| `races` | Possible data races `[{ variable, write, loc, flow, prev: { write, loc, flow }, atIndex }]` (see "Goroutines") |

| What happened | `status` | `error.type` | `error.message` (`'en'`) |
|---|---|---|---|
| Syntax error | `syntax-error` | `'SyntaxError'` | go's text (`syntax error: unexpected newline, expected { after if clause`) |
| Syntax or package not supported yet | `syntax-error` | `'Unsupported'` | `goto not supported yet`, `package "regexp" not supported yet` |
| Compile error (type checking, including unused variables and imports) | `syntax-error` | `'CompileError'` | go's text (`declared and not used: x`, `"os" imported and not used`) |
| Runtime panic (`runtime.Error`) | `runtime-error` | `'RuntimeError:<kind>'` (table below) | The line after `panic: ` (`runtime error: index out of range [5] with length 3`) |
| `panic(v)` or a panic raised by the standard library | `runtime-error` | `'Panic'` | The text after `panic: ` (`boom`) |
| All goroutines are blocked | `runtime-error` | `'Deadlock'` | `fatal error: all goroutines are asleep - deadlock!` |
| Other fatal errors | `runtime-error` | `'FatalError'` | `fatal error: sync: unlock of unlocked mutex` |
| Calls nested too deeply | `runtime-error` | `'StackOverflow'` | `runtime: goroutine stack exceeds 1000000000-byte limit` |
| "Not supported yet" found while running | `runtime-error` | `'Unsupported'` | `custom io.Reader not supported yet`, … |
| Step limit | `step-limit` | `null` | `Execution stopped: exceeded the maximum of N steps` |
| Engine bug | `internal-error` | `null` | The JavaScript error message |

If `error.type` starts with `'RuntimeError:'` or is `'Panic'`, `'Deadlock'`, `'FatalError'` or `'StackOverflow'`, the learner's program is wrong; `'Unsupported'` means this tool cannot handle it (kept apart so that automated grading does not count the tool's gaps as the learner's mistakes). A panic taken out with `recover` is not an error. A panic in a goroutine stops the whole program (as in Go). `error.line` is the line of the panic; for a deadlock, the line that ran last. With several compile errors, the first one by line. With `'ja'`, `message` is a beginner-friendly Japanese explanation.

| Runtime panic kind | What happened |
|---|---|
| `index` | Index out of range of an array, slice or string |
| `slice` | Slice expression out of range (`s[2:9]`) |
| `nil` | Dereferencing a nil pointer, calling a nil function, calling a value-receiver method through a nil pointer |
| `div-zero` | Integer division by zero |
| `nil-map` | Writing to a nil map |
| `conversion` | A failed type assertion (`x.(T)`) |
| `chan` | Sending on a closed channel, closing twice, closing a nil channel |
| `other` | Others (`make(chan T, -1)`, misuse of range-over-func, …) |

The split follows whether the value taken out with `recover` in real Go satisfies `runtime.Error`. Only usage errors (`source` not a string, a wrong `lang`) throw a `TypeError`.

### createDebugger(result)

Walks a `run` result one step forward or backward (the trace is already complete, so going back is instant).

| Operation | Description |
|---|---|
| `stepIn()`, `stepBack()` | One event forward/back |
| `stepOver()`, `stepOut()` | Skip over the current node / run until the current function returns |
| `humanStep()`, `humanStepBack()` | Forward/back by the units a person reads (declarations, assignments, conditions, each loop iteration, calls and returns, `go` statements, deferred calls). Stops at the same places as the step button of the GoVisualizer screen. The stops may change between versions |
| `continue(breakpoints)` | Run until a line such as `[{ line: 3 }]` |
| `getCurrentEvent()` | The current event (`null` when done) |
| `getVariables('local' \| 'all')` | Current variables (name → value; read values with `toJSON`/`repr`). **Those of the goroutine running at the current event** |
| `getCallStack()` | The current call stack. **That of the goroutine running at the current event** (other goroutines: `getCurrentEvent().flows`) |
| `getConsoleOutput()` | Output fragments so far |
| `isDone()` | Whether the end has been reached |
| `cursor`, `trace` | Current position and the trace (read only) |

```js
const result = run(`package main

func main() {
	total := 0
	for i := 0; i < 3; i++ {
		total += i
	}
}`);
const dbg = createDebugger(result);
for (dbg.humanStep(); !dbg.isDone(); dbg.humanStep()) {
  console.log(dbg.getCurrentEvent().loc.line, repr(dbg.getVariables('all').total));
}
// 4 0 → 5 0 → 5 0 → 6 0 → 5 0 → … (stops at the condition, update and body of each iteration)
```

### repr and typeName

`repr(value)` returns what Go's `%v` writes (`[1 2 3]`, `map[a:1 b:2]` (in key order), `{1 2}`, `&{1 2}`, `<nil>`, the text of an error value). It never calls user `String()`/`Error()` methods (to get their result, print with `fmt.Println` inside the program). A pointer to something other than an array or struct is shown as a fake address (`0xc000010000`).

`typeName(value)` returns the type name when the value carries its type (`'[3]int'`, `'[]int'`, `'map[string]int'`, `'Point'`, `'*Point'`, `'chan int'`, and the dynamic type for an interface value). Types you declare are written without `main.` (`%T` writes `main.Point`). **Numbers, strings, bools and nil give `null`** (the engine keeps `int` and `float64`, or a value of `type Celsius float64`, as the same number). Declared types are in the `types` of `traceToJSON`.

## Trace format

`trace` is an array of events, one when evaluating an expression or statement starts (`enter`) and one when it ends (`exit`). Each event holds a snapshot of the variables at that moment, so you can go back to any point (omniscient debugging).

| Field | Description |
|---|---|
| `phase` | `'enter'` (evaluation starts) or `'exit'` (ends) |
| `nodeType` | The kind of node (table below) |
| `loc`, `end` | Source positions `{ line, column }` (both 1-based; `end` includes the last character). `end` only for expressions, `null` for statements |
| `depth` | Nesting depth of the node |
| `callDepth` | Depth of function calls |
| `callStack` | The call stack `[{ name, loc, args, callId }]` (`callId` is a running number per call, telling calls of the same function apart). That of the running goroutine |
| `env` | Snapshot of the variables: an array of name → value maps from the innermost scope (the last one holds package variables) |
| `types` | `traceToJSON` only: the declared types of the variables in `env` (name → `'int'`, `'[]int'`, `'*Node'`, `'map[string]int'`). This tells `int` from `float64` |
| `value` | The result of the evaluation (`exit` only; read with `toJSON`/`repr`) |
| `matchIdx` | Position of the matching `enter`/`exit` |
| `flow`, `flows`, `comm`, `races` | Goroutines (section below) |

Other fields (`frameEnvs`, `globalBlockVars`, `flowFrames`) are for the screen and not promised (`traceToJSON` does not write them).

### Example: `x := 1 + 2*3`

```go
package main

func main() {
	x := 1 + 2*3
	_ = x
}
```

gives 14 events. `1 + 2*3` is a constant expression, so, as in Go, it is computed at compile time and becomes one event with the value `7` (an expression with variables, `a + b*c`, splits into events for `a` and `b*c`).

| Position | phase | nodeType | value |
|---|---|---|---|
| 0 | enter | Program | |
| 1 | enter | BlockStatement (body of `main`) | |
| 2 | enter | VariableDeclaration (`x := …`) | |
| 3 | enter | BinaryExpression (`1 + 2*3`) | |
| 4 | exit | BinaryExpression | `7` |
| 5 | exit | VariableDeclaration | |
| 6 | enter | ExpressionStatement (`_ = x`) | |
| 7 | enter | AssignmentExpression | |
| 8 | enter | Identifier (`x`) | |
| 9 | exit | Identifier | `7` |
| 10 | exit | AssignmentExpression | |
| 11 | exit | ExpressionStatement | |
| 12 | exit | BlockStatement | |
| 13 | exit | Program | |

### Node types

Constructs with the same meaning reuse the JavaScript (ESTree) names; Go-specific constructs have new names ([ADR-001](adr/ADR-001-parser-and-ast.md), in Japanese).

| nodeType | Go |
|---|---|
| `Program` | The whole program (initializing package variables, calling `init` and `main`) |
| `BlockStatement` | `{ … }` (function bodies too) |
| `VariableDeclaration`, `ConstDeclaration`, `TypeDeclaration` | Variable declarations (`var x = 1`, `x := 1`), constant declarations, type declarations |
| `ExpressionStatement` | Expression statements (assignments, `++`, call statements) |
| `AssignmentExpression`, `UpdateExpression` | Assignment (`=`, `+=`, …), `++`/`--` |
| `Identifier`, `Literal`, `CompositeLiteral`, `FunctionExpression` | Names, literals, composite literals (`[]int{1, 2}`, `Point{1, 2}`), function literals |
| `BinaryExpression`, `UnaryExpression`, `LogicalExpression` | Binary operators, unary operators (`*p`, `&x`, `-x`, `!x`, `<-ch`), `&&`/`\|\|` |
| `CallExpression`, `MemberExpression`, `SliceExpression`, `TypeAssertion` | Calls (conversions too), `s.X`/`a[i]`, `s[1:3]`, `x.(T)` |
| `IfStatement`, `SwitchStatement`, `ForStatement`, `ForOfStatement` | `if`, `switch` (type switches too), `for` (three-part, condition only, infinite), `for range` |
| `CaseMatch` | The matching `case` of a `switch` or `select` |
| `LoopBinding` | Assigning the variables of each `for range` iteration |
| `BreakStatement`, `ContinueStatement`, `ReturnStatement`, `FallthroughStatement`, `LabeledStatement` | `break`, `continue`, `return`, `fallthrough`, labels |
| `DeferStatement`, `DeferredCall` | The `defer` statement; running a deferred call at the end of the function |
| `GoStatement`, `SendStatement`, `SelectStatement` | The `go` statement, sending on a channel (`ch <- v`), `select` |

### Goroutines

Once there are two or more goroutines, events get the following fields (programs without goroutines do not). Goroutines switch by the rules of the real scheduler with `GOMAXPROCS=1` (at blocking points: waiting on a channel or `sync`, `time.Sleep`, `runtime.Gosched()`, returning). `time.Sleep` uses a virtual clock and does not really wait.

| Field | Description |
|---|---|
| `flow` | Number of the running goroutine (flow of execution). 1 is `main`. Not the same as the real `goroutine N` number (the real runtime also counts its internal goroutines) |
| `flows` | All flows `[{ id, name, kind, state, wait, createdAt, loc, callStack }]`. `name` is the function name (`main.func1`, `main.worker`); `kind` is `'main'`, `'goroutine'` or `'generator'` (`iter.Pull`); `state` is `'running'`, `'runnable'`, `'waiting'` or `'done'`; `wait` is what it waits for (the word in the brackets of the real `goroutine N [chan receive]`: `'chan receive'`, `'chan send'`, `'select'`, `'sync.WaitGroup.Wait'`, `'sleep'`, …); `createdAt` is the position of the `go` statement. For the running flow, `loc` and `callStack` are `null` (the event's own `loc` and `callStack` are that flow's) |
| `comm` | On an event that received from a channel: the sending flow and trace position `{ flow, step }` |
| `races` | On an event where a possible data race was found: `[{ variable, write, loc, flow, prev: { write, loc, flow } }]` (two accesses, at least one a write, with no happens-before relation through synchronization — channels, `Mutex`, `WaitGroup`, `go` statements; the same idea as the real `go run -race`). Also collected in the result's `races` with the event position `atIndex` |

`getCallStack()` and `getVariables()` of `createDebugger` return those of the goroutine running at the current event. For a blocked goroutine, the function names and arguments are in the `callStack` of `flows` (read its variables at an event where it runs). Data races do not stop the run (as with `go run`; the real program with `-race` reports and exits with 66). `flows` grows with the number of flows × events; leave it out with `traceToJSON(trace, { flows: false })`.

## Value JSON shape

Trace values keep the engine's internal representation, which is not promised. Read them through `toJSON`/`traceToJSON` in the following shape (this shape is promised). `toJSON` never calls user code.

| Go | JSON |
|---|---|
| Integers (`int`, `int64`, `uint8`, `byte`, `rune`, …) and floating point | A number (`3`, `0.5`). Integers beyond ±2^53 are `{"type": "int", "value": "9223372036854775807"}` |
| `NaN`, `+Inf`, `-Inf` | `{"type": "float", "value": "NaN"}` (`"+Inf"`, `"-Inf"`) |
| `bool` | A boolean |
| `string` | A JSON string when it is valid UTF-8 (`"héllo"`). With invalid bytes: `{"type": "string", "bytes": [104, 255]}` |
| nil (pointer, slice, map, channel, function, interface) | `null` (which kind it is shows in `types`) |
| Array (box) | `{"type": "array", "class": "[3]int", "id": 1, "items": [...]}` |
| Slice | `{"type": "slice", "class": "[]int", "len": 2, "cap": 4, "offset": 0, "array": box}`. `array` is the box of the underlying array (`{"type": "array", "class": "[4]int", "id": 5, "region": "heap", "items": [...]}`; `items` is the whole array, including what lies beyond `len`). `region` is `"heap"`, or `"stack"` for an underlying array kept on the stack inside `main` ([ADR-011](adr/ADR-011-stack-backing-store.md)) |
| Struct (box) | `{"type": "struct", "class": "Point", "id": 2, "attrs": {"X": 1, "Y": 2}}` (an embedded field is named by its type; the box of `&Point{}` has `"region": "heap"`) |
| The box of `new(int)` and similar | `{"type": "cell", "class": "int", "id": 3, "region": "heap", "value": 0}` |
| Map (box) | `{"type": "map", "class": "map[string]int", "id": 4, "entries": [[key, value], ...]}` (**insertion order**: the real `range` order differs on every run, so this is an order the engine fixes; `fmt` prints in key order, as Go does) |
| Channel (box) | `{"type": "chan", "class": "chan int", "id": 5, "cap": 2, "buffer": [1], "closed": false, "recvWaiting": [], "sendWaiting": [3]}` (the waiting fields hold numbers of waiting goroutines, as in `flow`) |
| Pointer | `{"type": "pointer", "to": "Point", "target": box, "path": ""}` (`path` is the position inside the box in Go syntax: `""` (the box itself), `"[1]"`, `".X"`) |
| Pointer to a variable (`&x`, where `x` is not an array or struct) | `{"type": "pointer", "to": "int", "variable": "x", "frame": 1}` (`frame` is the `callId` of the call that holds the variable; `null` for package variables) |
| Interface value | `{"type": "interface", "dynamicType": "*Point", "value": …}` (**always this shape**. A `null` `value` is a "typed nil", for which `== nil` is `false`; a nil interface itself is `null`) |
| Error value (`errors.New`, `fmt.Errorf`) | `{"type": "error", "message": "boom"}` (wrapped with `%w`: `"wrapped"`). It sits in the `value` of the interface shape |
| Function values, closures, method values, called functions | `{"type": "function", "name": "main.func1"}` (built-ins such as `fmt.Println` too, by name only; captured variables are not written) |
| Multiple return values (the value of `f()`) | `{"type": "tuple", "items": [1, null]}` |
| Package types whose contents are hidden (`bufio.Scanner`, `strings.Builder`, …) | The struct shape (`attrs` holds only the fields the engine keeps; `sync.WaitGroup` has `state` and `sema`, the names in Go) |

- **A box's `id` is the engine's box number and stays the same for the whole run** (so you can follow which underlying array a slice shares across events). Every box has an `id`; within one event (one call for `toJSON`), the second and later occurrences are written `{"type": "ref", "id": n}`
- Type names (`class`, `to`, `dynamicType`) do not prefix types you declare with `main.` (`Point`, `*Point`)
- **`int` and `float64`, or `byte`/`rune` and `int`, are not told apart by value** (`3` may be an `int` 3 or a `float64` 3.0). Declared types are in `types`, `class` and `dynamicType`
- Events of statements such as `break` and `continue` have no `value`

`traceToJSON(trace, { env: false, flows: false })` leaves out each event's `env`, `types` and `flows`. With `env`, the size grows with events × variables (100,000 events can reach hundreds of MB).

## Known Limitations

The following examples work with the real go (go1.27.4) but not in this interpreter (`tests/library.test.js` checks that each example here really fails; once one works, it is removed from this table). The examples are the body of `main` (those starting with `import`, `type` or `func` are the whole program after `package main`).

### Syntax and packages

| Example | What | Result |
|---|---|---|
| `goto end\nend:\nprintln()` | `goto` | Unsupported |
| `x := 1i\nprintln(x)` | Complex numbers | Unsupported |
| `import . "strings"\n\nfunc main() {\n\tprintln(ToUpper("a"))\n}` | `import .` | Unsupported |
| `import "strings"\n\nfunc main() {\n\tvar b strings.Builder\n\tw := b.WriteString\n\tw("x")\n}` | Using a method of a package type as a value | Unsupported |
| `import _ "unicode/utf8"\n\nfunc main() {}` | `unicode/utf8`, `bytes`, `regexp`, `encoding/json`, `context`, `sync/atomic`, … Only 22 packages can be used ("Standard package count" below) | Unsupported |
| `import "sync"\n\nfunc main() {\n\tvar once sync.Once\n\tonce.Do(func() {})\n}` | `sync.Once`, `sync.RWMutex`, `sync.Map`, … (`WaitGroup` and `Mutex` can be used) | Unsupported |
| `import "io"\n\nfunc main() {\n\tvar w io.ReadWriter\n\t_ = w\n}` | `io.ReadWriter` and other types of usable packages that are not supported yet (`io.Reader` and `io.Writer` can be used) | Unsupported |
| `import (\n\t"fmt"\n\t"os"\n)\n\ntype W struct{}\n\nfunc (W) Write(p []byte) (int, error) { return len(p), nil }\n\nfunc main() {\n\tfmt.Fprintln(W{}, os.Stdout == nil)\n}` | Writing to your own `io.Writer` (`fmt.Fprint*`, `log.New` and `log.SetOutput` accept `os.Stdout`, `os.Stderr` and `*strings.Builder`; 0.1.6) | Unsupported |
| `import "strings"\n\nfunc main() {\n\tbefore, _, _ := strings.Cut("a=b", "=")\n\tprintln(before)\n}` | Functions, types, constants, variables and methods of usable packages that are not there yet (`strings.Cut`, `math.Exp`, `slices.Replace`, `time.Now`, `fmt.Fscan`, `log.Output`, `os.Args`, `Peek` of `bufio.Reader`, `rand.NormFloat64`, v2's `rand.ChaCha8`, …; see "Standard package count" below) | Unsupported |
| `import "math/rand"\n\ntype S struct{}\n\nfunc (S) Int63() int64 { return 1 }\nfunc (S) Seed(int64)    {}\n\nfunc main() {\n\tprintln(rand.New(S{}).Intn(3))\n}` | Passing your own `rand.Source` to `rand.New` (`rand.NewSource` and v2's `rand.NewPCG` work; 0.1.2) | Unsupported |
| `import "math/rand/v2"\n\nfunc main() {\n\tr := rand.New(rand.NewPCG(1, 2))\n\tprintln(r.N(10))\n}` | Generic methods (Go 1.27's `(*rand.Rand).N`, …; the package function `rand.N` works) | Unsupported |
| `c := complex(1, 2)\nprintln(real(c))` | The built-in functions `complex`, `real` and `imag` | Unsupported |
| `func P[K comparable, V any](k K, v V) {}\n\nfunc main() {\n\th := P[string, int]\n\th("a", 1)\n}` | Using a generic function with two or more type arguments as a value without calling it (with one, `f := Max[int]` works; 0.1.1) | Unsupported |
| `import "cmp"\n\nfunc main() {\n\tf := cmp.Compare[int]\n\tprintln(f(1, 2))\n}` | Using a generic function of a package as a value without calling it | Unsupported |

Also not handled: file input/output, own packages and multiple files, `go.mod`, `cgo`, `unsafe`, `reflect`, and the choice among several ready `case`s of a `select` (random in Go; a fixed-seed random choice in the engine). The full supported range is the same as in the [README](../README.en.md).

### Standard package count

We took the standard packages and their exported names from the real go (`go list std` and `go/doc`; `tests/tools/stdnames/`), checked with `go build` that they compile in Go, then passed each to this interpreter and sorted them by the answer (`tests/tools/library-limits.mjs`; results in [tests/library-limits.json](../tests/library-limits.json); go1.27.4).

| Target | Taken from Go with | Usable | Says "not supported yet" | Says the name is missing (misleading) |
|---|---|---|---|---|
| Standard packages (180, excluding `internal` and `vendor`) | `go list std` | 22 | 158 | — |
| Functions, types, constants and variables of usable packages | `go/doc` | 251 | 788 | 0 |
| Methods of types of usable packages | `go/doc` | 118 | 228 | 0 |

The usable packages are `bufio`, `cmp`, `container/heap`, `container/list`, `errors`, `fmt`, `io`, `iter`, `log`, `maps`, `math`, `math/rand`, `math/rand/v2`, `os`, `runtime`, `slices`, `sort`, `strconv`, `strings`, `sync`, `time` and `unicode` (22 packages, each only partly).

In 0.1.0, 717 names (and 72 methods) that exist in Go were reported as missing (`undefined: strings.Cut`). A learner may take that for their own mistake, so 0.1.1 gives the engine the list of real names (`src/engine/std-names.js`, written by `library-limits.mjs extract`) and reports them as not supported yet ([ADR-012](adr/ADR-012-interpreter-library.md), addendum).

### Execution

| Topic | Details |
|---|---|
| Goroutine order | Follows the rules of the real scheduler with `GOMAXPROCS=1` (the same program always runs in the same order; compared against real Go with `GOMAXPROCS=1` down to the order of the output). Among several ready `case`s of a `select`, a fixed-seed random choice |
| Random numbers | With a seed (`rand.New(rand.NewSource(42))`, `rand.New(rand.NewPCG(1, 2))`), `math/rand` and `math/rand/v2` produce the same sequence as Go. Functions without a seed (`rand.Intn`, …) differ on every run, as in Go. `rand.Seed` does nothing, as in Go 1.24 and later |
| Time | `time.Sleep` and `time.After` use a virtual clock (no real waiting). `time.Now` cannot be used |
| Map order | `for range` goes in insertion order (real Go differs on every run). `fmt` prints in key order, as Go does |
| Addresses | Fake addresses (`%p` and the addresses in panic values differ from Go; the same on every run) |
| Call depth | Deep recursion works, but beyond the limit you get `StackOverflow` (real Go goes deeper) |
| Run length | Stops at `maxSteps` (default 100,000 events). The whole trace is kept in memory, so a larger limit uses much memory |
| Output | Standard output bytes are read as UTF-8 (non-UTF-8 bytes become replacement characters). Standard error (`log`, `fmt.Fprint*(os.Stderr, …)`, `print`/`println`) goes to `stderr`. The date and time of `log` come from a simulated clock (starting at 2009-11-10 23:00:00 UTC; [ADR-016](adr/ADR-016-log-and-stderr.md)) |
| Concurrency of the call | The run is synchronous to the end (`run` blocks until it returns). To keep a page responsive during long runs, call it in a Web Worker |

## Versions and change log

Versions are `0.MINOR.PATCH`, counted separately from releases of the GoVisualizer screen.

- **MINOR**: when the promised API, trace fields or value JSON shape change incompatibly
- **PATCH**: when the shape stays but the trace of the same program changes (stops, error text, newly supported syntax), including updates of the shared core

Old versions are not fixed (a bug fix is a new PATCH). The contents of a version-pinned URL never change.

### Change log

| Version | Date | Changes |
|---|---|---|
| 0.1.0 | 2026-12-12 | First version. Shared core `multilang-core-2026.12.08` |
| 0.1.7 | 2026-12-30 | Fixed cases that gave a wrong answer without an error (ledger XR-084): `% x` and `% X` in `fmt.Printf` (bytes of a string or `[]byte` separated by spaces: `61 62`; it was `6162`), together with `#` and the precision (`%# x` gives `0x61 0x62`, `%.2x` the first 2 bytes), zero padding of strings (`%05s` gives `0000a`), unnamed interface and struct types written by `%T` (`interface { M(); main.m() }`, `struct { x int }`), and a nil interface nested in a value with `%#v` (`[]error{error(nil)}`). The panic message of a type assertion to an interface type is now the same as the real one (`interface conversion: interface is nil, not main.I`, `main.T is not main.I: missing method m`). `'\''` (`\'` in a rune literal), which is correct but used to stop, can now be read. The message and position for a wrong character after `\` in a string or rune literal are now the same as the real ones (`unknown escape`; it was `syntax error: unknown escape sequence` at the start of the literal) |
| 0.1.6 | 2026-12-29 | `log` (`Print`, `Fatal` and `Panic` in their three forms, `SetFlags`, `SetPrefix`, `SetOutput`, `log.New`, `log.Default` and the methods of `*log.Logger`), `fmt.Fprint`, `Fprintf`, `Fprintln`, `os.Stdout`, `os.Stderr` and `io.Writer` can be used ([ADR-016](adr/ADR-016-log-and-stderr.md)). Standard error goes into `consoleLogs` with `level: 'error'` (`print`/`println` too). Fixed two cases that gave a wrong answer without an error: argument indexes in `fmt.Printf` (`%[1]d %#[1]x`; it printed a `%!…` string) and printing `time.Time{}` (it printed `{0 0}`). Fixed four correct programs that stopped: a struct with a map keyed by a type declared later (an internal error), calling a function taken by index `s[i](x)`, `m \|= 1 << i` with `m` a `uint32` (the type of an untyped constant shift is decided where it is used), and indexing a constant string `"-0+"[d+1]`. The built-in `print`, `println` and `panic` now write floats as Go 1.27 does (`2.5`; it was `+2.500000e+000`) |
| 0.1.5 | 2026-12-28 | `IndexFunc`, `ContainsFunc`, `Insert`, `Delete`, `DeleteFunc`, `Compact`, `Concat`, `MaxFunc` and `MinFunc` of `slices` can be used. Pointers to struct and array elements (`&s[0]`) now see writes by `copy`, `clear` and an `append` that fits the capacity (they kept the old value before). Type mismatches in arguments to `slices` functions give the same message as Go, and `slices.Contains([]any{1}, s)`, which Go rejects, is rejected. Slicing with a negative index (`s[n:]`) gives the same panic message as Go, and a string `t[n:]` is no longer accepted |
| 0.1.4 | 2026-12-27 | `slices.Clone` (copies the elements of a slice into a new array; `nil` stays `nil`, and the capacity matches Go) can be used |
| 0.1.3 | 2026-12-12 | `container/list` (a doubly linked list, translated from Go's list.go; [ADR-015](adr/ADR-015-container-list.md)) can be used. For an unexported field of a package type with a method whose name differs only in case (`l.len` and `Len`), the error now says `but does have method Len`, as Go does. Added `container/list` to the license notice at the top of the bundle |
| 0.1.2 | 2026-12-12 | `container/heap` ([ADR-013](adr/ADR-013-container-heap.md)) and `math/rand`, `math/rand/v2` (with a seed, the same random sequence as Go; [ADR-014](adr/ADR-014-math-rand.md)) can be used. Fixed an internal error when assigning through a pointer from `&[]int{…}` (`*p = append(*p, …)`), and a syntax error in `for range X` without variables when the body starts with `x[…]`. Fixed positions of rebuilt expressions (calls, binary operations, …) that were off by one or two columns after a line ending in `true`, `false` or a raw string (the trace's `loc` and `end` change). The header of the bundle states the license of the parts copied from the Go standard library |
| 0.1.1 | 2026-12-12 | Names that exist in Go (`strings.Cut`, `os.Args`, the built-in `complex`, …) are `Unsupported` instead of missing. `f := Max[int]` (a generic function value with one type argument) works (ledger XR-055). `Error()` of a zero `strconv.NumError` panics with a nil dereference as in Go instead of an internal error. Variables read in a statement with an error are no longer reported as unused |

## For maintainers (steps inside this repository)

- Build: `node scripts/build-lib.mjs` (current-source `go-interpreter.js` and the CLI in `dist/`). The site build (`scripts/build.mjs`) also puts them in `web/lib/` (for local checks)
- Release: write the version in `src/lib/version.js` and the change log in this document, commit, then `node scripts/build-lib.mjs --release` (checks a clean working tree, the shared core's working tree at the CI tag, and that the tag does not exist yet). See differences from the previous version with `node scripts/compare-lib-release.mjs`. Creating the Release (tag `go-interpreter-vX.Y.Z` with 2 files) needs the maintainer's approval
- Publishing: the deploy workflow replaces the Pages `lib/` with the released versions only (`scripts/lib-releases.mjs`)
- `npm run doctor` reports changes not yet released
- Standard package count: after changing the engine run `node tests/tools/library-limits.mjs classify` (no go needed); after updating go run `extract`
- Plan and history: [library-plan.md](library-plan.md) (in Japanese); decision: [ADR-012](adr/ADR-012-interpreter-library.md)
