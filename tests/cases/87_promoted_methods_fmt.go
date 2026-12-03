package main

import (
	"errors"
	"fmt"
)

type Inner struct{ N int }

func (i Inner) String() string { return fmt.Sprintf("Inner(%d)", i.N) }

type PInner struct{ N int }

func (p *PInner) String() string { return fmt.Sprintf("PInner(%d)", p.N) }

type Outer struct {
	Inner
	Label string
}

type OuterP struct {
	*PInner
	Label string
}

type OuterV struct {
	PInner
	Label string
}

type Deep struct {
	Outer
	X int
}

type MyErr struct{ Code int }

func (e MyErr) Error() string { return fmt.Sprintf("code %d", e.Code) }

type Wrapped struct {
	MyErr
	Extra string
}

type A struct{}

func (A) String() string { return "A" }

type B struct{}

func (B) String() string { return "B" }

type Both struct {
	A
	B
}

type Shadow struct {
	Inner
}

func (Shadow) String() string { return "Shadow" }

type ViaIface struct {
	fmt.Stringer
	K int
}

func main() {
	o := Outer{Inner{1}, "x"}
	fmt.Println(o)
	fmt.Printf("%v %s %+v\n", o, o, o)
	fmt.Println(&o)
	fmt.Println(OuterP{&PInner{2}, "y"})
	fmt.Println(OuterV{PInner{3}, "z"})
	fmt.Println(&OuterV{PInner{4}, "w"})
	fmt.Println(Deep{Outer{Inner{5}, "d"}, 6})
	fmt.Println(Both{})
	fmt.Println(Shadow{Inner{7}})
	fmt.Println(ViaIface{Inner{8}, 9})

	var err error = Wrapped{MyErr{42}, "e"}
	fmt.Println(err)
	fmt.Printf("%v|%s\n", Wrapped{MyErr{43}, "f"}, Wrapped{MyErr{44}, "g"})

	var x any = o
	if s, ok := x.(fmt.Stringer); ok {
		fmt.Println("Stringer:", s.String())
		f := s.String
		fmt.Println("value:", f())
	}
	_, ok := any(OuterV{}).(fmt.Stringer)
	fmt.Println("OuterV is Stringer:", ok)
	_, ok = any(&OuterV{}).(fmt.Stringer)
	fmt.Println("*OuterV is Stringer:", ok)
	_, ok = any(Both{}).(fmt.Stringer)
	fmt.Println("Both is Stringer:", ok)
	_, ok = any(Deep{}).(fmt.Stringer)
	fmt.Println("Deep is Stringer:", ok)
	e2, ok := any(Wrapped{MyErr{7}, ""}).(error)
	fmt.Println("Wrapped is error:", ok, e2)

	var me MyErr
	fmt.Println(errors.As(Wrapped{MyErr{9}, ""}, &me), me.Code)
}
