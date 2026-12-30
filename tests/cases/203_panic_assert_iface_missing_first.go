package main

type T struct{}

func (T) m() {}

// 足りないメソッドは、名前の順（大文字が先）で最初のもの
func main() {
	var i interface{} = T{}
	_ = i.(interface {
		m()
		b()
		M()
	})
}
