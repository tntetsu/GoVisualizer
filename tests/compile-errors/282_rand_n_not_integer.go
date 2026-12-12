// math/rand/v2 の rand.N は整数の型だけ（ADR-014）：float64 は本物と同じく rand.intType を満たさない
package main

import (
	"fmt"
	"math/rand/v2"
)

func main() {
	var s float64 = 2
	fmt.Println(rand.N(s))
}
