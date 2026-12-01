package main

import "fmt"

type Node struct {
	Value int
	Next  *Node
}

func push(head *Node, value int) *Node {
	return &Node{Value: value, Next: head}
}

func main() {
	var head *Node
	for i := 1; i <= 4; i++ {
		head = push(head, i*10)
	}
	sum := 0
	for p := head; p != nil; p = p.Next {
		sum += p.Value
	}
	fmt.Println("sum =", sum)
}
