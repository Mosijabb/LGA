import { afterEach, describe, expect, it, vi } from "vitest";

import { getConnector } from "@/lib/search/connectors";
import { jsearchQuery } from "@/lib/search/keyed-connectors";

// Response shapes mirror the live public APIs (checked Dec 2026); fetch is mocked.
afterEach(() => vi.unstubAllGlobals());

function routeFetch(routes: Array<[RegExp, unknown, number?]>) {
  const spy = vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
    const url = String(input);
    const hit = routes.find(([re]) => re.test(url));
    if (!hit) return new Response("not found", { status: 404 });
    const [, body, status = 200] = hit;
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}

describe("Workable connector", () => {
  const connector = getConnector("workable")!;
  const board = {
    name: "Sylvan Bond",
    jobs: [
      {
        title: "Wood Adhesives Scientist",
        shortcode: "DF694D45CA",
        employment_type: "Full-time",
        telecommuting: false,
        url: "https://apply.workable.com/j/DF694D45CA",
        published_on: "2026-11-30",
        country: "Sweden",
        city: "Borås",
        description: "<p>Bio-based <strong>adhesives</strong> for wood bonding.</p>",
        locations: [{ country: "Sweden", countryCode: "SE", city: "Borås", region: "Västra Götaland", hidden: false }],
      },
      { title: "Field Operations Lead", shortcode: "X1", url: "https://apply.workable.com/j/X1", description: "<p>Apartments</p>", locations: [] },
    ],
  };

  it("maps the widget API and filters by search terms", async () => {
    const spy = routeFetch([[/apply\.workable\.com\/api\/v1\/widget\/accounts\/sylvanbond\?details=true$/, board]]);
    const result = await connector.fetch({ providerType: "workable", config: { account: "sylvanbond" } }, { query: "adhesive" });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(result.status).toBe("ok");
    expect(result.requested).toBe(2);
    expect(result.jobs).toHaveLength(1);
    expect(result.jobs[0]).toMatchObject({
      externalId: "DF694D45CA",
      title: "Wood Adhesives Scientist",
      company: "Sylvan Bond",
      location: "Borås, Sweden",
      isRemote: false,
      employmentType: "FULL_TIME",
      description: "Bio-based adhesives for wood bonding.",
    });
  });

  it("refuses a value that is not a plain slug without calling the network", async () => {
    const spy = routeFetch([]);
    const result = await connector.fetch({ providerType: "workable", config: { account: "../../etc" } }, {});
    expect(result.status).toBe("error");
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("SmartRecruiters connector", () => {
  const connector = getConnector("smartrecruiters")!;
  const list = {
    offset: 0,
    limit: 2,
    totalFound: 2,
    content: [
      {
        id: "744000165808529",
        name: "Adhesion Scientist",
        company: { identifier: "BoschGroup", name: "Bosch Group" },
        releasedDate: "2026-12-07T17:29:12.410Z",
        location: { city: "Stuttgart", country: "de", remote: false, hybrid: true, fullLocation: "Stuttgart, Germany" },
        typeOfEmployment: { id: "permanent", label: "Full-time" },
        experienceLevel: { id: "associate", label: "Associate" },
        function: { id: "engineering", label: "Engineering" },
      },
      { id: "2", name: "Design Engineer", company: { name: "Bosch Group" }, location: { fullLocation: "Cacia, Portugal" } },
    ],
  };
  const detail = {
    postingUrl: "https://jobs.smartrecruiters.com/BoschGroup/744000165808529-adhesion-scientist",
    jobAd: {
      sections: {
        jobDescription: { title: "Job Description", text: "<p>Develop adhesive systems.</p>" },
        qualifications: { title: "Qualifications", text: "<ul><li>PhD in polymer chemistry</li></ul>" },
      },
    },
  };

  it("searches with q, loads descriptions per posting, and reports partial when a detail fails", async () => {
    const spy = routeFetch([
      [/postings\?limit=50&q=adhesive$/, list],
      [/postings\/744000165808529$/, detail],
      [/postings\/2$/, { error: "boom" }, 500],
    ]);
    const result = await connector.fetch({ providerType: "smartrecruiters", config: { company: "BoschGroup" } }, { query: "adhesive" });
    expect(spy).toHaveBeenCalledTimes(3);
    expect(result.status).toBe("partial");
    expect(result.jobs).toHaveLength(2);
    expect(result.jobs[0]).toMatchObject({
      externalId: "744000165808529",
      sourceUrl: detail.postingUrl,
      company: "Bosch Group",
      location: "Stuttgart, Germany",
      isRemote: false,
      employmentType: "FULL_TIME",
      requirements: ["PhD in polymer chemistry"],
    });
    expect(result.jobs[0]?.description).toContain("Develop adhesive systems.");
    // Without a detail the posting keeps a canonical URL and a short summary.
    expect(result.jobs[1]).toMatchObject({ sourceUrl: "https://jobs.smartrecruiters.com/BoschGroup/2", description: "Design Engineer" });
  });
});

describe("JSearch connector", () => {
  const connector = getConnector("jsearch")!;

  it("needs a key and search terms", async () => {
    expect((await connector.fetch({ providerType: "jsearch" }, { query: "chemist" })).status).toBe("error");
    expect((await connector.fetch({ providerType: "jsearch", secret: "k" }, {})).status).toBe("error");
  });

  it("puts the location into the query text and maps Google for Jobs results", async () => {
    expect(jsearchQuery({ query: "adhesive chemist", locations: ["Gothenburg"] })).toBe("adhesive chemist in Gothenburg");
    const spy = routeFetch([
      [
        /jsearch\.p\.rapidapi\.com\/search/,
        {
          status: "OK",
          data: [
            {
              job_id: "abc==",
              employer_name: "Sylvan Bond",
              job_title: "Adhesive Chemist",
              job_apply_link: "https://sylvanbond.example/apply/1",
              job_city: "Gothenburg",
              job_country: "SE",
              job_description: "Wood bonding R&D.",
              job_is_remote: false,
              job_employment_type: "FULLTIME",
              job_min_salary: 45000,
              job_max_salary: 52000,
              job_salary_currency: "SEK",
              job_salary_period: "MONTH",
              job_highlights: { Qualifications: ["PhD in chemistry"], Responsibilities: ["Formulate adhesives"] },
              job_posted_at_datetime_utc: "2026-12-05T00:00:00.000Z",
            },
          ],
        },
      ],
    ]);
    const result = await connector.fetch(
      { providerType: "jsearch", secret: "rapid-key" },
      { query: "adhesive chemist", locations: ["Gothenburg"], publicationDays: 7 }
    );
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(new URL(url).searchParams.get("query")).toBe("adhesive chemist in Gothenburg");
    expect(new URL(url).searchParams.get("date_posted")).toBe("week");
    expect((init.headers as Record<string, string>)["X-RapidAPI-Key"]).toBe("rapid-key");
    expect(result.jobs[0]).toMatchObject({
      externalId: "abc==",
      company: "Sylvan Bond",
      location: "Gothenburg, SE",
      employmentType: "FULL_TIME",
      salaryMin: 45000,
      salaryMax: 52000,
      currency: "SEK",
      requirements: ["PhD in chemistry"],
      responsibilities: ["Formulate adhesives"],
    });
  });
});

describe("Reed connector", () => {
  it("authenticates with Basic auth (key as username) and maps results", async () => {
    const spy = routeFetch([
      [
        /reed\.co\.uk\/api\/1\.0\/search/,
        {
          totalResults: 1,
          results: [
            {
              jobId: 5501,
              employerName: "Timber Labs",
              jobTitle: "Adhesives Technologist",
              locationName: "Manchester",
              minimumSalary: 38000,
              maximumSalary: 45000,
              currency: "GBP",
              jobDescription: "Develop wood adhesives. Permanent role.",
              jobUrl: "https://www.reed.co.uk/jobs/adhesives-technologist/5501",
              date: "05/12/2026",
            },
          ],
        },
      ],
    ]);
    const result = await getConnector("reed")!.fetch({ providerType: "reed", secret: "reed-key" }, { query: "adhesive", locations: ["Manchester"] });
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(new URL(url).searchParams.get("keywords")).toBe("adhesive");
    expect(new URL(url).searchParams.get("locationName")).toBe("Manchester");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from("reed-key:").toString("base64")}`);
    expect(result.jobs[0]).toMatchObject({ externalId: "5501", company: "Timber Labs", salaryMin: 38000, currency: "GBP", employmentType: "FULL_TIME" });
  });
});

describe("USAJOBS connector", () => {
  it("sends the registered email as User-Agent, as the API requires", async () => {
    const spy = routeFetch([[/data\.usajobs\.gov/, { SearchResult: { SearchResultItems: [] } }]]);
    await getConnector("usajobs")!.fetch({ providerType: "usajobs", secret: "k", config: { email: "me@example.com" } }, {});
    const [, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toMatchObject({ "Authorization-Key": "k", "User-Agent": "me@example.com" });
  });
});
