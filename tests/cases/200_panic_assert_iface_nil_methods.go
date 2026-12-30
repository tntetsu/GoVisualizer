package main

func main() {
	var i interface{}
	_ = i.(interface {
		m(a, b int) (x string, err error)
		M(f func(int) bool, xs ...string)
	})
}
