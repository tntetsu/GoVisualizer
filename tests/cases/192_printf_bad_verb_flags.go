package main

import "fmt"

type S string

func main() {
	fmt.Printf("%.5z|%5z|%-5z|%05z|%+z|\n", 4, 1, 2, 3, 5)
	fmt.Printf("%.2d|%6.2d|%8.3z|%z|%.1z|\n", "abc", 2.5, 3.14159, true, "xyz")
	fmt.Printf("%5t|%.3t|%5d|%s|%s|%d\n", 1, "abcdef", true, 7, 1.5, S("q"))
	fmt.Printf("%!|%z|%d|%s\n", 1, []int{1}, []string{"a"}, map[string]int{"a": 1})
	fmt.Printf("%d %s %t\n", nil, nil, nil)
	var e error
	fmt.Printf("%d|%5.1q|%c|%U|%e\n", e, 'x', "s", "u", "f")
	fmt.Printf("%[3]d|%[0]d|%[x]d|%[]d\n", 1, 2)
	fmt.Printf("%[1d|%d\n", 1, 2)
	fmt.Printf("%[2]*[1]d|%[1]*d|%.[1]*f|%[2]*.[1]*[3]f|\n", 5, 4, 3.14159)
	fmt.Printf("%*d|%.*d|%.*d|%*d|%[2]", "x", 1, -1, 5, "p", 6, 2000000, 7)
	fmt.Println()
	fmt.Printf("%5%|%[1]%|%20000000d|", 1)
	fmt.Println()
}
