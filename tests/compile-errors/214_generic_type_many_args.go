package main
type Pair[K comparable, V any] struct{ k K; v V }
func main() { var p Pair[string, int, bool]; _ = p }
