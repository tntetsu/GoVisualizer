package main

import "fmt"

func main() {
	var n int
	for i := 0; i < 16; i++ {
		n = -1
		c, err := fmt.Scan(&n)
		fmt.Println("int", n, c, err)
	}
	var i8 int8
	var i32 int32
	var u uint
	var u8 uint8
	c, err := fmt.Scan(&i8)
	fmt.Println("int8", i8, c, err)
	c, err = fmt.Scan(&i32)
	fmt.Println("int32", i32, c, err)
	c, err = fmt.Scan(&u)
	fmt.Println("uint", u, c, err)
	c, err = fmt.Scan(&u)
	fmt.Println("uint", u, c, err)
	c, err = fmt.Scan(&u8)
	fmt.Println("uint8", u8, c, err)
	c, err = fmt.Scan(&u)
	fmt.Println("uint", u, c, err)
	c, err = fmt.Scan(&u)
	fmt.Println("uint", u, c, err)
	var f float64
	var f32 float32
	var s string
	for i := 0; i < 12; i++ {
		f = -1
		c, err = fmt.Scan(&f)
		fmt.Println("float", f, c, err)
	}
	c, err = fmt.Scan(&f, &s)
	fmt.Println("float+string", f, s, c, err)
	c, err = fmt.Scan(&f32)
	fmt.Println("float32", f32, c, err)
	c, err = fmt.Scan(&f32)
	fmt.Println("float32", f32, c, err)
	c, err = fmt.Scan(&n, &s)
	fmt.Println("int+string", n, s, c, err)
	c, err = fmt.Scan(&n)
	fmt.Println("end", n, c, err)
}
