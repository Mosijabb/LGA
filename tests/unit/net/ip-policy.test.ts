import { describe, expect, it } from "vitest";

import { ipBlockReason, ipFamily, parseIpv6 } from "@/lib/net/ip-policy";

describe("ipBlockReason", () => {
  it.each([
    ["0.0.0.0"],
    ["10.1.2.3"],
    ["100.64.0.1"],
    ["100.100.100.200"], // Alibaba metadata (CGNAT)
    ["127.0.0.1"],
    ["127.255.255.254"],
    ["169.254.169.254"], // AWS/GCP/Azure metadata
    ["168.63.129.16"], // Azure wireserver
    ["172.16.0.1"],
    ["172.31.255.255"],
    ["192.0.0.8"],
    ["192.0.2.1"],
    ["192.88.99.1"],
    ["192.168.1.1"],
    ["198.18.0.1"],
    ["198.51.100.7"],
    ["203.0.113.9"],
    ["224.0.0.1"],
    ["239.255.255.250"],
    ["240.0.0.1"],
    ["255.255.255.255"],
  ])("blocks IPv4 %s", (ip) => {
    expect(ipBlockReason(ip)).not.toBeNull();
  });

  it.each([["8.8.8.8"], ["1.1.1.1"], ["93.184.216.34"], ["172.32.0.1"], ["100.128.0.1"], ["11.0.0.1"]])(
    "allows public IPv4 %s",
    (ip) => {
      expect(ipBlockReason(ip)).toBeNull();
    }
  );

  it.each([
    ["::"],
    ["::1"],
    ["::ffff:127.0.0.1"], // IPv4-mapped
    ["::ffff:8.8.8.8"], // mapped is blocked outright, even when the IPv4 is public
    ["::ffff:7f00:1"],
    ["::127.0.0.1"], // IPv4-compatible
    ["::ffff:0:10.0.0.1"], // SIIT
    ["64:ff9b::127.0.0.1"], // NAT64 to loopback
    ["64:ff9b::a9fe:a9fe"], // NAT64 to 169.254.169.254
    ["64:ff9b:1::1"],
    ["100::1"],
    ["2001::1"], // Teredo
    ["2001:db8::1"],
    ["2002:7f00:1::1"], // 6to4 embedding 127.0.0.1
    ["fc00::1"],
    ["fd00:ec2::254"], // AWS IPv6 metadata
    ["fe80::1"],
    ["fe80::1%eth0"],
    ["fec0::1"],
    ["ff02::1"],
  ])("blocks IPv6 %s", (ip) => {
    expect(ipBlockReason(ip)).not.toBeNull();
  });

  it("blocks IPv6 outside global unicast 2000::/3", () => {
    expect(ipBlockReason("4000::1")).toBe("not_global");
    expect(ipBlockReason("1::1")).toBe("not_global");
  });

  it.each([["2606:4700:4700::1111"], ["2a00:1450:4001:80b::200e"], ["64:ff9b::808:808"]])(
    "allows public IPv6 %s (incl. NAT64 to a public IPv4)",
    (ip) => {
      expect(ipBlockReason(ip)).toBeNull();
    }
  );

  it("blocks anything that is not a canonical IP literal", () => {
    expect(ipBlockReason("localhost")).toBe("invalid_ip");
    expect(ipBlockReason("0x7f.0.0.1")).toBe("invalid_ip");
    expect(ipBlockReason("2130706433")).toBe("invalid_ip");
    expect(ipBlockReason("127.000.000.001")).toBe("invalid_ip");
    expect(ipBlockReason("1:2:3:4:5:6:7:8:9")).toBe("invalid_ip");
  });
});

describe("parsers", () => {
  it("parses compressed and embedded-IPv4 IPv6 forms", () => {
    expect(parseIpv6("::1")).toBe(BigInt(1));
    expect(parseIpv6("[::1]")).toBe(BigInt(1));
    expect(parseIpv6("::ffff:1.2.3.4")).toBe(parseIpv6("::ffff:102:304"));
    expect(parseIpv6("1::2::3")).toBeNull();
  });

  it("reports the family", () => {
    expect(ipFamily("1.2.3.4")).toBe(4);
    expect(ipFamily("::1")).toBe(6);
    expect(ipFamily("example.com")).toBe(0);
  });
});
