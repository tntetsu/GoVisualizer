package main

import "fmt"

type P struct {
	X int
	S string
}

type K struct{ A, B int }

func main() {
	fmt.Printf("%d|%s|%t|%e|%x\n", "s", 5, 1, 3, -255)
	fmt.Printf("%d %d\n", 1)
	fmt.Printf("%d\n", 1, 2, "x")
	fmt.Printf("%*d|%-*d|%08.3f|%+d|% d|%o|%O|%b|%#x|%#o\n", 5, 42, 4, 7, 3.14159, 5, 5, 8, 8, 5, 255, 8)
	fmt.Printf("%q|%U|%#U|%c|%5c|\n", 'é', 'é', 'é', 'x', 'y')
	fmt.Printf("%5v|%-4v|%x|%X|%s|%.3s|%q\n", []int{1, 22}, []string{"a"}, []byte("hi"), "hi", []byte("ab"), "hello", []string{"a\tb"})
	fmt.Printf("%.0f %.0f %.1f %.3g %G %E %10.4e %g %g\n", 0.5, 2.5, 0.25, 1234.5678, 1e-10, 123456.0, 3.14159, 1e21, 0.0)
	fmt.Printf("%T %T %T %T %T %T\n", map[string]int{}, func(int) bool { return true }, &P{}, nil, K{}, [2]bool{})
	fmt.Printf("%v %+v %#v\n", &P{1, "a"}, &P{2, "b"}, []int{1})
	fmt.Printf("%v %#v %v\n", map[K]string{{2, 1}: "b", {1, 2}: "a"}, map[string]int{"z": 1, "a": 2}, map[[2]int]bool{{2, 0}: true, {1, 9}: false})
	fmt.Printf("%v %d %s\n", [][]int{{1}, {2, 3}}, map[string][]int{"k": {1, 2}}, [2]string{"x", "y"})
	fmt.Printf("%6.2f|%-8.3f|%08d|%-08d|%x|%X\n", -3.14159, 2.0, -42, 7, "Go", 3735928559)
	fmt.Printf("%t %v %08.2f %+.2e\n", false, true, -1.5, 12345.678)
	fmt.Printf("%3d|%-3d|%03d|%.5d|%x\n", 12345, 1, -1, 42, uint8(255))
	var ip *int
	var e error
	var f func()
	var m map[string]int
	fmt.Printf("%v %v %v %v %d\n", ip, e, f == nil, m, []int(nil))
	fmt.Printf("%%|%5%|%c\n", 65)
	fmt.Println(fmt.Sprint(1, 2, "a", 3, "b", "c", 4.5, nil, true))
	fmt.Print(1, 2, "\n")
	fmt.Print("a", 1, 2, "b\n")
}
