package main

import (
	"bufio"
	"fmt"
	"os"
)

func trySplit(sc *bufio.Scanner) {
	defer func() {
		r := recover()
		fmt.Printf("%T %v\n", r, r)
	}()
	sc.Split(bufio.ScanWords)
}

func main() {
	sc := bufio.NewScanner(os.Stdin)
	sc.Split(bufio.ScanRunes)
	for sc.Scan() {
		fmt.Printf("%q %v\n", sc.Text(), sc.Bytes())
	}
	fmt.Println(sc.Bytes() == nil, len(sc.Bytes()))
	trySplit(sc)
	sc.Split(bufio.ScanLines)
}
