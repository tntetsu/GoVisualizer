package main

type Stringer interface {
	String() string
}

func main() {
	_ = (*Stringer).String
}
