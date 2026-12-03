package main

import (
	"bufio"
	"fmt"
	"io"
	"strings"
)

func main() {
	text := "apple 3\nbanana 5\n\ncherry 7"
	sc := bufio.NewScanner(strings.NewReader(text))
	n := 0
	for sc.Scan() {
		n++
		fmt.Printf("%d: %q\n", n, sc.Text())
	}
	fmt.Println(sc.Err())

	w := bufio.NewScanner(strings.NewReader("  go  は\tたのしい \n end"))
	w.Split(bufio.ScanWords)
	for w.Scan() {
		fmt.Println(w.Text())
	}

	r := strings.NewReader("héllo")
	fmt.Println(r.Len(), r.Size())
	b, err := r.ReadByte()
	fmt.Println(b, err, r.Len())
	ch, size, err := r.ReadRune()
	fmt.Println(string(ch), size, err, r.Len())
	buf := make([]byte, 2)
	k, err := r.Read(buf)
	fmt.Println(k, err, string(buf[:k]), r.Len())
	k, err = r.Read(buf)
	fmt.Println(k, err, string(buf[:k]))
	k, err = r.Read(buf)
	fmt.Println(k, err, err == io.EOF)
	_, err = r.ReadByte()
	fmt.Println(err)
	_, _, err = r.ReadRune()
	fmt.Println(err)

	var zero strings.Reader
	fmt.Println(zero.Len())
	_, err = zero.ReadByte()
	fmt.Println(err)

	br := bufio.NewReader(strings.NewReader("one,two,three"))
	for {
		s, err := br.ReadString(',')
		fmt.Printf("%q %v\n", s, err)
		if err != nil {
			break
		}
	}

	var src io.Reader = strings.NewReader("x\ny")
	s2 := bufio.NewScanner(src)
	for s2.Scan() {
		fmt.Print(s2.Text(), ";")
	}
	fmt.Println()
}
