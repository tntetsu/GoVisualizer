package main

import (
	"bufio"
	"fmt"
	"os"
)

// Scanner は os.Stdin から 4096 バイトをまとめて読むので、あとの fmt.Scan は 4096 バイト目から読む
func main() {
	sc := bufio.NewScanner(os.Stdin)
	sc.Scan()
	fmt.Println("first:", sc.Text())
	var w string
	fmt.Scan(&w)
	fmt.Println("scan:", w)
	r := bufio.NewReader(os.Stdin)
	s, _ := r.ReadString('\n')
	fmt.Printf("reader: %q\n", s)
	fmt.Scan(&w)
	fmt.Println("scan:", w)
	count := 0
	for sc.Scan() {
		count++
	}
	fmt.Println("lines:", count, sc.Text())
}
