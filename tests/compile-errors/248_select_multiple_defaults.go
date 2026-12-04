package main

func f(ch chan int) int {
	select {
	case v := <-ch:
		return v
	default:
		return 0
	default:
		return 1
	}
}

func main() {
	f(nil)
}
