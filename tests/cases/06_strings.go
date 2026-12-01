package main

import (
	"fmt"
	"strconv"
	"strings"
)

func main() {
	s := "héllo, 世界"
	fmt.Println(len(s), s[1], s[0:2], []byte(s[:3]))
	for i, r := range s {
		fmt.Print(i, ":", string(r), " ")
	}
	fmt.Println()
	rs := []rune(s)
	fmt.Println(len(rs), string(rs[7:]), rs)
	fmt.Println(strings.Repeat("ab", 3), strings.Index(s, "世"), strings.Fields("  a b  c "))
	fmt.Println(strings.Join([]string{"x", "y"}, "-"), strings.TrimSpace("  t  "), strings.ReplaceAll("aaa", "a", "b"))
	fmt.Println(strings.HasPrefix(s, "hé"), strings.Count("cheese", "e"), strings.ToLower("ABC"))
	n, err := strconv.Atoi("42")
	fmt.Println(n+1, err)
	fmt.Println(strconv.Itoa(-7) + "!")
	b := []byte("abc")
	b[0] = 'z'
	fmt.Println(string(b), b)
	t := "abc"
	u := t + "def"
	fmt.Println(u, u < "abd", "Z" < "a")
	fmt.Printf("%q %v %s %x %5s|%-5s|%.2s\n", "hi\n", "x", "y", "hi", "ab", "cd", "hello")
	fmt.Printf("%c %c %U %q\n", 'A', 0x4E16, 'é', 'x')
	var sb string
	for i := 0; i < 3; i++ {
		sb += fmt.Sprint(i)
	}
	fmt.Println(sb)
}
