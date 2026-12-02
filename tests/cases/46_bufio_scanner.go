package main

import (
	"bufio"
	"fmt"
	"os"
	"strconv"
	"strings"
)

func main() {
	sc := bufio.NewScanner(os.Stdin)
	sc.Scan()
	n, _ := strconv.Atoi(sc.Text())
	total := 0
	for i := 0; i < n; i++ {
		sc.Scan()
		x, _ := strconv.Atoi(strings.TrimSpace(sc.Text()))
		total += x
	}
	fmt.Println("total:", total)
	lines := 0
	for sc.Scan() {
		line := sc.Text()
		lines++
		fmt.Printf("%d: %q (%d)\n", lines, line, len(line))
	}
	fmt.Println(sc.Scan(), sc.Text() == "", sc.Err() == nil)
}
