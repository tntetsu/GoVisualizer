// ゼロ値の strconv.NumError の Error()：Err が nil なので、本物と同じく nil の参照の panic（ADR-012 の追記）
package main

import (
	"errors"
	"fmt"
	"strconv"
)

func main() {
	e := strconv.NumError{Func: "F", Num: "x", Err: errors.New("bad")}
	fmt.Println(e.Error())
	fmt.Println(e.Unwrap())
	var z strconv.NumError
	fmt.Println(z.Unwrap())
	fmt.Println(z.Error())
}
