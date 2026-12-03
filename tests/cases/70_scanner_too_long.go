package main

import (
	"bufio"
	"fmt"
	"os"
)

// 1 行が 64 KiB を超えると、Scanner は止まり、Err が token too long になる
func main() {
	sc := bufio.NewScanner(os.Stdin)
	n := 0
	for sc.Scan() {
		n++
		fmt.Println(n, len(sc.Text()))
	}
	fmt.Println("err:", sc.Err())
	fmt.Println(sc.Scan(), len(sc.Text()), sc.Err())
	fmt.Println(sc.Scan(), sc.Err())
	var w string
	k, err := fmt.Scan(&w)
	fmt.Println(len(w), k, err)
}
