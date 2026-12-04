package main

import "iter"

func One(yield func(int) bool) {}

func main() {
	next, stop := iter.Pull2(One)
	_, _ = next, stop
}
