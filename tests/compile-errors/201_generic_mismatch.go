package main

func L[T int | float64](a T, b int) T { return a + b }

func main() { _ = L(1, 2) }
