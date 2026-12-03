package main
type Stack[T any] struct{ items []T }
func (s Stack) Len() int { return 0 }
func main() {}
