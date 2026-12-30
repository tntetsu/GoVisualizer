package main

type J interface{ k() }

func main() {
	var i J
	_ = i.(interface{ m() })
}
