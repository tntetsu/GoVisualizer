package main

import (
	"bufio"
	"fmt"
	"os"
)

func main() {
	var a, b int
	_, e := fmt.Scan(&a)
	fmt.Println(a, e)
	_, e = fmt.Scan(&b)
	fmt.Println(b, e)
	var s string
	fmt.Scan(&s)
	fmt.Printf("%q\n", s)
	r := bufio.NewReader(os.Stdin)
	x, err := r.ReadString('\n')
	fmt.Printf("%q %v\n", x, err)
	var t string
	_, e = fmt.Scan(&t)
	fmt.Printf("%q %v\n", t, e)
}
