// 入力欄に数を 1 行に 1 つずつ書いてから Run してください（例：3、8、5 を 3 行に）。
// bufio.Scanner で 1 行ずつ読み、合計と最大値を求めます。空の行は飛ばします。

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
	count := 0
	sum := 0
	max := 0
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" {
			continue
		}
		x, err := strconv.Atoi(line)
		if err != nil {
			fmt.Println("not a number:", line)
			continue
		}
		count++
		sum += x
		if count == 1 || x > max {
			max = x
		}
	}
	if count == 0 {
		fmt.Println("no input")
		return
	}
	fmt.Println("count:", count)
	fmt.Println("sum:", sum)
	fmt.Println("max:", max)
}
