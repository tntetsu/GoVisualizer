package main

import "fmt"

func main() {
	words := []string{"go", "is", "fun", "go", "go", "fun"}
	count := map[string]int{}
	for _, w := range words {
		count[w]++
	}
	fmt.Println(count)
	n, ok := count["go"]
	fmt.Println(n, ok)
	_, ok = count["java"]
	fmt.Println(ok)
	delete(count, "is")
	fmt.Println(len(count))
}
