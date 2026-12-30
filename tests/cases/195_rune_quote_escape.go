package main

import "fmt"

// ルーンのリテラルの中の \'（台帳 XR-084）。文字列の中では \" を使う
func main() {
	c := '\''
	d := "'"
	e := '"'
	fmt.Println(c, string(c), d, e, "\"", '\\', '\x27', '\u0027', '\047')
	for _, r := range "it's" {
		if r == '\'' {
			fmt.Println("quote")
		}
	}
	fmt.Printf("%q %c %q\n", '\'', '\'', "\"'")
}
