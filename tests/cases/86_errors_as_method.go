package main

import (
	"errors"
	"fmt"
)

type NotFound struct {
	Name string
}

func (e *NotFound) Error() string {
	return "not found: " + e.Name
}

// LegacyErr は As のメソッドで、*NotFound にもなれる
type LegacyErr struct {
	Code int
}

func (e LegacyErr) Error() string {
	return fmt.Sprintf("legacy %d", e.Code)
}

func (e LegacyErr) As(target any) bool {
	fmt.Println("As called:", e.Code)
	if p, ok := target.(**NotFound); ok {
		*p = &NotFound{Name: fmt.Sprint("code", e.Code)}
		return true
	}
	return false
}

// Refuse は As を持つが、いつも false を返す
type Refuse struct{}

func (Refuse) Error() string        { return "refuse" }
func (Refuse) As(target any) bool { fmt.Println("Refuse.As"); return false }

// WrongAs は形の違う As を持つ（errors.As は使わない）
type WrongAs struct{}

func (WrongAs) Error() string          { return "wrong" }
func (WrongAs) As(target error) bool { fmt.Println("never"); return true }

func main() {
	var nf *NotFound

	// As のメソッドが *target を埋める
	err := LegacyErr{Code: 7}
	fmt.Println(errors.As(err, &nf), nf)

	// 包んだ先の As も使う
	nf = nil
	wrapped := fmt.Errorf("outer: %w", LegacyErr{Code: 9})
	fmt.Println(errors.As(wrapped, &nf), nf)

	// 型が代入できるなら、As は呼ばない
	var le LegacyErr
	fmt.Println(errors.As(wrapped, &le), le.Code)

	// As が false なら、鎖をたどり続ける（%w が 2 つ）
	nf = nil
	joined := fmt.Errorf("%w; %w", Refuse{}, &NotFound{Name: "x"})
	fmt.Println(errors.As(joined, &nf), nf)

	// 見つからない
	nf = nil
	fmt.Println(errors.As(Refuse{}, &nf), nf == nil)

	// 形の違う As は使わない
	fmt.Println(errors.As(WrongAs{}, &nf), nf == nil)

	// target がインターフェースのポインタ
	var se interface{ Error() string }
	fmt.Println(errors.As(Refuse{}, &se), se)
}
