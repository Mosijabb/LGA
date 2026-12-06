import { afterEach, describe, expect, it, vi } from "vitest";

import { CONNECTORS, getConnector } from "@/lib/search/connectors";

// Response shapes below mirror the live Platsbanken JobSearch and Ashby job-board
// APIs (checked against the public endpoints). `fetch` is mocked, so no test
// touches the network or consumes a provider's quota.

function mockFetchJson(body: unknown, status = 200) {
  const spy = vi.fn(
    async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
  );
  vi.stubGlobal("fetch", spy);
  return spy;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const platsbankenHit = {
  id: "31809273",
  headline: ".NET Utvecklare",
  webpage_url: "https://arbetsformedlingen.se/platsbanken/annonser/31809273",
  employer: { name: "Deploja AB" },
  workplace_address: { municipality: "Stockholm", region: "Stockholms län" },
  employment_type: { label: "Vanlig anställning" },
  working_hours_type: { label: "Heltid" },
  salary_description: "Månadslön 35 000 - 40 000 SEK",
  description: { text: "<p>Vi söker en <b>utvecklare</b>.</p>" },
  must_have: { skills: [{ label: "C#" }, { label: "SQL" }] },
  workplace_model: { label: "Distans" },
};

describe("Arbetsförmedlingen connector", () => {
  const connector = getConnector("arbetsformedlingen");

  it("is registered and needs no credential", () => {
    expect(connector).not.toBeNull();
    expect(connector?.requiresCredential).toBe(false);
    expect(CONNECTORS.arbetsformedlingen).toBe(connector);
  });

  it("maps Platsbanken hits to normalized jobs with source attribution", async () => {
    const spy = mockFetchJson({ total: { value: 1025 }, hits: [platsbankenHit] });
    const result = await connector!.fetch(
      { providerType: "arbetsformedlingen", config: { region: "Stockholm" }, requestLimit: 10 },
      { query: "utvecklare", publicationDays: 7 }
    );

    expect(result.status).toBe("ok");
    expect(result.requested).toBe(1025);
    expect(result.jobs).toHaveLength(1);
    const [job] = result.jobs;
    expect(job).toMatchObject({
      externalId: "31809273",
      title: ".NET Utvecklare",
      company: "Deploja AB",
      location: "Stockholm, Stockholms län",
      employmentType: "FULL_TIME",
      isRemote: true,
      sourceUrl: "https://arbetsformedlingen.se/platsbanken/annonser/31809273",
      requirements: ["C#", "SQL"],
    });
    // `stripHtml` separates tags with spaces (shared with other connectors), so the
    // punctuation may be spaced; assert the words rather than the exact spacing.
    expect(job.description.replace(/\s+/g, " ")).toMatch(/Vi söker en utvecklare\s?\./);

    const url = new URL(String(spy.mock.calls[0]?.[0]));
    expect(url.origin + url.pathname).toBe("https://jobsearch.api.jobtechdev.se/search");
    expect(url.searchParams.get("q")).toBe("utvecklare");
    expect(url.searchParams.get("region")).toBe("Stockholm");
    expect(url.searchParams.get("limit")).toBe("10");
    expect(url.searchParams.get("published-after")).not.toBeNull();
  });

  it("reports an unexpected response as an error instead of zero jobs", async () => {
    mockFetchJson({ unexpected: true });
    const result = await connector!.fetch({ providerType: "arbetsformedlingen" }, {});
    expect(result.status).toBe("error");
    expect(result.jobs).toEqual([]);
  });

  it("reports an HTTP failure as an error without leaking the response body", async () => {
    mockFetchJson({ secret: "do-not-show" }, 503);
    const result = await connector!.fetch({ providerType: "arbetsformedlingen" }, {});
    expect(result.status).toBe("error");
    expect(result.message).toBe("HTTP 503");
  });

  it("falls back to the ad page when the API omits webpage_url", async () => {
    mockFetchJson({ total: { value: 1 }, hits: [{ ...platsbankenHit, webpage_url: undefined }] });
    const result = await connector!.fetch({ providerType: "arbetsformedlingen" }, {});
    expect(result.jobs[0]?.sourceUrl).toBe("https://arbetsformedlingen.se/platsbanken/annonser/31809273");
  });

  it("drops hits that lack a title rather than inventing one", async () => {
    mockFetchJson({ total: { value: 2 }, hits: [{ id: "1", headline: "" }, platsbankenHit] });
    const result = await connector!.fetch({ providerType: "arbetsformedlingen" }, {});
    expect(result.jobs).toHaveLength(1);
  });

  it("test() succeeds only when the search endpoint returns a hits array", async () => {
    mockFetchJson({ total: { value: 0 }, hits: [] });
    await expect(connector!.test({ providerType: "arbetsformedlingen" })).resolves.toMatchObject({ ok: true });
  });
});

describe("search terms are forwarded to every source", () => {
  // Regression: the run builds a single search string from `query` plus the
  // comma-separated `keywords`. Every connector must forward both, otherwise a
  // user's multi-keyword search silently degrades to an unfiltered first page.
  // Each mock returns a valid, empty shape so the test only asserts the URL.

  function expectParamSpy(spy: ReturnType<typeof vi.fn>, param: string, expected: string) {
    const url = new URL(String(spy.mock.calls[0]?.[0]));
    expect(url.searchParams.get(param)).toBe(expected);
  }

  it("Arbetsförmedlingen joins query and keywords into `q`", async () => {
    const connector = getConnector("arbetsformedlingen")!;
    const spy = mockFetchJson({ total: { value: 0 }, hits: [] });
    await connector.fetch({ providerType: "arbetsformedlingen" }, { query: "python", keywords: ["data", "engineer"] });
    expectParamSpy(spy, "q", "python data engineer");
  });

  it("Lever joins query and keywords into `q`", async () => {
    const connector = getConnector("lever")!;
    const spy = mockFetchJson([]);
    await connector.fetch({ providerType: "lever", config: { company: "acme" } }, { query: "python", keywords: ["data"] });
    expectParamSpy(spy, "q", "python data");
  });

  it("Adzuna joins query and keywords into `what`", async () => {
    const connector = getConnector("adzuna")!;
    const spy = mockFetchJson({ results: [] });
    await connector.fetch(
      { providerType: "adzuna", secret: "id:key" },
      { query: "python", keywords: ["data"] }
    );
    expectParamSpy(spy, "what", "python data");
  });

  it("Himalayas joins query and keywords into `search`", async () => {
    const connector = getConnector("himalayas")!;
    const spy = mockFetchJson({ jobs: [] });
    await connector.fetch({ providerType: "himalayas" }, { query: "python", keywords: ["data"] });
    expectParamSpy(spy, "search", "python data");
  });

  it("Remotive joins query and keywords into `search`", async () => {
    const connector = getConnector("remotive")!;
    const spy = mockFetchJson({ jobs: [] });
    await connector.fetch({ providerType: "remotive" }, { query: "python", keywords: ["data"] });
    expectParamSpy(spy, "search", "python data");
  });

  it("Jobicy joins query and keywords into `search`", async () => {
    const connector = getConnector("jobicy")!;
    const spy = mockFetchJson({ jobs: [] });
    await connector.fetch({ providerType: "jobicy" }, { query: "python", keywords: ["data"] });
    expectParamSpy(spy, "search", "python data");
  });

  it("Arbeitnow joins query and keywords into `search`", async () => {
    const connector = getConnector("arbeitnow")!;
    const spy = mockFetchJson({ data: [] });
    await connector.fetch({ providerType: "arbeitnow" }, { query: "python", keywords: ["data"] });
    expectParamSpy(spy, "search", "python data");
  });

  it("EURES joins query and keywords into `keywords`", async () => {
    const connector = getConnector("eures")!;
    const spy = mockFetchJson({ jvs: [] });
    await connector.fetch({ providerType: "eures" }, { query: "python", keywords: ["data"] });
    expectParamSpy(spy, "keywords", "python data");
  });

  it("Bundesagentur joins query and keywords into `what`", async () => {
    const connector = getConnector("bundesagentur")!;
    const spy = mockFetchJson({ stellenangebote: [] });
    await connector.fetch({ providerType: "bundesagentur", secret: "key" }, { query: "python", keywords: ["data"] });
    expectParamSpy(spy, "what", "python data");
  });

  it("USAJOBS joins query and keywords into `Keyword`", async () => {
    const connector = getConnector("usajobs")!;
    const spy = mockFetchJson({ SearchResult: { SearchResultItems: [] } });
    await connector.fetch({ providerType: "usajobs", secret: "key" }, { query: "python", keywords: ["data"] });
    expectParamSpy(spy, "Keyword", "python data");
  });

  it("JobTech JobStream and JobTech Links join terms into `q`", async () => {
    for (const providerType of ["jobtech-jobstream", "jobtech-links"]) {
      const connector = getConnector(providerType)!;
      const spy = mockFetchJson({ hits: [] });
      await connector.fetch({ providerType }, { query: "python", keywords: ["data"] });
      expectParamSpy(spy, "q", "python data");
    }
  });

  it("RemoteOK filters client-side using the joined terms", async () => {
    const connector = getConnector("remoteok")!;
    const body = [
      {},
      { id: "x", position: "Python Engineer", company: "A", url: "u1", description: "" },
      { id: "y", position: "Accountant", company: "B", url: "u2", description: "" },
    ];
    mockFetchJson(body);
    const result = await connector.fetch({ providerType: "remoteok" }, { query: "python", keywords: ["engineer"] });
    expect(result.jobs.map((j) => j.title)).toEqual(["Python Engineer"]);
  });

  it("Arbetsförmedlingen forwards a location to `region`", async () => {
    const connector = getConnector("arbetsformedlingen")!;
    const spy = mockFetchJson({ total: { value: 0 }, hits: [] });
    await connector.fetch({ providerType: "arbetsformedlingen" }, { locations: ["Stockholm"] });
    expectParamSpy(spy, "region", "Stockholm");
  });
});

describe("Ashby connector", () => {
  const connector = getConnector("ashby");

  const ashbyJob = {
    id: "7458d4e9-da2e-47bd-98cb-adfda43d42b2",
    title: "Engineering Manager - EU",
    location: "Remote - European Union",
    employmentType: "FullTime",
    isRemote: true,
    workplaceType: "Remote",
    jobUrl: "https://jobs.ashbyhq.com/Ashby/7458d4e9-da2e-47bd-98cb-adfda43d42b2",
    descriptionPlain: "Lead the EMEA engineering team.",
    descriptionHtml: "<p>Lead the EMEA engineering team.</p>",
    compensation: { scrapeableCompensationSalarySummary: "€150K – €250K" },
    isListed: true,
  };

  it("is registered and needs no credential", () => {
    expect(connector?.requiresCredential).toBe(false);
  });

  it("maps listed postings from a board and skips unlisted ones", async () => {
    const spy = mockFetchJson({ jobs: [ashbyJob, { ...ashbyJob, id: "hidden", isListed: false }] });
    const result = await connector!.fetch({ providerType: "ashby", config: { board: "Ashby" } }, { limit: 10 });

    expect(String(spy.mock.calls[0]?.[0])).toContain("/posting-api/job-board/Ashby");
    expect(result.status).toBe("ok");
    expect(result.jobs).toHaveLength(1);
    expect(result.jobs[0]).toMatchObject({
      externalId: "7458d4e9-da2e-47bd-98cb-adfda43d42b2",
      title: "Engineering Manager - EU",
      company: "Ashby",
      employmentType: "FULL_TIME",
      isRemote: true,
      salaryMin: 150,
      salaryMax: 250,
      description: "Lead the EMEA engineering team.",
    });
  });

  it("accepts a jobs.ashbyhq.com URL as the board reference", async () => {
    const spy = mockFetchJson({ jobs: [] });
    await connector!.fetch({ providerType: "ashby", endpoint: "https://jobs.ashbyhq.com/Ashby" }, {});
    expect(String(spy.mock.calls[0]?.[0])).toContain("/job-board/Ashby");
  });

  it("refuses a board value that is not a plain slug, without calling the network", async () => {
    const spy = mockFetchJson({ jobs: [] });
    const result = await connector!.fetch({ providerType: "ashby", config: { board: "../../admin" } }, {});
    expect(result.status).toBe("error");
    expect(spy).not.toHaveBeenCalled();
  });

  it("reports an unexpected response as an error", async () => {
    mockFetchJson({ error: "nope" });
    const result = await connector!.fetch({ providerType: "ashby", config: { board: "Ashby" } }, {});
    expect(result.status).toBe("error");
  });
});

