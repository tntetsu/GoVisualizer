package main

func main() {
	var e any = struct{ x int }{1}
	_ = e.(struct{ y int })
}
