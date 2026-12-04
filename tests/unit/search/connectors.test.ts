import { describe, expect, it } from "vitest";

import { stripHtml } from "@/lib/search/connectors";

describe("stripHtml", () => {
  it("removes tags that arrive entity-encoded (Greenhouse content format)", () => {
    const encoded = "&lt;h2&gt;About us&lt;/h2&gt;&lt;p&gt;We build &amp;amp; ship.&lt;/p&gt;";
    expect(stripHtml(encoded)).toBe("About us We build &amp; ship.");
  });

  it("removes raw tags and script/style blocks", () => {
    const raw = "<style>.x{}</style><p>Hello <b>world</b></p><script>alert(1)</script>";
    expect(stripHtml(raw)).toBe("Hello world");
  });

  it("does not double-decode an encoded ampersand into a live tag", () => {
    expect(stripHtml("&amp;lt;b&amp;gt;")).toBe("&lt;b&gt;");
  });

  it("collapses whitespace and trims", () => {
    expect(stripHtml("  a \n\n  b\t c  ")).toBe("a b c");
  });
});

