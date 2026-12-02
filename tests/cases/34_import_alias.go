package main

import (
	"fmt"
	sc "strconv"
	str "strings"
	_ "os"
	strings "strings"
)

// 別名は、そのファイルの中でパッケージを指す名前になる
func shout(s string) string {
	return str.ToUpper(s) + "!"
}

func main() {
	words := str.Fields("go is fun")
	fmt.Println(len(words), words)
	fmt.Println(shout("hello"))
	n, err := sc.Atoi("42")
	fmt.Println(n+1, err)
	// 同じパッケージを、別の名前でもう 1 度 import できる
	fmt.Println(strings.Repeat("ab", 3), str.Contains("abc", "b"))
	s := sc.Itoa(n * 2)
	fmt.Println(s, len(s))
}
