package main

import "fmt"

func Lt[T int | string](a, b T) bool { return a - b > 0 }

func main() { fmt.Println(Lt(1, 2)) }
