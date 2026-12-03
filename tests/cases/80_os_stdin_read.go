package main

import (
	"fmt"
	"io"
	"os"
)

func main() {
	n, err := os.Stdin.Read(make([]byte, 0))
	fmt.Println(n, err)
	buf := make([]byte, 4)
	for {
		n, err := os.Stdin.Read(buf)
		fmt.Printf("%d %q %v\n", n, buf[:n], err)
		if err == io.EOF {
			break
		}
	}
}
