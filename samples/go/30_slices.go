package main

import "fmt"

func main() {
	arr := [5]int{1, 2, 3, 4, 5}
	s := arr[1:3]
	fmt.Println(s, len(s), cap(s))
	s[0] = 20
	fmt.Println(arr)
	s = append(s, 40)
	fmt.Println(arr)
	t := []int{}
	for i := 0; i < 5; i++ {
		t = append(t, i)
		fmt.Println(len(t), cap(t))
	}
	u := t[:2]
	u = append(u, 99)
	fmt.Println(t, u)
}
