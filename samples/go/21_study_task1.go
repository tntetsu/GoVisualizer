// [Task 1] このコードにはバグがあります。
// 実行すると結果が [1 2 3 5 8 9] になりません。
// ツールを使ってバグの原因を見つけ、どの行を修正すべきか答えてください。

package main

import "fmt"

func selectionSort(arr []int) {
	n := len(arr)
	for i := 0; i < n-1; i++ {
		minIdx := i + 1
		for j := i + 1; j < n; j++ {
			if arr[j] < arr[minIdx] {
				minIdx = j
			}
		}
		temp := arr[i]
		arr[i] = arr[minIdx]
		arr[minIdx] = temp
	}
}

func main() {
	arr := []int{5, 3, 8, 1, 9, 2}
	selectionSort(arr)
	fmt.Println(arr)
}
