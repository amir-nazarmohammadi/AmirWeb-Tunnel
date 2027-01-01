package main

import (
	"context"
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	awg1 "github.com/metacubex/amneziawg-go/device_v1"
	C "github.com/metacubex/mihomo/constant"
	"github.com/metacubex/wireguard-go/conn"
	"github.com/metacubex/wireguard-go/device"
	"github.com/metacubex/wireguard-go/tun"
)

// Echo authenticated IPv4 UDP payloads on an in-memory peer. Swapping both
// endpoints preserves the IPv4 and UDP checksums. No host routing is changed.
type echoTun struct {
	packets chan []byte
	done    chan struct{}
	events  chan tun.Event
	once    sync.Once
}

func (d *echoTun) File() *os.File           { return nil }
func (d *echoTun) Name() (string, error)    { return "loopback", nil }
func (d *echoTun) MTU() (int, error)        { return 1280, nil }
func (d *echoTun) BatchSize() int           { return 1 }
func (d *echoTun) Events() <-chan tun.Event { return d.events }
func (d *echoTun) Close() error             { d.once.Do(func() { close(d.done); close(d.events) }); return nil }
func (d *echoTun) Read(bufs [][]byte, sizes []int, off int) (int, error) {
	select {
	case <-d.done:
		return 0, os.ErrClosed
	case b := <-d.packets:
		sizes[0] = copy(bufs[0][off:], b)
		return 1, nil
	}
}
func (d *echoTun) Write(bufs [][]byte, off int) (int, error) {
	for _, pkt := range bufs {
		b := append([]byte(nil), pkt[off:]...)
		if len(b) < 28 || b[0] != 0x45 || b[9] != 17 {
			continue
		}
		for i := 12; i < 16; i++ {
			b[i], b[i+4] = b[i+4], b[i]
		}
		b[20], b[21], b[22], b[23] = b[22], b[23], b[20], b[21]
		select {
		case d.packets <- b:
		case <-d.done:
			return 0, os.ErrClosed
		}
	}
	return len(bufs), nil
}

func TestPeerRoundTrip(t *testing.T) {
	for _, extra := range []string{"", "Jc = 3\nJmin = 15\nJmax = 38\nS1 = 2\nS2 = 4\nH1 = 51\nH2 = 52\nH3 = 53\nH4 = 54"} {
		name := "WireGuard"
		if extra != "" {
			name = "AmneziaWG"
		}
		t.Run(name, func(t *testing.T) {
			peer, _ := ecdh.X25519().GenerateKey(rand.Reader)
			client, _ := ecdh.X25519().GenerateKey(rand.Reader)
			b64 := base64.StdEncoding.EncodeToString
			d := &echoTun{make(chan []byte, 8), make(chan struct{}), make(chan tun.Event), sync.Once{}}
			var srv interface {
				Close()
				Up() error
				IpcGet() (string, error)
				IpcSet(string) error
			}
			logger := device.NewLogger(device.LogLevelSilent, "")
			if extra == "" {
				srv = device.NewDevice(d, conn.NewStdNetBind(), logger, 1)
			} else {
				srv = awg1.NewDevice(d, conn.NewStdNetBind(), logger, 1)
			}
			defer srv.Close()
			opts := strings.ToLower(strings.ReplaceAll(extra, " ", ""))
			if opts != "" {
				opts += "\n"
			}
			err := srv.IpcSet(fmt.Sprintf("private_key=%x\nlisten_port=0\n%spublic_key=%x\nallowed_ip=10.77.0.2/32\n", peer.Bytes(), opts, client.PublicKey().Bytes()))
			if err != nil {
				t.Fatal(err)
			}
			if err = srv.Up(); err != nil {
				t.Fatal(err)
			}
			state, err := srv.IpcGet()
			if err != nil {
				t.Fatal(err)
			}
			_, ports, _ := strings.Cut(state, "listen_port=")
			port, _, _ := strings.Cut(ports, "\n")
			if port == "" || port == "0" {
				t.Fatal("no local port")
			}
			raw := fmt.Sprintf("[Interface]\nPrivateKey = %s\nAddress = 10.77.0.2/32\nMTU = 1280\n%s\n[Peer]\nPublicKey = %s\nAllowedIPs = 0.0.0.0/0\nEndpoint = localhost:%s", b64(client.Bytes()), extra, b64(peer.PublicKey().Bytes()), port)
			cfg, err := profile(raw, 7, "127.0.0.1")
			if err != nil {
				t.Fatal(err)
			}
			proxy := cfg.Proxies[out]
			defer proxy.Close()
			dst := netip.MustParseAddrPort("10.77.0.1:99")
			ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
			defer cancel()
			pc, err := proxy.ListenPacketContext(ctx, &C.Metadata{NetWork: C.UDP, DstIP: dst.Addr(), DstPort: dst.Port()})
			if err != nil {
				t.Fatal(err)
			}
			defer pc.Close()
			// The TUN starts asynchronously. UDP may drop the first datagram.
			b := make([]byte, 128)
			for attempt := 0; attempt < 6; attempt++ {
				pc.SetDeadline(time.Now().Add(time.Second))
				if _, err = pc.WriteTo([]byte("tunnel-probe"), net.UDPAddrFromAddrPort(dst)); err != nil {
					t.Fatal(err)
				}
				n, _, e := pc.ReadFrom(b)
				if e == nil && string(b[:n]) == "tunnel-probe" {
					return
				}
				err = e
			}
			t.Fatal("missing peer response", err)
		})
	}
}

func TestHTTPProbe(t *testing.T) {
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(204) }))
	defer target.Close()
	direct := func(ctx context.Context, dst netip.AddrPort) (net.Conn, error) {
		return new(net.Dialer).DialContext(ctx, "tcp", dst.String())
	}
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	if ms, err := requestTime(ctx, direct, target.URL); err != nil || ms < 1 {
		t.Fatal(ms, err)
	}
	silent := func(context.Context, netip.AddrPort) (net.Conn, error) {
		a, b := net.Pipe()
		go func() { defer b.Close(); io.CopyN(io.Discard, b, 1) }()
		return a, nil
	}
	if ms, err := requestTime(ctx, silent, target.URL); err == nil || ms > 0 {
		t.Fatal("TCP-only endpoint counted as a real response")
	}
}
