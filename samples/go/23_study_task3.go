// [Task 3] 外側のループの 2 回目（i = 1）が完了した直後、
// スライス arr の中身はどうなっていますか？
// （最終結果ではなく、途中の状態を答えてください）

package main

func bubbleSort(arr []int) {
	n := len(arr)
	for i := 0; i < n-1; i++ {
		for j := 0; j < n-1-i; j++ {
			if arr[j] > arr[j+1] {
				temp := arr[j]
				arr[j] = arr[j+1]
				arr[j+1] = temp
			}
		}
	}
}

func main() {
	arr := []int{5, 3, 8, 1, 9}
	bubbleSort(arr)
}
