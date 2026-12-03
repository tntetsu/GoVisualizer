package main

import "fmt"

type node struct{ val int }

// ランタイムのエラーを recover して、同じ値でもう一度 panic する
func main() {
	defer func() {
		r := recover()
		if err, ok := r.(error); ok {
			fmt.Println("error:", err)
		}
		panic(r)
	}()
	var p *node
	fmt.Println(p.val)
}
