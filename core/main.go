// AmirWeb Tunnel private client bridge. One process per session, no listeners
// except the operating system tunnel. Never accept arbitrary engine configs.
package main

import (
	"bufio"
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"github.com/metacubex/mihomo/common/convert"
	"github.com/metacubex/mihomo/config"
	C "github.com/metacubex/mihomo/constant"
	"github.com/metacubex/mihomo/hub/executor"
	"github.com/metacubex/mihomo/listener/sing_tun"
	"github.com/metacubex/mihomo/log"
	"github.com/metacubex/mihomo/tunnel"
	"github.com/metacubex/mihomo/tunnel/statistic"
	"net"
	"net/netip"
	"os"
	"strconv"
	"strings"
	"time"
)

var invalid = errors.New("invalid profile")

type fields = map[string]any

const out = "AmirWebExit"

func awg(raw string) (fields, []string, error) {
	opts := fields{}
	proxy := fields{"type": "wireguard", "udp": true}
	var peers []fields
	var peer fields
	var dns []string
	v3 := map[string]string{"headerprotectionkey": "header-protection-key", "contentpaddingaddition": "content-padding-addition", "rekeyaftertime": "rekey-after-time", "rekeytimeout": "rekey-timeout", "rejectaftertime": "reject-after-time", "keepalivetimeout": "keepalive-timeout", "maxhandshakeattempts": "max-handshake-attempts", "randomtrailers": "random-trailers", "disablecookies": "disable-cookies"}
	for _, line := range strings.Split(raw, "\n") {
		line, _, _ = strings.Cut(line, "#")
		line = strings.TrimSpace(line)
		switch strings.ToLower(line) {
		case "", "[interface]":
			continue
		case "[peer]":
			peer = fields{}
			peers = append(peers, peer)
			continue
		}
		k, v, ok := strings.Cut(line, "=")
		k = strings.ToLower(strings.TrimSpace(k))
		v = strings.TrimSpace(v)
		if !ok || v == "" {
			return nil, nil, invalid
		}
		if peer != nil {
			switch k {
			case "endpoint":
				h, p, err := net.SplitHostPort(v)
				if err != nil {
					return nil, nil, invalid
				}
				n, err := strconv.Atoi(p)
				if h == "" || err != nil || n < 1 || n > 65535 {
					return nil, nil, invalid
				}
				peer["server"], peer["port"] = h, n
				if len(peers) == 1 {
					proxy["server"], proxy["port"] = h, n
				}
			case "allowedips":
				routes, _ := peer["allowed-ips"].([]string)
				for _, a := range strings.Split(v, ",") {
					p, e := netip.ParsePrefix(strings.TrimSpace(a))
					if e != nil {
						return nil, nil, invalid
					}
					routes = append(routes, p.Masked().String())
				}
				peer["allowed-ips"] = routes
			case "publickey":
				peer["public-key"] = v
			case "presharedkey":
				peer["pre-shared-key"] = v
			case "persistentkeepalive":
				if v != "off" {
					proxy["persistent-keepalive"] = v
				}
			default:
				return nil, nil, invalid
			}
			continue
		}
		switch k {
		case "privatekey":
			proxy["private-key"] = v
		case "address":
			for _, a := range strings.Split(v, ",") {
				address, _, _ := strings.Cut(strings.TrimSpace(a), "/")
				ip, e := netip.ParseAddr(address)
				if e != nil {
					return nil, nil, invalid
				}
				if ip.Is4() {
					proxy["ip"] = address
				} else {
					proxy["ipv6"] = address
				}
			}
		case "dns":
			for _, a := range strings.Split(v, ",") {
				if ip, e := netip.ParseAddr(strings.TrimSpace(a)); e == nil {
					dns = append(dns, "udp://"+net.JoinHostPort(ip.String(), "53")+"#"+out)
				}
			}
		case "mtu":
			proxy["mtu"] = v
		case "listenport": // managed by the client bind
		case "jc", "jmin", "jmax", "s1", "s2", "s3", "s4", "h1", "h2", "h3", "h4", "i1", "i2", "i3", "i4", "i5", "j1", "j2", "j3", "itime":
			opts[k] = v
		default:
			key, ok := v3[k]
			if !ok {
				return nil, nil, invalid
			}
			opts["version"] = 3
			if k == "randomtrailers" || k == "disablecookies" {
				switch strings.ToLower(v) {
				case "true", "1", "on", "yes":
					opts[key] = true
				case "false", "0", "off", "no":
					opts[key] = false
				default:
					return nil, nil, invalid
				}
			} else {
				opts[key] = v
			}
		}
	}
	if len(peers) == 0 {
		return nil, nil, invalid
	}
	for _, p := range peers {
		if p["public-key"] == nil || p["allowed-ips"] == nil || p["server"] == nil {
			return nil, nil, invalid
		}
	}
	if len(opts) > 0 {
		proxy["amnezia-wg-option"] = opts
	}
	proxy["peers"] = peers
	return proxy, dns, nil
}

func profile(raw string, fd int, ip string) (*config.Config, error) {
	if len(raw) > 262144 || strings.ContainsAny(raw, "\x00\r") {
		return nil, invalid
	}
	var proxy fields
	var servers []string
	if strings.HasPrefix(raw, "[Interface]") {
		var err error
		proxy, servers, err = awg(raw)
		if err != nil {
			return nil, err
		}
	} else {
		scheme, _, _ := strings.Cut(raw, "://")
		if strings.Contains(raw, "\n") || (scheme != "vless" && scheme != "vmess" && scheme != "trojan" && scheme != "ss") {
			return nil, invalid
		}
		proxies, err := convert.ConvertsV2Ray([]byte(raw))
		if err != nil || len(proxies) != 1 {
			return nil, invalid
		}
		proxy = proxies[0]
		proxy["skip-cert-verify"] = false
		if proxy["network"] == "raw" {
			proxy["network"] = "tcp"
		}
	}
	proxy["name"] = out
	// Resolve the upstream once on the physical network before enabling routes.
	server, ok := proxy["server"].(string)
	if !ok || server == "" {
		return nil, invalid
	}
	if ip != "" {
		if _, err := netip.ParseAddr(ip); err != nil {
			return nil, invalid
		}
		if ps, ok := proxy["peers"].([]fields); ok {
			ps[0]["server"] = ip
		} else if proxy["type"] == "trojan" {
			if proxy["sni"] == nil {
				proxy["sni"] = server
			}
		} else if proxy["servername"] == nil {
			proxy["servername"] = server
		}
		proxy["server"] = ip
	}
	r := config.DefaultRawConfig()
	r.LogLevel = log.SILENT
	r.Proxy = []fields{proxy}
	r.Rule = []string{"MATCH," + out}
	r.Profile.StoreSelected = false
	r.Tun.Device = "AmirWeb"
	r.Tun.MTU = 1400
	r.Tun.Stack = C.TunGvisor
	r.Tun.FileDescriptor = fd
	r.Tun.AutoDetectInterface = fd == 0
	r.Tun.AutoRoute = fd == 0
	r.Tun.StrictRoute = fd == 0
	r.Tun.RecvMsgX = false
	r.DNS.Enable = true
	r.DNS.IPv6 = true
	r.DNS.DefaultNameserver = []string{"1.1.1.1", "8.8.8.8"}
	r.DNS.ProxyServerNameserver = []string{"system"}
	if len(servers) == 0 {
		servers = []string{"https://1.1.1.1/dns-query#" + out, "https://8.8.8.8/dns-query#" + out}
	}
	r.DNS.NameServer = servers
	return config.ParseRawConfig(r)
}

func verify(ctx context.Context, p C.Proxy) bool {
	for _, target := range []string{"https://www.gstatic.com/generate_204", "https://www.msftconnecttest.com/connecttest.txt"} {
		check, cancel := context.WithTimeout(ctx, 10*time.Second)
		_, err := p.URLTest(check, target, nil)
		cancel()
		if err == nil {
			return true
		}
		if ctx.Err() != nil {
			break
		}
	}
	return false
}
func run() string {
	log.SetLevel(log.SILENT)
	reader := bufio.NewScanner(os.Stdin)
	reader.Buffer(make([]byte, 4096), 400000)
	if !reader.Scan() {
		return "invalid"
	}
	b, err := base64.StdEncoding.DecodeString(reader.Text())
	if err != nil || !reader.Scan() {
		return "invalid"
	}
	ip := reader.Text()
	mode := ""
	if len(os.Args) == 2 {
		mode = os.Args[1]
	}
	fd := 0
	if mode != "check" && mode != "probe" {
		fd, err = getFD()
		if err != nil {
			return "descriptor"
		}
		if string(b) == "openprobe" {
			return openProbe(fd, ip)
		}
	}
	cfg, err := profile(string(b), fd, ip)
	if err != nil {
		return "invalid"
	}
	if mode == "check" {
		return "valid"
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	only6 := strings.HasPrefix(string(b), "[Interface]") && !strings.Contains(string(b), "0.0.0.0/0") && strings.Contains(string(b), "::/0")
	dial := outboundDial(cfg.Proxies[out])
	if mode == "probe" {
		return reportDelay(ctx, dial, only6)
	}
	checks := make(chan struct{}, 1)
	go func() {
		defer cancel()
		for reader.Scan() {
			if reader.Text() != "ping" {
				return
			}
			select {
			case checks <- struct{}{}:
			default:
			}
		}
	}()
	home, err := os.MkdirTemp("", "awt-")
	if err != nil {
		return "storage"
	}
	defer os.RemoveAll(home)
	C.SetHomeDir(home)
	executor.ApplyConfig(cfg, false)
	defer executor.Shutdown()
	opts := cfg.General.Tun
	opts.Enable = true
	listener, err := sing_tun.New(opts, tunnel.Tunnel)
	if err != nil {
		return "stack"
	}
	defer listener.Close()
	if fd > 0 {
		if result := reportDelay(ctx, dial, only6); result != "" {
			return result
		}
	} else if !verify(ctx, cfg.Proxies[out]) {
		return "timeout"
	}
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	checking := false
	done := make(chan struct{}, 1)
	for {
		tx, rx := statistic.DefaultManager.Total()
		fmt.Println("up", rx, tx)
		select {
		case <-ctx.Done():
			return ""
		case <-checks:
			if !checking {
				checking = true
				go func() { reportDelay(ctx, dial, only6); done <- struct{}{} }()
			}
		case <-done:
			checking = false
		case <-ticker.C:
		}
	}
}
func main() {
	defer func() {
		if recover() != nil {
			fmt.Println("failed")
		}
	}()
	if status := run(); status != "" {
		fmt.Println(status)
	}
}
