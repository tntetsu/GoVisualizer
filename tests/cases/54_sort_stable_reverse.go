package main

import (
	"fmt"
	"sort"
)

type Person struct {
	Name string
	Age  int
}

type ByAge []Person

func (a ByAge) Len() int           { return len(a) }
func (a ByAge) Less(i, j int) bool { return a[i].Age < a[j].Age }
func (a ByAge) Swap(i, j int)      { a[i], a[j] = a[j], a[i] }

// sort.Interface を埋め込み、Less だけを差し替える
type ByName struct {
	sort.Interface
	people []Person
}

func (b ByName) Less(i, j int) bool { return b.people[i].Name < b.people[j].Name }

// 呼んだ回数を数える（ポインタのレシーバ）
type Counter struct {
	data  []int
	calls int
}

func (c *Counter) Len() int           { return len(c.data) }
func (c *Counter) Less(i, j int) bool { c.calls++; return c.data[i] < c.data[j] }
func (c *Counter) Swap(i, j int)      { c.data[i], c.data[j] = c.data[j], c.data[i] }

func main() {
	people := []Person{{"Alice", 30}, {"Bob", 25}, {"Carol", 30}, {"Dave", 20}, {"Eve", 25}}

	// 安定な並べ方：同じ年齢の人は元の順のまま
	sort.Stable(ByAge(people))
	fmt.Println(people)

	// 逆順（Less の引数を入れ替える）
	sort.Sort(sort.Reverse(ByAge(people)))
	fmt.Println(people)
	sort.Stable(sort.Reverse(ByAge(people)))
	fmt.Println(people)

	// 埋め込んだインターフェースの Len・Swap を sort.Sort から呼ぶ
	sort.Sort(ByName{ByAge(people), people})
	fmt.Println(people)

	// sort.IntSlice などと組み合わせる
	nums := []int{5, 2, 8, 1, 9, 3, 7}
	sort.Sort(sort.Reverse(sort.IntSlice(nums)))
	fmt.Println(nums)
	words := []string{"pear", "fig", "apple", "kiwi"}
	sort.Sort(sort.Reverse(sort.StringSlice(words)))
	fmt.Println(words)

	// 長いデータ（安定な並べ方は 20 ずつの挿入ソートと併合。呼んだ回数も本物と同じ）
	c := &Counter{data: make([]int, 50)}
	seed := 3
	for i := range c.data {
		seed = (seed*17 + 5) % 101
		c.data[i] = seed % 9
	}
	sort.Stable(c)
	fmt.Println(c.data, c.calls)
	c.calls = 0
	sort.Sort(sort.Reverse(c))
	fmt.Println(c.data, c.calls)

	// 空・1 つ
	sort.Stable(ByAge(nil))
	one := ByAge{{"Zed", 1}}
	sort.Stable(sort.Reverse(one))
	fmt.Println(one, sort.IsSorted(ByAge(people)), sort.IsSorted(sort.Reverse(ByAge(people))))

	// 埋め込んだメソッドを直接呼ぶ・型の名前
	bn := ByName{ByAge(people), people}
	bn.Swap(0, 4)
	fmt.Println(bn.Len(), bn.Less(0, 1), people[0].Name)
	var r sort.Interface = sort.Reverse(sort.IntSlice(nums))
	fmt.Printf("%T %T %v\n", r, sort.IntSlice(nums), r.Less(0, 1))
	fs := sort.Float64Slice{2.5, -1, 3}
	sort.Sort(fs)
	fmt.Println(fs, sort.IsSorted(fs))

	// 埋め込んだ型（インターフェースでない）のメソッドを sort.Sort から呼ぶ
	ages := Ages{ByAge{{"P", 3}, {"Q", 1}, {"R", 2}}}
	sort.Sort(ages)
	ptrAges := PtrAges{&ByAge{{"S", 9}, {"T", 7}}}
	sort.Sort(ptrAges)
	ints := Ints{sort.IntSlice{4, 6, 5}}
	sort.Sort(sort.Reverse(ints))
	cnt := Wrapped{&Counter{data: []int{3, 1, 2}}}
	sort.Stable(cnt)
	fmt.Println(ages.ByAge, *ptrAges.ByAge, ints.IntSlice, cnt.data, cnt.calls)
	h := &Holder{Counter{data: []int{2, 9, 4}}}
	sort.Sort(h)
	fmt.Println(h.data, h.calls)
}

type Holder struct{ Counter }

type Ages struct{ ByAge }
type PtrAges struct{ *ByAge }
type Ints struct{ sort.IntSlice }
type Wrapped struct{ *Counter }
