package main

import (
	"bufio"
	"fmt"
	"os"
)

func main() {
	var a, b, c bool
	var n int
	k, err := fmt.Scan(&a, &b, &c)
	fmt.Println(a, b, c, k, err)
	k, err = fmt.Scan(&n, &a)
	fmt.Println(n, a, k, err)
	k, err = fmt.Scan(&b)
	fmt.Println(b, k, err)
	sc := bufio.NewScanner(os.Stdin)
	sc.Split(bufio.ScanWords)
	for sc.Scan() {
		fmt.Printf("%q\n", sc.Text())
	}
	k, err = fmt.Scan(&n)
	fmt.Println(n, k, err)
}
