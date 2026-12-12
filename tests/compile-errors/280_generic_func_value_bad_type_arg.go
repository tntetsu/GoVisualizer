// 総称関数の値の型引数が制約を満たさない（f := Max[string]）。位置は型引数（台帳 XR-055）
package main

func Max[T int | float64](a, b T) T {
	if a > b {
		return a
	}
	return b
}

func main() {
	f := Max[string]
	_ = f
}
