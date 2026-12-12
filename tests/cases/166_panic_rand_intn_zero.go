// math/rand（ADR-014）：Intn に 0 以下を渡すと、本物と同じく文字列の値の panic（invalid argument to Intn）。recover で値を取り出せる
package main

import (
	"fmt"
	"math/rand"
)

func try(n int) {
	defer func() {
		r := recover()
		fmt.Printf("%v %T\n", r, r)
	}()
	rand.New(rand.NewSource(1)).Intn(n)
}

func main() {
	try(-1)
	r := rand.New(rand.NewSource(1))
	fmt.Println(r.Intn(1))
	r.Intn(0)
}
