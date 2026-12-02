package main

import "fmt"

type Shape interface{ Area() float64 }
type Rect struct{ W, H float64 }

func (r Rect) Area() float64 { return r.W * r.H }

type MyErr struct{ msg string }

func (e *MyErr) Error() string { return e.msg }

func describe(x interface{}) string {
	switch v := x.(type) {
	case nil:
		return "nil"
	case int:
		return fmt.Sprintf("int %d", v+1)
	case string, bool:
		return fmt.Sprintf("string or bool %v", v)
	case []int:
		return fmt.Sprintf("slice len %d", len(v))
	case Shape:
		return fmt.Sprintf("shape %.1f", v.Area())
	case error:
		return "error " + v.Error()
	default:
		return fmt.Sprintf("other %T", v)
	}
}

func main() {
	vals := []interface{}{nil, 3, "hi", true, []int{1, 2}, Rect{2, 3}, &MyErr{"bad"}, 2.5}
	for _, x := range vals {
		fmt.Println(describe(x))
	}
	var any interface{} = 7
	switch any.(type) {
	case int:
		fmt.Println("int!")
	}
	switch n := any.(type) {
	case int, float64:
		fmt.Printf("%T %v\n", n, n)
	}
	switch any = 8; t := any.(type) {
	default:
		fmt.Println("default", t)
	case string:
		fmt.Println("str")
	}
	var s Shape = Rect{1, 1}
	switch s.(type) {
	case Rect:
		fmt.Println("rect")
	}
	switch v := any.(type) {
	case int:
		if v > 5 {
			fmt.Println("big")
			break
		}
		fmt.Println("small")
	}
}
