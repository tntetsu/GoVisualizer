package main

import (
	"bufio"
	"fmt"
	"os"
)

func main() {
	var a, b int
	c, e := fmt.Scanln(&a)
	fmt.Println(a, c, e)
	c, e = fmt.Scanln(&a, &b)
	fmt.Println(a, b, c, e)
	c, e = fmt.Scanln(&a)
	fmt.Println(a, c, e)
	var ok bool
	c, e = fmt.Scan(&ok)
	fmt.Println(ok, c, e)
	sc := bufio.NewScanner(os.Stdin)
	for sc.Scan() {
		fmt.Printf("%q\n", sc.Text())
	}
}
