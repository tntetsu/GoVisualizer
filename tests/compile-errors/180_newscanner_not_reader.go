package main

import (
	"bufio"
	"fmt"
)

func main() {
	s := "abc"
	sc := bufio.NewScanner(s)
	fmt.Println(sc.Scan())
}
