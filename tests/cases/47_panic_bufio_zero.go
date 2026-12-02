package main

import (
	"bufio"
	"fmt"
)

func main() {
	var sc bufio.Scanner
	fmt.Println(sc.Scan(), sc.Err(), sc.Text() == "")
	fmt.Println(sc.Scan())
}
