package main

import "fmt"

var count = start()

var names []string

func start() int {
	fmt.Println("変数の初期化")
	return 10
}

func init() {
	fmt.Println("init 1:", count)
	count++
	names = append(names, "a")
}

func main() {
	fmt.Println("main:", count, names)
	init := 3
	fmt.Println(init)
}

func init() {
	add := func(s string) {
		names = append(names, s)
	}
	add("b")
	add("c")
	count *= 2
	fmt.Println("init 2:", count)
}

type T struct{}

func (T) init() string { return "method init" }

func init() {
	fmt.Println(T{}.init())
}
