// stdnames — 標準パッケージの公開された名前を JSON で書き出す（tests/tools/library-limits.mjs が使う。ADR-012 決定 11）
//
//	go run ./tests/tools/stdnames strings bufio ...
//
// go/doc でパッケージのソースを読み、公開された関数・型（とそのメソッド）・定数・変数の名前を、種類と総称かどうかつきで書く。
// go doc -short は、まとめて宣言した定数を「...」で省くので使わない。
package main

import (
	"encoding/json"
	"go/ast"
	"go/build"
	"go/doc"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

type Name struct {
	Name    string `json:"name"`
	Kind    string `json:"kind"` // func・type・const・var・method
	Generic bool   `json:"generic,omitempty"`
	Recv    string `json:"recv,omitempty"` // メソッドの受け手の型
}

func main() {
	out := map[string][]Name{}
	for _, path := range os.Args[1:] {
		bp, err := build.Import(path, "", 0)
		if err != nil {
			panic(err)
		}
		fset := token.NewFileSet()
		var files []*ast.File
		for _, f := range bp.GoFiles {
			af, err := parser.ParseFile(fset, filepath.Join(bp.Dir, f), nil, parser.ParseComments)
			if err != nil {
				panic(err)
			}
			files = append(files, af)
		}
		p, err := doc.NewFromFiles(fset, files, path)
		if err != nil {
			panic(err)
		}
		var names []Name
		addValues := func(vs []*doc.Value, kind string) {
			for _, v := range vs {
				for _, n := range v.Names {
					if ast.IsExported(n) {
						names = append(names, Name{Name: n, Kind: kind})
					}
				}
			}
		}
		addFuncs := func(fs []*doc.Func) {
			for _, f := range fs {
				if ast.IsExported(f.Name) {
					names = append(names, Name{Name: f.Name, Kind: "func", Generic: f.Decl.Type.TypeParams != nil})
				}
			}
		}
		addValues(p.Consts, "const")
		addValues(p.Vars, "var")
		addFuncs(p.Funcs)
		for _, t := range p.Types {
			if !ast.IsExported(t.Name) {
				continue
			}
			names = append(names, Name{Name: t.Name, Kind: "type", Generic: t.Decl.Specs[0].(*ast.TypeSpec).TypeParams != nil})
			addValues(t.Consts, "const")
			addValues(t.Vars, "var")
			addFuncs(t.Funcs)
			for _, m := range t.Methods {
				if ast.IsExported(m.Name) {
					names = append(names, Name{Name: m.Name, Kind: "method", Recv: t.Name})
				}
			}
		}
		sort.Slice(names, func(i, j int) bool {
			a, b := names[i], names[j]
			if a.Recv != b.Recv {
				return a.Recv < b.Recv
			}
			return strings.Compare(a.Name, b.Name) < 0
		})
		out[path] = names
	}
	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", " ")
	if err := enc.Encode(out); err != nil {
		panic(err)
	}
}
