package main

import (
	"fmt"
	"math"
	"sort"
	"strings"
	"unicode"
)

func main() {
	fmt.Println(strings.Replace("aaaa", "a", "b", 2), strings.Replace("aaaa", "a", "b", -1), strings.Replace("abc", "x", "y", 1))
	fmt.Println(strings.Count("five", ""), strings.HasSuffix("main.go", ".go"), strings.Index("chicken", "dmr"))
	fmt.Println(strings.Split("a b", ""), strings.ToUpper("héllo"), strings.TrimSpace("\t x \n"))
	fmt.Println(unicode.IsUpper('A'), unicode.IsLower('A'), unicode.IsLetter('1'), unicode.IsDigit('7'), unicode.IsSpace(' '))
	fmt.Println(string(unicode.ToUpper('q')), string(unicode.ToLower('Q')))
	fmt.Println(math.Pow(2, 10), math.Abs(-3.5), math.Ceil(1.2), math.Trunc(-1.7), math.Max(3, 7), math.Min(3, 7))
	fmt.Println(math.Mod(7, 3), math.Log(1), math.Sin(0), math.Cos(0), math.Hypot(3, 4), math.IsNaN(math.NaN()))
	fmt.Println(math.MaxInt8, math.MaxUint8, math.MinInt64, math.MaxInt32, math.MinInt32, math.E)
	fs := []float64{2.5, -1, 0.5}
	sort.Float64s(fs)
	ws := []string{"pear", "apple", "fig"}
	sort.Strings(ws)
	is := []int{3, 1, 2}
	sort.Ints(is[1:])
	fmt.Println(fs, ws, is)
}
