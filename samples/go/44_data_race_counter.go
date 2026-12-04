// データ競合：2 つのゴルーチンが、同期なしで同じ変数 count を読み書きします。
// この画面の既定の切り替え方（止まる所だけで切り替える）では結果は 6 になりますが、
// 本物の Go では読む・書くの間に別のゴルーチンが割り込むと、書き込みが失われることがあります。
// 結果が正しくても危ないので、画面は競合の候補に印を付けます（本物の go run -race と同じ考え方）。
// 設定で切り替えを「文ごと」にすると、書き込みが失われる様子を見られます。
// 後半の safe は sync.Mutex で守っているので、印は付きません。

package main

import (
	"fmt"
	"sync"
)

var (
	count int // 守られていない
	safe  int // mu で守る
	mu    sync.Mutex
)

func addUnsafe(wg *sync.WaitGroup) {
	defer wg.Done()
	for i := 0; i < 3; i++ {
		tmp := count    // 読む
		count = tmp + 1 // 書く
	}
}

func addSafe(wg *sync.WaitGroup) {
	defer wg.Done()
	for i := 0; i < 3; i++ {
		mu.Lock()
		safe++
		mu.Unlock()
	}
}

func main() {
	var wg sync.WaitGroup
	for g := 0; g < 2; g++ {
		wg.Add(2)
		go addUnsafe(&wg)
		go addSafe(&wg)
	}
	wg.Wait()
	fmt.Println("count", count)
	fmt.Println("safe", safe)
}
