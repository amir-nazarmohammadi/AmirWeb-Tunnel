package main

import (
	"context"
	"encoding/base64"
	"fmt"
	C "github.com/metacubex/mihomo/constant"
	"github.com/metacubex/mihomo/log"
	"io"
	"net"
	"net/netip"
	"testing"
	"time"
)

// Exercise the VLESS client using an in-process loopback fixture. No route changes.
func TestLocalVLESS(t *testing.T) {
	log.SetLevel(log.SILENT)
	l, e := net.Listen("tcp4", "127.0.0.1:0")
	if e != nil {
		t.Fatal(e)
	}
	defer l.Close()
	go func() {
		c, e := l.Accept()
		if e != nil {
			return
		}
		defer c.Close()
		c.SetDeadline(time.Now().Add(4 * time.Second))
		b := make([]byte, 30)
		if _, e = io.ReadFull(c, b); e != nil || string(b[26:]) != "ping" {
			return
		}
		c.Write([]byte{0, 0, 'p', 'o', 'n', 'g'})
	}()
	cfg, e := profile("vless://c12997e3-24da-4a2d-8596-f0a11fe044d8@"+l.Addr().String()+"?type=tcp&encryption=none", 0, "")
	if e != nil {
		t.Fatal(e)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	conn, e := cfg.Proxies[out].DialContext(ctx, &C.Metadata{NetWork: C.TCP, DstIP: netip.MustParseAddr("192.0.2.1"), DstPort: 80})
	if e != nil {
		t.Fatal(e)
	}
	defer conn.Close()
	conn.SetDeadline(time.Now().Add(4 * time.Second))
	if _, e = conn.Write([]byte("ping")); e != nil {
		t.Fatal(e)
	}
	r := make([]byte, 4)
	if _, e = io.ReadFull(conn, r); e != nil || string(r) != "pong" {
		t.Fatal("round trip failed", e)
	}
}
func TestLocalAWG(t *testing.T) {
	log.SetLevel(log.SILENT)
	for _, extra := range []string{"", "S3 = 0\nS4 = 0\nI1 = <r 2>", "S3 = 0\nS4 = 0\nRandomTrailers = on\nDisableCookies = off"} {
		l, e := net.ListenPacket("udp4", "127.0.0.1:0")
		if e != nil {
			t.Fatal(e)
		}
		defer l.Close()
		key := func(n byte) string {
			k := make([]byte, 32)
			for j := range k {
				k[j] = n
			}
			return base64.StdEncoding.EncodeToString(k)
		}
		cfg, e := profile(fmt.Sprintf("[Interface]\nPrivateKey = %s\nAddress = 10.77.0.2/32\nMTU = 1280\nJc = 4\nJmin = 8\nJmax = 30\nS1 = 0\nS2 = 0\nH1 = 1\nH2 = 2\nH3 = 3\nH4 = 4\n%s\n[Peer]\nPublicKey = %s\nAllowedIPs = 0.0.0.0/0\nEndpoint = %s", key(3), extra, key(9), l.LocalAddr()), 0, "")
		if e != nil {
			t.Fatal(e)
		}
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		done := make(chan error, 1)
		go func() {
			c, e := cfg.Proxies[out].DialContext(ctx, &C.Metadata{NetWork: C.TCP, DstIP: netip.MustParseAddr("192.0.2.1"), DstPort: 80})
			if c != nil {
				c.Close()
			}
			done <- e
		}()
		l.SetReadDeadline(time.Now().Add(3 * time.Second))
		n, _, e := l.ReadFrom(make([]byte, 2048))
		cancel()
		err := <-done
		if e != nil || n == 0 {
			t.Errorf("no loopback packet %s %v", extra, err)
		}
		cfg.Proxies[out].Close()
	}
}
func TestRejectRawCommands(t *testing.T) {
	for _, s := range []string{"direct://localhost", "[Interface]\nPostUp = bad", "vless://invalid\nss://x"} {
		if _, e := profile(s, 0, ""); e == nil {
			t.Fatal("unexpected input")
		}
	}
}
