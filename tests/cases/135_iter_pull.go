package main

import (
	"fmt"
	"iter"
)

func Count(yield func(int) bool) {
	for i := 0; i < 3; i++ {
		fmt.Println("yield", i)
		if !yield(i) {
			fmt.Println("stopped")
			return
		}
	}
	fmt.Println("done")
}

func Pairs(yield func(string, int) bool) {
	yield("a", 1)
	yield("b", 2)
}

func main() {
	next, stop := iter.Pull(Count)
	for {
		v, ok := next()
		if !ok {
			break
		}
		fmt.Println("got", v)
	}
	v, ok := next()
	fmt.Println(v, ok)
	stop()

	n2, s2 := iter.Pull(Count)
	fmt.Println(n2())
	s2()
	s2()
	fmt.Println(n2())

	n3, s3 := iter.Pull(Count)
	s3()
	fmt.Println(n3())

	n4, s4 := iter.Pull2(Pairs)
	k, x, ok2 := n4()
	fmt.Println(k, x, ok2)
	defer s4()
	fmt.Printf("%T\n", n4)
}
