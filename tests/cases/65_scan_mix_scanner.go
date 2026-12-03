package main

import (
	"bufio"
	"fmt"
	"os"
)

func main() {
	var n int
	fmt.Scan(&n)
	sc := bufio.NewScanner(os.Stdin)
	for i := 0; i < n && sc.Scan(); i++ {
		fmt.Printf("line %d: %q\n", i, sc.Text())
	}
	var m int
	c, err := fmt.Scan(&m)
	fmt.Println("after scanner:", m, c, err)
	var w string
	fmt.Scan(&w)
	fmt.Printf("%q\n", w)
	r := bufio.NewReader(os.Stdin)
	s, err := r.ReadString('\n')
	fmt.Printf("%q %v\n", s, err)
}
