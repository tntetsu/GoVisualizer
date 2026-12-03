// [Warm-up] 階乗（繰り返し版）
// Run してからステップを進め、result の値がどう変化するか確認してください。
// いくつかのビューを切り替えて、使い方に慣れましょう。

package main

import "fmt"

func factorial(n int) int {
	result := 1
	for i := 1; i <= n; i++ {
		result = result * i
	}
	return result
}

func main() {
	fmt.Println(factorial(5))
}
