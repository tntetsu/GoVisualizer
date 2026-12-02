package main

import (
	"errors"
	"fmt"
)

var ErrNotFound = errors.New("not found")

type MyErr struct {
	Code int
}

func (e MyErr) Error() string {
	return fmt.Sprintf("code %d", e.Code)
}

type Wrapper struct {
	Op  string
	Err error
}

func (w *Wrapper) Error() string {
	return w.Op + ": " + w.Err.Error()
}

func (w *Wrapper) Unwrap() error {
	return w.Err
}

type Temp struct{}

func (t Temp) Error() string { return "temp" }

func (t Temp) Is(target error) bool {
	return target == ErrNotFound
}

type ListErr struct {
	Items []string
}

func (l ListErr) Error() string { return fmt.Sprint(l.Items) }

type Multi struct {
	errs []error
}

func (m *Multi) Error() string {
	return "multi"
}

func (m *Multi) Unwrap() []error {
	return m.errs
}

func find(key string) error {
	if key == "" {
		return fmt.Errorf("find %q: %w", key, ErrNotFound)
	}
	return nil
}

func main() {
	err := find("")
	fmt.Println(err)
	fmt.Println(errors.Is(err, ErrNotFound))
	fmt.Println(errors.Unwrap(err) == ErrNotFound)
	fmt.Println(errors.Unwrap(errors.Unwrap(err)))
	fmt.Printf("%T\n", err)
	fmt.Printf("%v|%s|%q\n", err, err, err)

	e2 := fmt.Errorf("layer2: %w", err)
	fmt.Println(e2, errors.Is(e2, ErrNotFound))

	other := errors.New("not found")
	fmt.Println(errors.Is(e2, other))

	e3 := fmt.Errorf("plain: %v", ErrNotFound)
	fmt.Println(e3, errors.Is(e3, ErrNotFound), errors.Unwrap(e3))
	fmt.Printf("%T\n", e3)

	var w error = &Wrapper{"open", MyErr{404}}
	fmt.Println(w, errors.Is(w, MyErr{404}), errors.Is(w, MyErr{500}))
	fmt.Println(errors.Unwrap(w))

	e4 := fmt.Errorf("a %w b %w", ErrNotFound, MyErr{1})
	fmt.Println(e4, errors.Is(e4, MyErr{1}), errors.Is(e4, ErrNotFound), errors.Unwrap(e4))
	fmt.Printf("%T\n", e4)

	fmt.Println(errors.Is(Temp{}, ErrNotFound), errors.Is(fmt.Errorf("x: %w", Temp{}), ErrNotFound))
	fmt.Println(errors.Is(nil, nil), errors.Is(nil, ErrNotFound), errors.Is(err, nil))
	fmt.Println(errors.Unwrap(nil))

	e5 := fmt.Errorf("bad %w", 42)
	fmt.Println(e5, errors.Unwrap(e5))
	fmt.Println(fmt.Sprintf("s %w", ErrNotFound))
	var nilErr error
	e6 := fmt.Errorf("nil %w", nilErr)
	fmt.Println(e6, errors.Unwrap(e6) == nil)

	le := fmt.Errorf("list: %w", ListErr{[]string{"a"}})
	fmt.Println(le, errors.Is(le, ListErr{[]string{"a"}}))
	var m error = &Multi{[]error{nil, MyErr{7}, ErrNotFound}}
	is1 := errors.Is(m, ErrNotFound)
	is2 := errors.Is(m, MyErr{7})
	is3 := errors.Is(m, MyErr{8})
	fmt.Println(is1, is2, is3, errors.Unwrap(m))
	if errors.Is(fmt.Errorf("deep: %w", m), MyErr{7}) {
		fmt.Println("deep ok")
	}
}
