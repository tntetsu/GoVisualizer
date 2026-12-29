package main

import (
	"fmt"
	"os"
	"time"
)

type Ev struct {
	Name string
	At   time.Time
}

func main() {
	fmt.Println(time.Time{})
	var t time.Time
	fmt.Println(t)
	fmt.Println(t.IsZero())
	fmt.Printf("%v|%s|%q\n", t, t, t)
	s := fmt.Sprintf("%v", t)
	fmt.Println(s)
	_ = os.Exit
	fmt.Println(fmt.Errorf("at %v", t))
	fmt.Println(t.String())
	fmt.Println(Ev{"x", t})
	fmt.Printf("%+v\n", Ev{"x", t})
	p := &t
	fmt.Println(p.IsZero())
	fmt.Println([]time.Time{t})
	var d time.Duration
	fmt.Println(d, time.Duration(1500)*time.Millisecond)
}

type hidden struct {
	at time.Time
	n  int
}

func init() {
	fmt.Println(hidden{})
	fmt.Printf("%+v %T\n", hidden{}, time.Time{})
	var a any = time.Time{}
	fmt.Println(a, time.Time{} == time.Time{})
	u := <-time.After(0)
	fmt.Println(u.IsZero())
}
