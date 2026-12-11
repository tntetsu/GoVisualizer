// 埋め込んだ構造体のポインタのレシーバのメソッドを、外側のポインタ・値・関数の戻り値・2 段の埋め込み・埋め込んだポインタから呼ぶ（台帳 XR-046）
package main

import "fmt"

type Inner struct{ s string }

func (h *Inner) Say()          { fmt.Println("say:", h.s) }
func (h *Inner) Set(s string)  { h.s = s }
func (h Inner) Get() string    { return h.s }

type Mid struct{ Inner }

type Outer struct {
	Mid
	n int
}

type Top struct{ *Mid }

type Sayer interface{ Say() }

func newOuter() *Outer { return &Outer{} }

func main() {
	m := new(Outer)
	m.Set("a")
	m.Say()
	fmt.Println(m.Get(), m.s)
	p := &Outer{}
	p.Set("b")
	f := p.Say
	p.Set("c")
	f()
	newOuter().Set("x")
	newOuter().Say()
	var o Outer
	o.Set("d")
	o.Say()
	t := Top{&Mid{}}
	t.Set("e")
	t.Say()
	var s Sayer = m
	s.Say()
	g := (*Outer).Set
	g(m, "z")
	m.Say()
}
