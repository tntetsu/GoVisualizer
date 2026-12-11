package main

import (
	"bufio"
	"fmt"
	"os"
)

func play(x Missing) {
	r := bufio.NewReader(os.Stdin)
	fmt.Println(r != nil, x)
}

func main() {
	play(nil)
}
