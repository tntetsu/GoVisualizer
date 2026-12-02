package main

import (
	"fmt"
	"strings"
)

func main() {
	s := "go-gopher-go"
	fmt.Println(strings.LastIndex(s, "go"), strings.LastIndex(s, "x"), strings.LastIndex(s, ""))
	fmt.Println(strings.TrimPrefix(s, "go-"), strings.TrimPrefix(s, "x"), strings.TrimSuffix(s, "-go"), strings.TrimSuffix(s, "g"))
	fmt.Printf("%q %q %q\n", strings.Trim("  !!héllo!! ", " !"), strings.TrimLeft("xxyhixy", "xy"), strings.TrimRight("xxyhixy", "xy"))
	fmt.Printf("%q %q %q\n", strings.Trim("世界hi世", "世"), strings.Trim("", "a"), strings.Trim("abc", ""))
	fmt.Printf("%q\n", strings.Trim("aaaa", "a"))
	fmt.Printf("%q %q %q\n", strings.SplitN("a,b,c,d", ",", 2), strings.SplitN("a,b,c,d", ",", -1), strings.SplitN("a,b", ",", 5))
	fmt.Printf("%q %q %v\n", strings.SplitN("héllo", "", 3), strings.SplitN("abc", "", -1), strings.SplitN("a,b", ",", 0) == nil)
	fmt.Println(strings.EqualFold("Go", "GO"), strings.EqualFold("héllo", "HÉLLO"), strings.EqualFold("a", "b"), strings.EqualFold("ab", "a"))
	fmt.Println(strings.IndexByte(s, 'p'), strings.IndexByte(s, 'z'), strings.IndexByte("héllo", 'l'))
	fmt.Println(strings.ContainsRune("héllo", 'é'), strings.ContainsRune("abc", 'z'), strings.ContainsRune("世界", '界'))
	fmt.Println(strings.Title("hello wide world"), strings.Title("o'neil is_here x-y 3d"), strings.Title("héllo élan"))
	fmt.Println(strings.Title("ab　cd→ef１gh"))
	var b byte = 'o'
	fmt.Println(strings.IndexByte(s, b))
	r := '-'
	fmt.Println(strings.ContainsRune(s, r))
}
