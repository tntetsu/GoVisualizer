package main

import (
	"errors"
	"fmt"
	"log"
	"os"
)

func check(n int) error {
	if n < 0 {
		return errors.New("negative")
	}
	return nil
}

func main() {
	log.SetFlags(0)
	log.SetPrefix("calc: ")
	total := 0
	for _, n := range []int{3, -1, 4} {
		if err := check(n); err != nil {
			log.Printf("skip %d: %v", n, err)
			continue
		}
		total += n
		fmt.Fprintln(os.Stderr, "added", n)
	}
	fmt.Println("total", total)
	log.SetFlags(log.Lshortfile | log.Lmsgprefix)
	log.Println("done")
	flags := log.Flags()
	prefix := log.Prefix()
	fmt.Println(flags, prefix)
}
