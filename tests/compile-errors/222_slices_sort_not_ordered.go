package main

import (
	"slices"
)

type P struct{ A int }

func main() {
	slices.Sort([]P{{1}, {2}})
}
