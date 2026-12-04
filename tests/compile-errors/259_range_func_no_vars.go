package main

func Zero(yield func() bool) {}

func main() {
	for x := range Zero {
		_ = x
	}
}
