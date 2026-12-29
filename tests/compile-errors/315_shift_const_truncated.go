package main

func main() {
	i := 2
	_ = i
	var u uint8 = ^(1 << i) + 0.5
	_ = u
}
