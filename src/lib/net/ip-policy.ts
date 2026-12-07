// ---------------------------------------------------------------------------
// Outbound IP policy (SSRF protection)
// ---------------------------------------------------------------------------
// Pure, dependency-free classification of IPv4/IPv6 addresses. `ipBlockReason`
// returns a short machine reason when an address must never be contacted by a
// server-side fetch of a user-supplied URL, or null when it is a public unicast
// address. Modelled on Atelier's `safe_http.ip_block_reason`.
//
// Policy:
// - IPv4: every special-purpose range (RFC 6890 and friends) is blocked:
//   "this network", RFC 1918, CGNAT, loopback, link-local (cloud metadata
//   169.254.169.254), Azure wireserver 168.63.129.16, IETF/TEST-NET/benchmark
//   ranges, 6to4 relay, multicast, reserved and broadcast.
// - IPv6: only global unicast (2000::/3) is allowed, minus the special ranges
//   inside it (Teredo/IETF 2001::/23, documentation, 6to4 2002::/16).
//   IPv4-mapped (::ffff:a.b.c.d), IPv4-compatible, SIIT, unique-local
//   (fc00::/7, incl. AWS fd00:ec2::254), link-local, site-local and multicast
//   are blocked. The NAT64 well-known prefix 64:ff9b::/96 is judged by the IPv4
//   address it embeds (legitimate on IPv6-only networks with DNS64).
// - Anything that does not parse, or carries a zone id (fe80::1%eth0), is blocked.

type Family = 4 | 6;

interface Cidr {
  family: Family;
  base: bigint;
  prefix: number;
  reason: string;
}

/** Parse a dotted-quad IPv4 address (strict: 4 decimal octets, no leading zeros). */
export function parseIpv4(input: string): bigint | null {
  const parts = input.split(".");
  if (parts.length !== 4) return null;
  let value = BigInt(0);
  for (const part of parts) {
    if (!/^(0|[1-9][0-9]{0,2})$/.test(part)) return null;
    const n = Number(part);
    if (n > 255) return null;
    value = (value << BigInt(8)) | BigInt(n);
  }
  return value;
}

/** Parse an IPv6 address (with optional embedded IPv4 tail). Zone ids are rejected. */
export function parseIpv6(input: string): bigint | null {
  let text = input;
  if (text.startsWith("[") && text.endsWith("]")) text = text.slice(1, -1);
  if (text.includes("%")) return null; // zone id: scoped addresses are never allowed
  if (!/^[0-9a-fA-F:.]+$/.test(text) || !text.includes(":")) return null;

  // An embedded IPv4 tail (::ffff:1.2.3.4) becomes two hextets.
  let groups: string[];
  const lastColon = text.lastIndexOf(":");
  const tail = text.slice(lastColon + 1);
  if (tail.includes(".")) {
    const v4 = parseIpv4(tail);
    if (v4 === null) return null;
    const hi = Number((v4 >> BigInt(16)) & BigInt(0xffff)).toString(16);
    const lo = Number(v4 & BigInt(0xffff)).toString(16);
    text = `${text.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const doubleColon = text.indexOf("::");
  if (doubleColon !== text.lastIndexOf("::")) return null;
  if (doubleColon >= 0) {
    const head = text.slice(0, doubleColon);
    const rest = text.slice(doubleColon + 2);
    const headGroups = head ? head.split(":") : [];
    const restGroups = rest ? rest.split(":") : [];
    const missing = 8 - headGroups.length - restGroups.length;
    if (missing < 1) return null;
    groups = [...headGroups, ...Array<string>(missing).fill("0"), ...restGroups];
  } else {
    groups = text.split(":");
  }
  if (groups.length !== 8) return null;

  let value = BigInt(0);
  for (const group of groups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return null;
    value = (value << BigInt(16)) | BigInt(parseInt(group, 16));
  }
  return value;
}

function cidr(text: string, reason: string): Cidr {
  const [addr, prefixText] = text.split("/");
  const prefix = Number(prefixText);
  const v4 = parseIpv4(addr!);
  if (v4 !== null) return { family: 4, base: v4, prefix, reason };
  const v6 = parseIpv6(addr!);
  if (v6 === null) throw new Error(`Invalid CIDR in policy: ${text}`);
  return { family: 6, base: v6, prefix, reason };
}

function inCidr(value: bigint, family: Family, range: Cidr): boolean {
  if (range.family !== family) return false;
  const bits = family === 4 ? 32 : 128;
  const shift = BigInt(bits - range.prefix);
  return value >> shift === range.base >> shift;
}

const BLOCKED_V4: Cidr[] = [
  cidr("0.0.0.0/8", "this_network"),
  cidr("10.0.0.0/8", "private"),
  cidr("100.64.0.0/10", "cgnat"), // also Alibaba metadata 100.100.100.200
  cidr("127.0.0.0/8", "loopback"),
  cidr("169.254.0.0/16", "link_local"), // AWS/GCP/Azure/OCI metadata 169.254.169.254
  cidr("168.63.129.16/32", "cloud_metadata"), // Azure wireserver (a public address)
  cidr("172.16.0.0/12", "private"),
  cidr("192.0.0.0/24", "ietf_assignment"),
  cidr("192.0.2.0/24", "documentation"),
  cidr("192.88.99.0/24", "6to4_relay"),
  cidr("192.168.0.0/16", "private"),
  cidr("198.18.0.0/15", "benchmarking"),
  cidr("198.51.100.0/24", "documentation"),
  cidr("203.0.113.0/24", "documentation"),
  cidr("224.0.0.0/4", "multicast"),
  cidr("240.0.0.0/4", "reserved"), // includes 255.255.255.255
];

const NAT64_WKP = cidr("64:ff9b::/96", "nat64");
const GLOBAL_UNICAST_V6 = cidr("2000::/3", "global");

const BLOCKED_V6: Cidr[] = [
  cidr("::/128", "unspecified"),
  cidr("::1/128", "loopback"),
  cidr("::ffff:0:0/96", "ipv4_mapped"),
  cidr("::ffff:0:0:0/96", "ipv4_translated"),
  cidr("::/96", "ipv4_compatible"),
  cidr("64:ff9b:1::/48", "nat64_local"),
  cidr("100::/64", "discard"),
  cidr("2001::/23", "ietf_assignment"), // includes Teredo 2001::/32
  cidr("2001:db8::/32", "documentation"),
  cidr("2002::/16", "6to4"),
  cidr("fc00::/7", "unique_local"), // includes AWS IPv6 metadata fd00:ec2::254
  cidr("fe80::/10", "link_local"),
  cidr("fec0::/10", "site_local"),
  cidr("ff00::/8", "multicast"),
];

/** 4 or 6 for a syntactically valid IP literal, else 0. */
export function ipFamily(input: string): 0 | Family {
  if (parseIpv4(input) !== null) return 4;
  if (parseIpv6(input) !== null) return 6;
  return 0;
}

/**
 * A short reason when `ip` must not be contacted, or null when it is a public
 * unicast address. Unparseable input is blocked.
 */
export function ipBlockReason(ip: string): string | null {
  const v4 = parseIpv4(ip);
  if (v4 !== null) {
    for (const range of BLOCKED_V4) {
      if (inCidr(v4, 4, range)) return range.reason;
    }
    return null;
  }

  if (ip.includes("%")) return "scoped_ipv6";
  const v6 = parseIpv6(ip);
  if (v6 === null) return "invalid_ip";

  if (inCidr(v6, 6, NAT64_WKP)) {
    const inner = v6 & BigInt(0xffffffff);
    const dotted = [24, 16, 8, 0].map((s) => Number((inner >> BigInt(s)) & BigInt(255))).join(".");
    const innerReason = ipBlockReason(dotted);
    return innerReason ? `nat64_${innerReason}` : null;
  }
  for (const range of BLOCKED_V6) {
    if (inCidr(v6, 6, range)) return range.reason;
  }
  if (!inCidr(v6, 6, GLOBAL_UNICAST_V6)) return "not_global";
  return null;
}
