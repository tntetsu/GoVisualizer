package main

// nil のインターフェースの値を、名前のないインターフェース型に変換する（台帳 XR-084）
func main() {
	var i interface{}
	_ = i.(interface{ m() })
}
