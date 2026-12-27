// 切り出しの範囲の外の panic の文面（負の数・3 つ組・文字列・配列・配列のポインタ）
package main

import "fmt"

func try(f func()) {
	defer func() { fmt.Println(recover()) }()
	f()
}

func main() {
	s := []int{1, 2, 3}
	a := [3]int{1, 2, 3}
	p := &a
	t := "abc"
	n, one, two, five := -1, 1, 2, 5
	for _, f := range []func(){
		func() { _ = s[n:] },
		func() { _ = s[:n] },
		func() { _ = s[:five] },
		func() { _ = s[five:] },
		func() { _ = s[two:one] },
		func() { _ = s[0:1:n] },
		func() { _ = s[0:1:five] },
		func() { _ = s[0:n:2] },
		func() { _ = s[0:five:3] },
		func() { _ = s[n:1:2] },
		func() { _ = s[two:one:3] },
		func() { _ = t[n:] },
		func() { _ = t[:n] },
		func() { _ = t[:five] },
		func() { _ = t[five:] },
		func() { _ = t[two:one] },
		func() { _ = a[n:] },
		func() { _ = a[:five] },
		func() { _ = a[:1:five] },
		func() { _ = p[:five] },
		func() { _ = p[two:one] },
	} {
		try(f)
	}
}
