import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Feed hosts for Teamtailor and custom RSS are user-supplied, so those
// connectors must fetch through safeFetch; it is mocked here (no network).
const safeFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/net/safe-fetch", () => ({ safeFetch: safeFetchMock }));

import { getConnector } from "@/lib/search/connectors";
import { parseJobBoardDescription, splitEmployerTitle, teamtailorFeedUrl } from "@/lib/search/feed-connectors";

function feedResponse(body: string, status = 200) {
  return { ok: status >= 200 && status < 300, status, text: () => body };
}

beforeEach(() => safeFetchMock.mockReset());
afterEach(() => vi.unstubAllGlobals());

// Trimmed from the live Teamtailor feed format (career.teamtailor.com/jobs.rss, Dec 2026).
const teamtailorFeed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:tt="https://teamtailor.com/locations">
  <channel>
    <title>Sylvan Bond AB</title>
    <description>Current job openings</description>
    <link>https://sylvanbond.teamtailor.com/jobs</link>
    <item>
      <title>Adhesive Formulation Chemist</title>
      <description>&lt;p&gt;Develop &lt;strong&gt;bio-based adhesives&lt;/strong&gt; for wood bonding. Full-time.&lt;/p&gt;</description>
      <pubDate>Fri, 04 Dec 2026 22:43:09 +0100</pubDate>
      <link>https://sylvanbond.teamtailor.com/jobs/8845258-adhesive-formulation-chemist</link>
      <remoteStatus>hybrid</remoteStatus>
      <guid>6c05907f-9f6e-41ee-a0a3-4083ed2cc38d</guid>
      <tt:locations>
        <tt:location>
          <tt:name>HQ</tt:name>
          <tt:city>Göteborg</tt:city>
          <tt:country>Sweden</tt:country>
        </tt:location>
      </tt:locations>
      <tt:department>R&amp;D</tt:department>
    </item>
    <item>
      <title>Sales Development Representative</title>
      <description>&lt;p&gt;Pipeline targets.&lt;/p&gt;</description>
      <link>https://sylvanbond.teamtailor.com/jobs/2-sdr</link>
      <remoteStatus>fully</remoteStatus>
      <guid>g-2</guid>
    </item>
  </channel>
</rss>`;

describe("teamtailorFeedUrl", () => {
  it("builds the jobs.rss URL from a bare host, a career URL or a full feed URL", () => {
    expect(teamtailorFeedUrl("acme.teamtailor.com")).toBe("https://acme.teamtailor.com/jobs.rss?per_page=100");
    expect(teamtailorFeedUrl("https://jobs.acme.se/jobs/")).toBe("https://jobs.acme.se/jobs.rss?per_page=100");
    expect(teamtailorFeedUrl("https://jobs.acme.se/jobs.rss")).toBe("https://jobs.acme.se/jobs.rss?per_page=100");
    expect(teamtailorFeedUrl("  ")).toBeNull();
  });
});

describe("Teamtailor connector", () => {
  const connector = getConnector("teamtailor")!;

  it("maps items with company from the channel, tt: locations, remote status and department", async () => {
    safeFetchMock.mockResolvedValue(feedResponse(teamtailorFeed));
    const result = await connector.fetch({ providerType: "teamtailor", endpoint: "https://sylvanbond.teamtailor.com" }, {});

    expect(safeFetchMock).toHaveBeenCalledWith("https://sylvanbond.teamtailor.com/jobs.rss?per_page=100", expect.anything());
    expect(result.status).toBe("ok");
    expect(result.jobs).toHaveLength(2);
    expect(result.jobs[0]).toMatchObject({
      externalId: "6c05907f-9f6e-41ee-a0a3-4083ed2cc38d",
      title: "Adhesive Formulation Chemist",
      company: "Sylvan Bond AB",
      location: "Göteborg, Sweden",
      isRemote: false,
      employmentType: "FULL_TIME",
    });
    expect(result.jobs[0]?.description).toBe("Develop bio-based adhesives for wood bonding. Full-time.");
    expect(result.jobs[0]?.raw).toMatchObject({ department: "R&D", remoteStatus: "hybrid" });
    expect(result.jobs[1]?.isRemote).toBe(true);
  });

  it("filters by the search terms client-side (the feed has no search)", async () => {
    safeFetchMock.mockResolvedValue(feedResponse(teamtailorFeed));
    const result = await connector.fetch({ providerType: "teamtailor", endpoint: "sylvanbond.teamtailor.com" }, { query: "adhesive" });
    expect(result.jobs.map((j) => j.title)).toEqual(["Adhesive Formulation Chemist"]);
  });

  it("reports an HTML page (wrong address) as an error, not zero jobs", async () => {
    safeFetchMock.mockResolvedValue(feedResponse("<!doctype html><html></html>"));
    const result = await connector.fetch({ providerType: "teamtailor", endpoint: "https://example.com" }, {});
    expect(result).toMatchObject({ status: "error", jobs: [] });
  });

  it("requires a site", async () => {
    const result = await connector.fetch({ providerType: "teamtailor" }, {});
    expect(result.status).toBe("error");
    expect(safeFetchMock).not.toHaveBeenCalled();
  });
});

describe("generic RSS connector", () => {
  it("returns feed items (regression: it returned 0 jobs for every feed) and uses the channel title as company", async () => {
    safeFetchMock.mockResolvedValue(
      feedResponse(`<rss><channel><title>Wood Lab</title><item><title>Research Engineer</title><link>https://lab.example/1</link><description>Wood bonding</description></item></channel></rss>`)
    );
    const result = await getConnector("rss")!.fetch({ providerType: "rss", endpoint: "https://lab.example/feed" }, {});
    expect(result.status).toBe("ok");
    expect(result.jobs).toHaveLength(1);
    expect(result.jobs[0]).toMatchObject({ title: "Research Engineer", company: "Wood Lab", sourceUrl: "https://lab.example/1" });
  });
});

// Trimmed from jobs.sciencecareers.org/jobsrss/ and nature.com/naturecareers/jobsrss/ (Dec 2026).
const jobBoardFeed = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel><title>Job Search RSS</title>
  <item>
    <title>ETH Zurich: Assistant Professor (Tenure Track) of Sustainable Materials Technology</title>
    <description>
CHF 120,000 - 150,000:

ETH Zurich:
The Department of Materials invites applications in bio-based adhesives and wood composites.
Zurich, Switzerland
</description>
    <link>https://jobs.sciencecareers.org/job/681520/assistant-professor/?TrackID=9&amp;utm_source=rss</link>
    <pubDate>Mon, 07 Dec 2026 16:58:00 -0500</pubDate>
    <guid isPermaLink="true">https://jobs.sciencecareers.org/job/681520/assistant-professor/?TrackID=9&amp;utm_source=rss</guid>
  </item>
  <item>
    <title>Untitled employer posting</title>
    <description>
competitive:

Some Institute:
Research role.
Lund, Sweden
</description>
    <link>https://jobs.sciencecareers.org/job/681519/untitled/</link>
  </item>
</channel></rss>`;

describe("job-board feed helpers", () => {
  it("splits 'Employer: Title' on the first colon", () => {
    expect(splitEmployerTitle("ETH Zurich: Professor: Polymers")).toEqual({ company: "ETH Zurich", title: "Professor: Polymers" });
    expect(splitEmployerTitle("No employer here")).toEqual({ company: null, title: "No employer here" });
  });

  it("parses the salary/employer/summary/location description template", () => {
    expect(parseJobBoardDescription("\ncompetitive:\n\nACME:\nDo research.\nLund, Sweden\n")).toEqual({
      salary: null,
      summary: "Do research.",
      location: "Lund, Sweden",
    });
  });
});

describe.each([
  ["science-careers", "https://jobs.sciencecareers.org/jobsrss/"],
  ["nature-careers", "https://www.nature.com/naturecareers/jobsrss/"],
])("%s connector", (providerType, feedUrl) => {
  it("searches the fixed feed with the profile's keywords and maps employer, title, salary and location", async () => {
    const spy = vi.fn(async () => new Response(jobBoardFeed, { status: 200, headers: { "content-type": "text/xml" } }));
    vi.stubGlobal("fetch", spy);
    const result = await getConnector(providerType)!.fetch({ providerType }, { query: "wood adhesive" });

    expect(String((spy.mock.calls[0] as unknown[])[0])).toBe(`${feedUrl}?keywords=wood+adhesive`);
    expect(result.status).toBe("ok");
    expect(result.jobs[0]).toMatchObject({
      externalId: "681520",
      company: "ETH Zurich",
      title: "Assistant Professor (Tenure Track) of Sustainable Materials Technology",
      location: "Zurich, Switzerland",
      salaryMin: 120000,
      salaryMax: 150000,
      currency: "CHF",
    });
    expect(result.jobs[1]).toMatchObject({ company: providerType === "science-careers" ? "Science Careers" : "Nature Careers", salaryRaw: null });
    // Provider hosts are fixed, so these never go through safeFetch.
    expect(safeFetchMock).not.toHaveBeenCalled();
  });

  it("reports an HTML page as an error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html></html>", { status: 200 })));
    const result = await getConnector(providerType)!.fetch({ providerType }, {});
    expect(result.status).toBe("error");
  });
});
