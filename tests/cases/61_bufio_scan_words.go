package main

import (
	"bufio"
	"fmt"
	"os"
)

func main() {
	sc := bufio.NewScanner(os.Stdin)
	sc.Split(bufio.ScanWords)
	count := 0
	for sc.Scan() {
		w := sc.Text()
		b := sc.Bytes()
		count++
		fmt.Println(count, w, len(b), string(b), b)
	}
	fmt.Println("words:", count, sc.Err())
	fmt.Printf("%T %T\n", sc.Bytes(), bufio.ScanWords)
}
