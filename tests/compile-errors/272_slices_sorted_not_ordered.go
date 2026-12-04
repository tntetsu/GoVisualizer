package main

import (
	"fmt"
	"slices"
)

type P struct{ X int }

func main() {
	ps := []P{{1}}
	fmt.Println(slices.Sorted(slices.Values(ps)))
}
