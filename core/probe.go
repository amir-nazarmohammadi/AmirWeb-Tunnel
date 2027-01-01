package main

import (
	"context"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"time"

	C "github.com/metacubex/mihomo/constant"
)

// Dial a numeric destination inside the selected adapter. A successful socket
// connect alone says nothing about credentials, forwarding or the return path.
type testDial func(context.Context, netip.AddrPort) (net.Conn, error)

func outboundDial(p C.Proxy) testDial {
	return func(ctx context.Context, dst netip.AddrPort) (net.Conn, error) {
		return p.DialContext(ctx, &C.Metadata{NetWork: C.TCP, DstIP: dst.Addr(), DstPort: dst.Port()})
	}
}

func requestTime(ctx context.Context, dial testDial, target string) (int64, error) {
	tr := &http.Transport{DisableKeepAlives: true, DialContext: func(ctx context.Context, _, addr string) (net.Conn, error) {
		dst, err := netip.ParseAddrPort(addr)
		if err != nil {
			return nil, err
		}
		return dial(ctx, dst)
	}}
	defer tr.CloseIdleConnections()
	req, err := http.NewRequestWithContext(ctx, "GET", target, nil)
	if err != nil {
		return nilDelay, err
	}
	start := time.Now()
	res, err := tr.RoundTrip(req)
	if err != nil {
		return nilDelay, err
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 400 {
		return nilDelay, invalid
	}
	return max(1, time.Since(start).Milliseconds()), nil
}

const nilDelay int64 = -1

func measure(ctx context.Context, dial testDial, only6 bool) (int64, string) {
	targets := []string{"https://1.1.1.1/cdn-cgi/trace", "https://8.8.8.8/"}
	if only6 {
		targets = []string{"https://[2606:4700:4700::1111]/cdn-cgi/trace", "https://[2001:4860:4860::8888]/"}
	}
	reason := "timeout"
	for _, url := range targets {
		check, cancel := context.WithTimeout(ctx, 5*time.Second)
		ms, err := requestTime(check, dial, url)
		cancel()
		if err == nil {
			return ms, ""
		}
		var unknown x509.UnknownAuthorityError
		var mismatch x509.HostnameError
		var invalidCert x509.CertificateInvalidError
		if errors.As(err, &unknown) || errors.As(err, &mismatch) || errors.As(err, &invalidCert) {
			reason = "certificate"
		}
		if ctx.Err() != nil {
			break
		}
	}
	return nilDelay, reason
}

func reportDelay(ctx context.Context, dial testDial, only6 bool) string {
	ms, reason := measure(ctx, dial, only6)
	fmt.Println("pong", ms)
	return reason
}
