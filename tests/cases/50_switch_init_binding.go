package main

import "fmt"

// 初期化の文のある型 switch（switch y := a; t := y.(type)）。y は switch の行で、t は case の中の文から見える（P2-018）
func kind(a interface{}) string {
	switch y := a; t := y.(type) {
	case int:
		return fmt.Sprint("int ", t)
	case nil:
		return "nil"
	case string, bool:
		s := fmt.Sprint(t)
		return "str/bool " + s
	default:
		return fmt.Sprint("other ", t, y)
	}
}

func main() {
	var a interface{} = 3
	switch y := a; t := y.(type) {
	case int:
		fmt.Println("int", t+1, y)
	case string:
		fmt.Println("str", t)
	}
	// 当てはまった case の中に文がない（t はどこでも見えない）
	switch b := 2; t := interface{}(b).(type) {
	case int:
	default:
		fmt.Println(t)
	}
	fmt.Println(kind(4), kind("x"), kind(true), kind(nil), kind(2.5))
	n := 0
	for i := 0; i < 3; i++ {
		switch y := interface{}(i); t := y.(type) {
		case int:
			n += t
		}
	}
	fmt.Println(n)
}
