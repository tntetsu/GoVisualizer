package main

type S[T any] struct{ M T }

func (s S[T]) M() {}

func main() { var s S[int]; _ = s }
