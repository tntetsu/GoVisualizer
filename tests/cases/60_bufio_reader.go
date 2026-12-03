package main

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"strings"
)

func main() {
	reader := bufio.NewReader(os.Stdin)
	name, err := reader.ReadString('\n')
	fmt.Printf("%q %v\n", name, err)
	name = strings.TrimSpace(name)
	fmt.Println("hello,", name)
	for {
		line, err := reader.ReadString('\n')
		if err == io.EOF {
			fmt.Printf("last %q %v %T\n", line, err, err)
			break
		}
		fmt.Printf("%q %d\n", line, len(line))
	}
	s, err := reader.ReadString(',')
	fmt.Printf("%q %v %v\n", s, err, err == io.EOF)
	var n int
	_, err = fmt.Scan(&n)
	fmt.Println(err == io.EOF, err)
}
