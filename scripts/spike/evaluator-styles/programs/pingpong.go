package main

import "fmt"

func worker(id int, jobs int, results int) {
	for {
		j := recv(jobs)
		if j == 0 {
			send(results, 0)
			return
		}
		fmt.Println(id, j)
		send(results, j*10)
	}
}

func main() {
	jobs := newChan()
	results := newChan()
	spawn(worker, 1, jobs, results)
	spawn(worker, 2, jobs, results)
	sum := 0
	for i := 1; i <= 4; i++ {
		send(jobs, i)
		sum += recv(results)
	}
	send(jobs, 0)
	recv(results)
	send(jobs, 0)
	recv(results)
	fmt.Println(sum)
}
