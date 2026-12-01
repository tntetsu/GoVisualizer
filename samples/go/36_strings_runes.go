package main

import (
	"fmt"
	"strings"
)

func main() {
	s := "Go言語"
	fmt.Println(len(s))
	for i, r := range s {
		fmt.Println(i, string(r))
	}
	b := s[0]
	fmt.Println(b, string(b))
	fmt.Println(strings.ToUpper(s), strings.Contains(s, "言"))
	words := strings.Split("a,b,c", ",")
	fmt.Println(words, len(words))
}
