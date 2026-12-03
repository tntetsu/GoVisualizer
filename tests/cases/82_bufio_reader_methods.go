package main

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"strings"
)

func main() {
	r := bufio.NewReader(os.Stdin)
	b, err := r.ReadByte()
	fmt.Println(b, string(b), err)
	err = r.UnreadByte()
	fmt.Println(err)
	err = r.UnreadByte()
	fmt.Println(err)
	c, size, err := r.ReadRune()
	fmt.Println(c, string(c), size, err)
	c, size, err = r.ReadRune()
	fmt.Printf("%c %d %v\n", c, size, err)
	fmt.Println(r.UnreadRune())
	fmt.Println(r.UnreadRune())
	c, size, err = r.ReadRune()
	fmt.Printf("%q %d %v\n", c, size, err)
	b, _ = r.ReadByte()
	fmt.Println(b)
	fmt.Println(r.UnreadRune())
	line, isPrefix, err := r.ReadLine()
	fmt.Printf("%q %v %v\n", line, isPrefix, err)
	fmt.Println(r.UnreadByte())
	line, isPrefix, err = r.ReadLine()
	fmt.Printf("%q %v %v\n", line, isPrefix, err)
	line, isPrefix, err = r.ReadLine()
	fmt.Printf("%q %v %v\n", string(line), isPrefix, err)
	bs, err := r.ReadBytes(' ')
	fmt.Printf("%q %v %d %d\n", bs, err, len(bs), cap(bs))
	s, err := r.ReadString('\n')
	fmt.Printf("%q %v\n", s, err)
	// バイトの途中で切れた文字
	b, _ = r.ReadByte()
	c, size, err = r.ReadRune()
	fmt.Printf("%d %q %d %v\n", b, c, size, err)
	line, _, _ = r.ReadLine()
	fmt.Printf("%q\n", line)
	// バッファ（4096 バイト）より長い行は、ReadLine が分けて返す
	total := 0
	for {
		part, more, err := r.ReadLine()
		total += len(part)
		fmt.Println(len(part) > 0, more, err)
		if !more {
			break
		}
	}
	fmt.Println("long", total)
	fmt.Println(r.UnreadRune() == bufio.ErrInvalidUnreadRune, r.UnreadByte() == nil)
	r.ReadByte()
	sum := 0
	for {
		c, _, err := r.ReadRune()
		if err == io.EOF {
			fmt.Println("EOF", c)
			break
		}
		if c >= '0' && c <= '9' {
			sum += int(c - '0')
		}
	}
	fmt.Println("sum", sum)
	line, isPrefix, err = r.ReadLine()
	fmt.Println(line == nil, isPrefix, err)
	b, err = r.ReadByte()
	fmt.Println(b, err)
	fmt.Println(r.UnreadByte())
	bs, err = r.ReadBytes('\n')
	fmt.Println(bs == nil, len(bs), err)

	sr := bufio.NewReader(strings.NewReader("ab\r\ncd\r"))
	for {
		l, p, e := sr.ReadLine()
		fmt.Printf("%q %v %v\n", l, p, e)
		if e != nil {
			break
		}
	}
}
