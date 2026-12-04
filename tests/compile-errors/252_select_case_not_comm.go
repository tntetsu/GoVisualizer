package main

func f() int { return 1 }

func main() {
	select {
	case v := f():
		_ = v
	}
}
