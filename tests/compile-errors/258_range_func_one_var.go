package main

func One(yield func(int) bool) {}

func main() {
	for i, x := range One {
		_, _ = i, x
	}
}
