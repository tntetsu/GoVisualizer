package main

func Two(a, b int) {}

func main() {
	for x := range Two {
		_ = x
	}
}
