package main

import "fmt"

func Dbl[T int | float64](a T) T { return a * 2.5 }

func main() { fmt.Println(Dbl(1)) }
