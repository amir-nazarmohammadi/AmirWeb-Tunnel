package main

import (
	"context"
	"net"
	"net/netip"
	"syscall"

	"github.com/metacubex/gvisor/pkg/tcpip"
	"github.com/metacubex/gvisor/pkg/tcpip/adapters/gonet"
	"github.com/metacubex/gvisor/pkg/tcpip/header"
	"github.com/metacubex/gvisor/pkg/tcpip/link/fdbased"
	"github.com/metacubex/gvisor/pkg/tcpip/network/ipv4"
	"github.com/metacubex/gvisor/pkg/tcpip/network/ipv6"
	"github.com/metacubex/gvisor/pkg/tcpip/stack"
	"github.com/metacubex/gvisor/pkg/tcpip/transport/tcp"
)

// Only the probe uses a datagram socket pair in place of a system TUN.
// OpenVPN owns the other end. No device routes are installed for a ping.
func openProbe(fd int, local string) string {
	defer syscall.Close(fd)
	prefix, err := netip.ParsePrefix(local)
	if err != nil {
		return "invalid"
	}
	addr := prefix.Addr()
	proto, route := ipv4.ProtocolNumber, header.IPv4EmptySubnet
	if addr.Is6() {
		proto, route = ipv6.ProtocolNumber, header.IPv6EmptySubnet
	}
	ep, err := fdbased.New(&fdbased.Options{FDs: []int{fd}, MTU: 1280, ProcessorsPerChannel: 1})
	if err != nil {
		return "stack"
	}
	s := stack.New(stack.Options{
		NetworkProtocols:   []stack.NetworkProtocolFactory{ipv4.NewProtocol, ipv6.NewProtocol},
		TransportProtocols: []stack.TransportProtocolFactory{tcp.NewProtocol},
	})
	defer s.Close()
	if s.CreateNIC(1, ep) != nil {
		return "stack"
	}
	a := tcpip.ProtocolAddress{Protocol: proto, AddressWithPrefix: tcpip.AddrFromSlice(addr.AsSlice()).WithPrefix()}
	if s.AddProtocolAddress(1, a, stack.AddressProperties{}) != nil {
		return "stack"
	}
	s.SetRouteTable([]tcpip.Route{{Destination: route, NIC: 1}})
	return reportDelay(context.Background(), func(ctx context.Context, dst netip.AddrPort) (net.Conn, error) {
		c, e := gonet.DialContextTCP(ctx, s, tcpip.FullAddress{NIC: 1, Addr: tcpip.AddrFromSlice(dst.Addr().AsSlice()), Port: dst.Port()}, proto)
		if e != nil {
			return nil, e
		}
		return c, nil
	}, addr.Is6())
}
