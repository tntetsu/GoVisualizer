package main

import (
	"fmt"
	"strings"
)

func main() {
	// タイトル文字：ǆ（dž）は Ǆ でなく ǅ になる。ジョージア文字はそのまま
	fmt.Println(strings.Title("ǆungla ǉubav ǌ ǳ"))
	fmt.Println(strings.Title("ᾳ ᾀ ᾐ ᾠ ῃ ῳ"))
	fmt.Println(strings.Title("ა ბ ß ŉ"))
	// 区切り：U+0085 は空白、U+FEFF は空白ではない
	fmt.Println(strings.Title("a\u0085b c\uFEFFd"))
	// Unicode の大文字小文字の対応
	fmt.Println(strings.EqualFold("Kelvin", "Kelvin"))
	fmt.Println(strings.EqualFold("ſ", "S"), strings.EqualFold("ς", "Σ"), strings.EqualFold("ß", "ẞ"))
	fmt.Println(strings.EqualFold("ı", "I"), strings.EqualFold("İ", "i"), strings.EqualFold("ǅ", "ǆ"))
	fmt.Println(strings.EqualFold("ß", "SS"), strings.EqualFold("Straße", "STRASSE"))
}
