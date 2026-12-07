import { describe, expect, it } from "vitest";

import {
  daysSince,
  decodeXmlEntities,
  feedTitle,
  matchesAnyTerm,
  parseRssItems,
  xmlTag,
} from "@/lib/search/connector-utils";

describe("xmlTag", () => {
  it("returns the element's inner text (regression: the capture group was non-capturing, so every tag read as empty)", () => {
    expect(xmlTag("<item><title>Polymer Chemist</title></item>", "title")).toBe("Polymer Chemist");
  });

  it("does not match a longer tag that starts with the same letters", () => {
    expect(xmlTag("<entry><identifier>x</identifier><id>42</id></entry>", "id")).toBe("42");
  });

  it("unwraps CDATA literally and decodes entities outside CDATA", () => {
    expect(xmlTag("<d><![CDATA[<p>R&D in Borås</p>]]></d>", "d")).toBe("<p>R&D in Borås</p>");
    expect(xmlTag("<d>&lt;p&gt;R&amp;D&lt;/p&gt;</d>", "d")).toBe("<p>R&D</p>");
  });

  it("supports namespaced tags", () => {
    expect(xmlTag("<tt:location><tt:city>Göteborg</tt:city></tt:location>", "tt:city")).toBe("Göteborg");
  });
});

describe("parseRssItems", () => {
  const rss = `<?xml version="1.0"?>
<rss version="2.0"><channel><title>Acme AB</title>
  <item>
    <title>Polymer Chemist &amp; Formulator</title>
    <link>https://acme.example/jobs/1?a=1&amp;b=2</link>
    <description><![CDATA[<p>Full-time role in Göteborg. Remote possible.</p>]]></description>
    <guid>job-1</guid>
    <pubDate>Fri, 04 Dec 2026 22:43:09 +0100</pubDate>
  </item>
  <item><title>No guid</title><link>https://acme.example/jobs/2</link></item>
</channel></rss>`;

  it("parses every item with decoded title and link", () => {
    const items = parseRssItems(rss);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      title: "Polymer Chemist & Formulator",
      link: "https://acme.example/jobs/1?a=1&b=2",
      guid: "job-1",
      pubDate: "Fri, 04 Dec 2026 22:43:09 +0100",
    });
    expect(items[0]?.description).toContain("Göteborg");
    expect(items[1]?.guid).toBe("");
  });

  it("reads Atom entries and their href links", () => {
    const atom = `<feed><title>Lab</title><entry><title>Postdoc</title><link rel="alternate" href="https://lab.example/p/1"/><id>urn:1</id><summary>Bio-based adhesives</summary></entry></feed>`;
    const [item] = parseRssItems(atom);
    expect(item).toMatchObject({ title: "Postdoc", link: "https://lab.example/p/1", guid: "urn:1", description: "Bio-based adhesives" });
  });

  it("exposes the channel title for a company fallback", () => {
    expect(feedTitle(rss)).toBe("Acme AB");
  });
});

describe("decodeXmlEntities", () => {
  it("decodes numeric entities and does not double-decode &amp;lt;", () => {
    expect(decodeXmlEntities("Bor&#229;s &#x2013; &amp;lt;b&amp;gt;")).toBe("Borås – &lt;b&gt;");
  });
});

describe("matchesAnyTerm", () => {
  it("passes everything when there are no terms, else needs one term", () => {
    expect(matchesAnyTerm("Sales Representative", {})).toBe(true);
    expect(matchesAnyTerm("Adhesive chemist", { query: "adhesive, wood" })).toBe(true);
    expect(matchesAnyTerm("Sales Representative", { keywords: ["adhesive"] })).toBe(false);
  });
});

describe("daysSince", () => {
  it("counts whole days and returns null for junk", () => {
    expect(daysSince("2026-12-01T00:00:00Z", new Date("2026-12-07T12:00:00Z"))).toBe(6);
    expect(daysSince("not a date")).toBeNull();
  });
});
