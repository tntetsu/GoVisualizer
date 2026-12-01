package main

import "fmt"

func gcd(a, b int) int {
	for b != 0 {
		r := a % b
		a = b
		b = r
	}
	return a
}

func main() {
	fmt.Println(gcd(48, 18))
	fmt.Println(gcd(1071, 1029))
}
