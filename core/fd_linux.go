package main

import (
	"net"
	"os"
	"syscall"
	"time"
)

func getFD() (int, error) {
	if len(os.Args) != 2 {
		return 0, invalid
	}
	c, e := net.DialTimeout("unix", os.Args[1], 5*time.Second)
	if e != nil {
		return 0, e
	}
	defer c.Close()
	c.SetReadDeadline(time.Now().Add(25 * time.Second))
	control := make([]byte, syscall.CmsgSpace(4))
	_, n, flags, _, e := c.(*net.UnixConn).ReadMsgUnix(make([]byte, 1), control)
	if e != nil {
		return 0, e
	}
	if flags&syscall.MSG_CTRUNC != 0 {
		return 0, invalid
	}
	m, e := syscall.ParseSocketControlMessage(control[:n])
	if e != nil || len(m) != 1 {
		return 0, invalid
	}
	fds, e := syscall.ParseUnixRights(&m[0])
	if e != nil || len(fds) != 1 || fds[0] < 3 {
		return 0, invalid
	}
	return fds[0], nil
}
