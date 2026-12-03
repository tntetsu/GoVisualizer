package main

type S[T any] struct{ x T }

func (s S[T]) M() {}

func (s *S[T]) M() {}

func main() { var s S[int]; s.M() }
