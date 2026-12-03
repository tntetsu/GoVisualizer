package main

import (
	"bufio"
	"fmt"
	"os"
)

func main() {
	sc := bufio.NewScanner(os.Stdin)
	sc.Split(nil)
	fmt.Println("before")
	fmt.Println(sc.Scan())
}
