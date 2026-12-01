package main

import "fmt"

type Node struct {
	Value int
	Left  *Node
	Right *Node
}

func insert(tree *Node, value int) *Node {
	if tree == nil {
		return &Node{Value: value}
	}
	if value < tree.Value {
		tree.Left = insert(tree.Left, value)
	} else {
		tree.Right = insert(tree.Right, value)
	}
	return tree
}

func inorder(tree *Node) {
	if tree == nil {
		return
	}
	inorder(tree.Left)
	fmt.Print(tree.Value, " ")
	inorder(tree.Right)
}

func main() {
	var root *Node
	for _, v := range []int{5, 3, 8, 1, 4, 9} {
		root = insert(root, v)
	}
	inorder(root)
	fmt.Println()
}
