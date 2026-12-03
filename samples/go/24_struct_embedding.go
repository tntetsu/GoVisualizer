package main

import "fmt"

type Speaker interface {
	Speak() string
}

type Animal struct {
	Name string
}

func (a Animal) Speak() string {
	return a.Name + " makes a sound."
}

func (a *Animal) Rename(name string) {
	a.Name = name
}

type Dog struct {
	Animal
	Tricks []string
}

func (d *Dog) Learn(trick string) {
	d.Tricks = append(d.Tricks, trick)
}

func (d Dog) Speak() string {
	return d.Name + " barks."
}

func main() {
	d := Dog{Animal: Animal{Name: "Rex"}}
	d.Learn("sit")
	d.Learn("roll")
	fmt.Println(d.Speak(), len(d.Tricks))
	fmt.Println(d.Animal.Speak())
	d.Rename("Max")
	a := Animal{Name: "Generic"}
	speakers := []Speaker{a, d}
	for _, s := range speakers {
		fmt.Println(s.Speak())
	}
}
