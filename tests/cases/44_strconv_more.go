package main

import (
	"fmt"
	"math"
	"strconv"
)

func pi(s string, base, bits int) {
	n, err := strconv.ParseInt(s, base, bits)
	fmt.Println(n, err)
}

func pf(s string) {
	f, err := strconv.ParseFloat(s, 64)
	fmt.Println(f, err)
}

func pb(s string) {
	b, err := strconv.ParseBool(s)
	fmt.Println(b, err)
}

func ff(x float64) {
	fmt.Println(strconv.FormatFloat(x, 'f', -1, 64), strconv.FormatFloat(x, 'f', 2, 64), strconv.FormatFloat(x, 'e', -1, 64),
		strconv.FormatFloat(x, 'E', 3, 64), strconv.FormatFloat(x, 'g', -1, 64), strconv.FormatFloat(x, 'G', 4, 64),
		strconv.FormatFloat(x, 'b', -1, 64), strconv.FormatFloat(x, 'x', -1, 64), strconv.FormatFloat(x, 'X', 3, 64),
		strconv.FormatFloat(x, 'x', 0, 64), strconv.FormatFloat(x, 'q', 2, 64))
}

func main() {
	// ParseInt：基数・ビットの幅・0 の基数の前置き・下線・あふれ
	pi("42", 10, 64)
	pi("-42", 10, 64)
	pi("+7", 10, 0)
	pi("ff", 16, 64)
	pi("FF", 16, 8)
	pi("-80", 16, 8)
	pi("-81", 16, 8)
	pi("0x1F", 0, 64)
	pi("0b101", 0, 64)
	pi("0o17", 0, 64)
	pi("017", 0, 64)
	pi("1_000", 0, 64)
	pi("1_000", 10, 64)
	pi("_1", 0, 64)
	pi("1__0", 0, 64)
	pi("zz", 36, 64)
	pi("9223372036854775807", 10, 64)
	pi("9223372036854775808", 10, 64)
	pi("-9223372036854775808", 10, 64)
	pi("-9223372036854775809", 10, 64)
	pi("99999999999999999999x", 10, 64)
	pi("", 10, 64)
	pi("+", 10, 64)
	pi("12a", 10, 64)
	pi("12", 1, 64)
	pi("12", 37, 64)
	pi("12", 10, 65)
	pi("12", 10, -1)
	pi("300", 10, 8)
	pi("-300", 10, 16)
	pi("0x", 0, 64)
	pi("0", 0, 64)
	pi("08", 0, 64)
	pi("héllo", 10, 64)
	pi("0x_1F", 0, 64)
	pi("0b1_0", 0, 64)
	pi("0x_", 0, 64)
	pi("0xg", 0, 64)

	// Atoi のエラーの文面（Quote と同じ引用）
	_, err := strconv.Atoi("a\tb")
	fmt.Println(err)
	_, err = strconv.Atoi("12345678901234567890")
	fmt.Println(err)

	// ParseFloat
	pf("3.14")
	pf("-0.5")
	pf("1e3")
	pf("1E-2")
	pf(".5")
	pf("5.")
	pf(".")
	pf("1e")
	pf("inf")
	pf("-Inf")
	pf("+infinity")
	pf("NaN")
	pf("nan")
	pf("+nan")
	pf("infx")
	pf("1e400")
	pf("-1e400")
	pf("1e-400")
	pf("0x1.8p3")
	pf("0x10")
	pf("0X1P-2")
	pf("1_000.5")
	pf("1__0")
	pf("abc")
	pf("")
	pf("+")
	pf("  1")
	pf("0.1")
	pf("0x1.fffffffffffff8p0")
	pf("0x1.00000000000008p0")
	pf("0x1.00000000000018p0")
	pf("0x1p-1075")
	pf("0x1.8p-1074")
	pf("0x1p1024")
	pf("0x_1.8p1")
	pf("-0x1.8p-1")
	f32, err := strconv.ParseFloat("0x1.000001p0", 32)
	fmt.Println(f32, err)
	f32, err = strconv.ParseFloat("0x1p128", 32)
	fmt.Println(f32, err)
	f32, err = strconv.ParseFloat("0x1p-150", 32)
	fmt.Println(f32, err)
	f32, err = strconv.ParseFloat("0.1", 32)
	fmt.Println(f32, err)
	f32, err = strconv.ParseFloat("1e39", 32)
	fmt.Println(f32, err)
	f32, err = strconv.ParseFloat("3.4e38", 32)
	fmt.Println(f32, err)

	// ParseBool
	pb("1")
	pb("t")
	pb("T")
	pb("TRUE")
	pb("true")
	pb("True")
	pb("0")
	pb("f")
	pb("F")
	pb("FALSE")
	pb("false")
	pb("False")
	pb("yes")
	pb("tRUE")
	pb("")

	// FormatInt
	fmt.Println(strconv.FormatInt(255, 2), strconv.FormatInt(255, 16), strconv.FormatInt(-255, 36), strconv.FormatInt(0, 8))
	fmt.Println(strconv.FormatInt(math.MinInt64, 10), strconv.FormatInt(math.MaxInt64, 16))
	var i8 int64 = -128
	fmt.Println(strconv.FormatInt(i8, 2))

	// FormatFloat
	ff(3.14159)
	ff(-0.0)
	ff(0)
	ff(1e21)
	ff(1e-7)
	ff(123456789)
	ff(0.1)
	ff(math.Inf(1))
	ff(math.Inf(-1))
	ff(math.NaN())
	ff(5e-324)
	ff(2.5)
	fmt.Println(strconv.FormatFloat(0.1, 'g', -1, 32), strconv.FormatFloat(0.1, 'f', 10, 32), strconv.FormatFloat(0.1, 'b', -1, 32),
		strconv.FormatFloat(0.1, 'x', -1, 32), strconv.FormatFloat(1.0, 'x', 1, 64), strconv.FormatFloat(1.96875, 'x', 1, 64))
	fmt.Println(strconv.FormatFloat(1e-310, 'x', -1, 64), strconv.FormatFloat(1e300, 'x', 2, 64), strconv.FormatFloat(0.000123, 'g', 2, 64))

	// Quote
	fmt.Println(strconv.Quote("hello"), strconv.Quote("tab\there"), strconv.Quote(`a"b\c`), strconv.Quote("héllo, 世界"))
	fmt.Println(strconv.Quote("\x00\x7f\u00a0\u00ad\u200b\U0001F600\U000E0001"), strconv.Quote("bad\xffbyte"), strconv.Quote("\a\b\f\n\r\v"))
	fmt.Println(strconv.Quote("'"), strconv.Quote(""))
	fmt.Printf("%q\n", "\u00a0\u2028")
}
