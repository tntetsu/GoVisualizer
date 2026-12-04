package main

import "iter"

func main() {
	next, stop := iter.Pull(func() {})
	_, _ = next, stop
}
