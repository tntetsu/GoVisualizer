package main

import (
	"bufio"
	"fmt"
	"os"
)

func main() {
	split := bufio.ScanBytes
	sc := bufio.NewScanner(os.Stdin)
	sc.Split(split)
	n := 0
	for sc.Scan() {
		b := sc.Bytes()
		n++
		fmt.Println(n, b, len(sc.Text()))
	}
	fmt.Println(sc.Bytes() == nil, sc.Err())
	data := []byte("  ab\r\ncd é")
	for _, f := range []bufio.SplitFunc{bufio.ScanLines, bufio.ScanWords, bufio.ScanRunes, bufio.ScanBytes} {
		for _, eof := range []bool{false, true} {
			adv, tok, err := f(data, eof)
			fmt.Printf("%d %q %v %v %d\n", adv, tok, tok == nil, err, cap(tok))
		}
	}
	tail := data[9:]
	for _, eof := range []bool{false, true} {
		adv, tok, _ := bufio.ScanWords(tail, eof)
		fmt.Printf("%d %q\n", adv, tok)
		adv, tok, _ = bufio.ScanLines(tail, eof)
		fmt.Printf("%d %q\n", adv, tok)
		adv, tok, _ = bufio.ScanRunes(tail[:1], eof)
		fmt.Printf("%d %q\n", adv, tok)
	}
}
