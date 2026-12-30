package main

func main() {
	var i interface{} = 1
	_ = i.(interface{ m() })
}
