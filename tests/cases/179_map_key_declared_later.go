package main

import "fmt"

type G struct {
	edges map[N][]N
	w     map[[2]N]int
	f     func(map[N]bool) map[N]int
}

type N = Id
type Id int

type R struct {
	kids map[*R]bool
	by   map[S]R2
}
type R2 struct{ s S }
type S string

func main() {
	g := G{edges: map[N][]N{1: {2}}, w: map[[2]N]int{{1, 2}: 5}}
	fmt.Println(g.edges, g.w)
	type L struct{ m map[K2]int }
	r := R{kids: map[*R]bool{}, by: map[S]R2{"a": {"b"}}}
	fmt.Println(len(r.kids), r.by, L{})
}

type K2 struct{ a, b int }
