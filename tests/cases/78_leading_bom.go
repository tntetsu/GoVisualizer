package main

import "fmt"

// ファイルの先頭の BOM（U+FEFF）は本物が読み飛ばす（途中の BOM はエラー：tests/compile-errors/178_bom_middle.go）
func main() {
	fmt.Println("bom")
}
