// 誤りの文の左に代入した変数は「使った」に数えない（本物と同じく declared and not used も出す）
package main

func main() {
	x := 1
	x = undefinedThing
}
