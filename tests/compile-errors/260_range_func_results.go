package main

func Res(yield func(int) bool) int { return 0 }

func main() {
	for x := range Res {
		_ = x
	}
}
