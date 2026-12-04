package main

func NoBool(yield func(int)) {}

func main() {
	for x := range NoBool {
		_ = x
	}
}
