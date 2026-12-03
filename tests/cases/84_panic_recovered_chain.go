package main

import "fmt"

// recover した後に、別の値で panic する（本物は古い順に並べ、recover したものに [recovered]）
func main() {
	defer func() {
		r := recover()
		fmt.Println("got:", r)
		panic(fmt.Sprint("again: ", r))
	}()
	defer func() {
		panic("second")
	}()
	defer func() {
		r := recover()
		fmt.Println("recovered:", r)
	}()
	var s []int
	fmt.Println(s[2])
}
