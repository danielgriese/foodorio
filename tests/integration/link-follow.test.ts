import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { captionPointsElsewhere } from "../../src/extraction/adapters/instagram";
import {
  parseLinkPage,
  parseProfileLinks,
  textLinks,
} from "../../src/extraction/link-follow/creator-links";
import { createFetchBudget, type PageFetch } from "../../src/extraction/link-follow/fetch-budget";
import {
  followCreatorLink,
  linkSearchMessage,
  type ChooseCandidate,
} from "../../src/extraction/link-follow/follow-creator-link";
import { parseSitemap } from "../../src/extraction/link-follow/find-recipe-on-site";
import { parseRobots } from "../../src/extraction/link-follow/robots";
import { dishMatchScore, isSameDish } from "../../src/extraction/link-follow/text-match";

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/link-follow/${name}`, import.meta.url), "utf8");

type Route = string | { status: number } | { json: unknown } | { text: string; type?: string };

/** A fake public fetch: serves fixtures by URL; everything else is HTTP 404. */
function fakeFetch(routes: Record<string, Route>) {
  const calls: string[] = [];
  const fetch: PageFetch = async (url) => {
    calls.push(url);
    const route = routes[url];

    if (route === undefined) {
      throw new Error("The Source returned HTTP 404.");
    }

    if (typeof route === "object" && "status" in route) {
      throw new Error(`The Source returned HTTP ${route.status}.`);
    }

    const [text, type] =
      typeof route === "string"
        ? [route.endsWith(".xml") ? fixture(route) : fixture(route), route.endsWith(".xml") ? "application/xml" : "text/html"]
        : "json" in route
          ? [JSON.stringify(route.json), "application/json"]
          : [route.text, route.type ?? "text/plain"];

    return { body: Buffer.from(text), contentType: type, finalUrl: url };
  };
  return { fetch, calls };
}

const noChoice: ChooseCandidate = async () => null;

function budgetFor(fetch: PageFetch) {
  return createFetchBudget({ fetch, maxFetches: 8, timeLimitMs: 45_000 });
}

describe("creator links", () => {
  it("finds URLs and bare domains in a caption, but not e-mail addresses", () => {
    expect(
      textLinks(
        "Das ganze Rezept findet ihr auf zuckerwurst.example.com. Mail: hi@finn.example.com — https://linktr.ee/dinnerdaily!",
      ),
    ).toEqual(["https://linktr.ee/dinnerdaily", "https://zuckerwurst.example.com/"]);
  });

  it("reads bio links and bio text from the profile page, and Linktree titles", () => {
    expect(parseProfileLinks(fixture("profile-website.html"))).toEqual({
      links: [
        { url: "https://www.plantkitchen.example/", title: "RECIPES [all]" },
        { url: "https://shop.plantkitchen.example/cookbook", title: "Shop" },
      ],
      biography: "Simple vegan recipes\n⬇️ Full recipes",
    });
    expect(parseProfileLinks(fixture("profile-login-wall.html"))).toBeNull();
    expect(parseLinkPage(fixture("linktree.html"))[1]).toEqual({
      url: "https://dinnerdaily.example/chopped-thai-chicken-salad",
      title: "Chopped Thai Chicken Salad",
    });
  });

  it("knows when a caption points elsewhere", () => {
    expect(captionPointsElsewhere("Recipe over on the site - link in bio.")).toBe(true);
    expect(captionPointsElsewhere("Rezept in der Bio 🤍")).toBe(true);
    expect(captionPointsElsewhere("Step by step is in this weeks news letter on substack")).toBe(true);
    expect(captionPointsElsewhere("Kommentiere „Springerle“ und wir senden dir das Rezept per DM")).toBe(false);
  });
});

describe("matching and crawler rules", () => {
  it("scores dish names against titles and slugs, German included", () => {
    expect(dishMatchScore("Vegan Biscuits & Gravy", "Vegan Biscuits and Gravy")).toBe(1);
    expect(dishMatchScore("Veganer Joghurtkloß", "veganer joghurtkloss beerensosse")).toBeGreaterThan(0.6);
    expect(dishMatchScore("Miso Butter Cod", "Chipotle cod tacos")).toBeLessThan(0.4);
  });

  it("picks automatically only when the Recipe name names the same dish (real cases)", () => {
    expect(isSameDish("Vegan Biscuits & Gravy", "Vegan Biscuits and Gravy")).toBe(true);
    expect(isSameDish("Spinach & Artichoke Dip", "Cheesy Vegan Spinach and Artichoke Dip")).toBe(true);
    expect(isSameDish("Peppermint Patties", "5-Ingredient Peppermint Patties")).toBe(true);
    expect(isSameDish("Veganer Joghurtkloß", "Veganer Joghurtkloß mit Beerensoße")).toBe(true);
    expect(isSameDish("Cookies", "Seedy Quinoa Breakfast Cookies")).toBe(false);
    expect(isSameDish("Orange Ginger Biscotti", "Gluten-Free Biscotti with Ginger & Chocolate")).toBe(false);
  });

  it("obeys Disallow rules for all agents and reads sitemap lines", () => {
    const robots = parseRobots(
      "User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /?s=*\nDisallow: /search/\nAllow: /search/ok\nSitemap: https://a.example/sitemap_index.xml",
    );
    expect(robots.isAllowed("/wp-json/wp/v2/search")).toBe(true);
    expect(robots.isAllowed("/search/x")).toBe(false);
    expect(robots.isAllowed("/search/ok")).toBe(true);
    expect(robots.isAllowed("/?s=cod")).toBe(false);
    expect(robots.sitemaps).toEqual(["https://a.example/sitemap_index.xml"]);
  });

  it("reads page URLs and image titles from a sitemap", () => {
    expect(parseSitemap(fixture("sitemap.xml")).pages[2]).toEqual({
      url: "https://finncooks.example/recipe/miso-butter-cod-d534",
      title: "Miso butter cod",
    });
  });
});

describe("follow the link", () => {
  it("link in bio → profile → WordPress search → verified Recipe page", async () => {
    const { fetch, calls } = fakeFetch({
      "https://www.instagram.com/plantkitchen/": "profile-website.html",
      "https://www.plantkitchen.example/robots.txt": { text: "User-agent: *\nDisallow: /?s=*" },
      "https://www.plantkitchen.example/wp-json/wp/v2/search?search=Vegan%20Biscuits%20Gravy&per_page=10": {
        json: [
          { title: "The Ultimate Vegan Burrito", url: "https://www.plantkitchen.example/vegan-burrito/" },
          { title: "Vegan Biscuits and Gravy", url: "https://www.plantkitchen.example/vegan-biscuits-and-gravy/" },
        ],
      },
      "https://www.plantkitchen.example/vegan-biscuits-and-gravy/": "recipe-biscuits.html",
    });

    const result = await followCreatorLink(
      { caption: "VEGAN Biscuits & Gravy 🤤 recipe at the link in bio", dishName: "Vegan Biscuits & Gravy", handle: "plantkitchen", knownWebsite: null },
      budgetFor(fetch),
      noChoice,
    );

    expect(result).toMatchObject({
      state: "found",
      site: "plantkitchen.example",
      via: "profile",
      website: { url: "https://www.plantkitchen.example/", via: "profile" },
    });
    expect(result.page?.url).toBe("https://www.plantkitchen.example/vegan-biscuits-and-gravy/");
    expect(calls).toHaveLength(4);
    expect(linkSearchMessage(result, { handle: "plantkitchen", dishName: null })).toBe(
      "Recipe found on plantkitchen.example via @plantkitchen's profile. Check that it is the same dish.",
    );
  });

  it("skips the profile read when the creator's website is remembered", async () => {
    const { fetch, calls } = fakeFetch({
      "https://www.plantkitchen.example/wp-json/wp/v2/search?search=Vegan%20Biscuits%20Gravy&per_page=10": {
        json: [{ title: "Vegan Biscuits and Gravy", url: "https://www.plantkitchen.example/vegan-biscuits-and-gravy/" }],
      },
      "https://www.plantkitchen.example/vegan-biscuits-and-gravy/": "recipe-biscuits.html",
    });

    const result = await followCreatorLink(
      { caption: "link in bio", dishName: "Vegan Biscuits & Gravy", handle: "plantkitchen", knownWebsite: "https://www.plantkitchen.example/" },
      budgetFor(fetch),
      noChoice,
    );

    expect(result.state).toBe("found");
    expect(calls.some((url) => url.includes("instagram.com"))).toBe(false);
  });

  it("does not query the WordPress search when robots.txt disallows it", async () => {
    const { fetch, calls } = fakeFetch({
      "https://www.plantkitchen.example/robots.txt": { text: "User-agent: *\nDisallow: /wp-json/" },
    });

    await followCreatorLink(
      { caption: "link in bio", dishName: "Vegan Biscuits", handle: "plantkitchen", knownWebsite: "https://www.plantkitchen.example/" },
      budgetFor(fetch),
      noChoice,
    );

    expect(calls.some((url) => url.includes("/wp-json/"))).toBe(false);
  });

  it("a paywalled match ends as paywalled (sitemap discovery)", async () => {
    const { fetch } = fakeFetch({
      "https://www.instagram.com/finncooks/": {
        text: '<script>{"bio_links":[{"title":"RECIPES","url":"https:\\/\\/finncooks.example\\/"}]}</script>',
        type: "text/html",
      },
      "https://finncooks.example/robots.txt": { text: "User-Agent: *\nAllow: /\nSitemap: https://finncooks.example/sitemap.xml" },
      "https://finncooks.example/wp-json/wp/v2/search?search=MISO%20BUTTER%20COD&per_page=10": { status: 403 },
      "https://finncooks.example/sitemap.xml": "sitemap.xml",
      "https://finncooks.example/recipe/miso-butter-cod-d534": "recipe-paywalled-cod.html",
    });

    const result = await followCreatorLink(
      { caption: "MISO BUTTER COD 🐠 Recipe over on the site - link in bio.", dishName: "MISO BUTTER COD", handle: "finncooks", knownWebsite: null },
      budgetFor(fetch),
      noChoice,
    );

    expect(result).toMatchObject({ state: "paywalled", site: "finncooks.example" });
    expect(linkSearchMessage(result, { handle: "finncooks", dishName: "MISO BUTTER COD" })).toBe(
      "This Recipe is behind a paywall on finncooks.example. Use Save to Foodorio in your browser, paste the text, or save it as a link.",
    );
  });

  it("a Linktree title that leads to an e-mail form ends as gated", async () => {
    const { fetch } = fakeFetch({
      "https://www.instagram.com/dinnerdaily/": "profile-linktree.html",
      "https://linktr.ee/dinnerdaily": "linktree.html",
    });

    const result = await followCreatorLink(
      { caption: "Get the meal plan at the link in my bio", dishName: "Trader Joe's Meal Plan", handle: "dinnerdaily", knownWebsite: null },
      budgetFor(fetch),
      noChoice,
    );

    expect(result).toMatchObject({ state: "gated", site: "dinnerdaily.kit.com" });
  });

  it("a newsletter-only creator ends as gated, without searching", async () => {
    const { fetch, calls } = fakeFetch({ "https://www.instagram.com/pastamaker/": "profile-newsletter.html" });

    const result = await followCreatorLink(
      { caption: "Step by step is in this weeks news letter on substack.", dishName: "Gnocchi with chanterelles", handle: "pastamaker", knownWebsite: null },
      budgetFor(fetch),
      noChoice,
    );

    expect(result).toMatchObject({ state: "gated", site: "substack.com" });
    expect(calls).toHaveLength(1);
  });

  it("a refused profile ends as noWebsite and asks the member", async () => {
    const { fetch } = fakeFetch({ "https://www.instagram.com/someone/": "profile-login-wall.html" });

    const result = await followCreatorLink(
      { caption: "link in bio", dishName: "Lemon orzo", handle: "someone", knownWebsite: null },
      budgetFor(fetch),
      noChoice,
    );

    expect(result).toMatchObject({ state: "noWebsite", profile: "refused" });
    expect(linkSearchMessage(result, { handle: "someone", dishName: "Lemon orzo" })).toMatch(
      /^Instagram did not share @someone's profile.*Enter the website once/,
    );
  });

  it("uses a domain in the bio text when the bio link is a JavaScript-only link page", async () => {
    const { fetch, calls } = fakeFetch({ "https://www.instagram.com/cookieplace/": "profile-bio-domain.html" });

    const result = await followCreatorLink(
      { caption: "link in bio", dishName: "Chewy cookies", handle: "cookieplace", knownWebsite: null },
      budgetFor(fetch),
      noChoice,
    );

    expect(result).toMatchObject({ state: "notFound", site: "cookieplace.example.com" });
    expect(calls.some((url) => url.includes("linkin.bio"))).toBe(false);
  });

  it("archive links on a non-WordPress site find the Recipe (domain in the caption)", async () => {
    const { fetch } = fakeFetch({
      "https://zuckerwurst.example.com/robots.txt": { text: "User-Agent: *\nAllow: /" },
      "https://zuckerwurst.example.com/sitemap.xml": { status: 500 },
      "https://zuckerwurst.example.com/": "archive.html",
      "https://zuckerwurst.example.com/de/rezepte/veganer-joghurtkloss-beerensosse": "recipe-joghurtkloss.html",
    });

    const result = await followCreatorLink(
      { caption: "Das ganze Rezept findet ihr auf zuckerwurst.example.com.", dishName: "Veganer Joghurtkloß mit Beerensoße", handle: "zuckerwurst", knownWebsite: null },
      budgetFor(fetch),
      noChoice,
    );

    expect(result).toMatchObject({ state: "found", via: "caption" });
    expect(result.page?.url).toBe("https://zuckerwurst.example.com/de/rezepte/veganer-joghurtkloss-beerensosse");
  });

  it("shows 2–3 candidates when no page's Recipe name matches the dish", async () => {
    const { fetch } = fakeFetch({
      "https://www.plantkitchen.example/wp-json/wp/v2/search?search=Vegan%20Burrito%20Bowl&per_page=10": {
        json: [
          { title: "Vegan Burrito Bowl Meal Prep", url: "https://www.plantkitchen.example/burrito-bowl-meal-prep/" },
          { title: "Vegan Burrito", url: "https://www.plantkitchen.example/vegan-burrito/" },
          { title: "Vegan Bowl", url: "https://www.plantkitchen.example/vegan-bowl/" },
        ],
      },
      "https://www.plantkitchen.example/burrito-bowl-meal-prep/": "recipe-biscuits.html",
      "https://www.plantkitchen.example/vegan-burrito/": "recipe-biscuits.html",
    });
    const choose = vi.fn<ChooseCandidate>(async () => 1);

    const result = await followCreatorLink(
      { caption: "link in bio", dishName: "Vegan Burrito Bowl", handle: "plantkitchen", knownWebsite: "https://www.plantkitchen.example/" },
      budgetFor(fetch),
      choose,
    );

    expect(choose).toHaveBeenCalledTimes(1);
    expect(result.state).toBe("candidates");
    // The model's choice comes first.
    expect(result.candidates.map((candidate) => candidate.title)).toEqual([
      "Vegan Burrito",
      "Vegan Burrito Bowl Meal Prep",
      "Vegan Bowl",
    ]);
  });

  it("never fetches more than the budget allows", async () => {
    const calls: string[] = [];
    const slowSite: PageFetch = async (url) => {
      calls.push(url);
      const links = Array.from({ length: 40 }, (_, index) => `<a href="/recipe/cake-${index}">Cake ${index}</a>`).join("");
      return {
        body: Buffer.from(url.endsWith(".xml") ? "<sitemapindex><sitemap><loc>https://cakes.example/post-sitemap.xml</loc></sitemap><sitemap><loc>https://cakes.example/recipe-sitemap.xml</loc></sitemap></sitemapindex>" : `<html><body>${links}</body></html>`),
        contentType: "text/html",
        finalUrl: url,
      };
    };

    await followCreatorLink(
      { caption: "link in bio", dishName: "Cake", handle: "cakes", knownWebsite: null },
      createFetchBudget({ fetch: slowSite, maxFetches: 8 }),
      noChoice,
    );

    expect(calls.length).toBeLessThanOrEqual(8);
  });

  it("looks on <handle>.com when the bio only has a JavaScript link page, and accepts only a name match", async () => {
    const profile = {
      text: '<script>{"biography":"Full recipes","bio_links":[{"title":"","url":"https:\\/\\/linkin.bio\\/plantkitchen"},{"title":"Our course","url":"https:\\/\\/courses.example\\/corso\\/bread"}]}</script>',
      type: "text/html",
    };
    const { fetch, calls } = fakeFetch({
      "https://www.instagram.com/plantkitchen/": profile,
      "https://plantkitchen.com/wp-json/wp/v2/search?search=Vegan%20Biscuits%20Gravy&per_page=10": {
        json: [{ title: "Vegan Biscuits and Gravy", url: "https://plantkitchen.com/vegan-biscuits-and-gravy/" }],
      },
      "https://plantkitchen.com/vegan-biscuits-and-gravy/": "recipe-biscuits.html",
    });

    const result = await followCreatorLink(
      { caption: "VEGAN Biscuits & Gravy", dishName: "Vegan Biscuits & Gravy", handle: "plantkitchen", knownWebsite: null },
      budgetFor(fetch),
      noChoice,
    );

    expect(result).toMatchObject({ state: "found", via: "guess", website: { url: "https://plantkitchen.com/" } });
    expect(calls.some((url) => url.includes("courses.example"))).toBe(false);

    // An unreachable guessed site costs one fetch and ends as noWebsite.
    const unreachable = fakeFetch({ "https://www.instagram.com/plantkitchen/": profile });
    const unreachableFetch: PageFetch = async (url, options) => {
      if (url.startsWith("https://plantkitchen.com/")) {
        unreachable.calls.push(url);
        throw new Error("getaddrinfo ENOTFOUND plantkitchen.com");
      }
      return unreachable.fetch(url, options);
    };
    const none = await followCreatorLink(
      { caption: "VEGAN Biscuits & Gravy", dishName: "Vegan Biscuits & Gravy", handle: "plantkitchen", knownWebsite: null },
      budgetFor(unreachableFetch),
      noChoice,
    );
    expect(none).toMatchObject({ state: "noWebsite", website: null });
    expect(unreachable.calls).toHaveLength(2);
  });

  it("reads a page the member picked without a name check", async () => {
    const { fetch } = fakeFetch({ "https://www.plantkitchen.example/vegan-burrito/": "recipe-burrito.html" });

    const result = await followCreatorLink(
      { caption: "link in bio", dishName: "Vegan Burrito Bowl", handle: "plantkitchen", knownWebsite: null, pickedUrl: "https://www.plantkitchen.example/vegan-burrito/" },
      budgetFor(fetch),
      noChoice,
    );

    expect(result).toMatchObject({ state: "found", via: "picked" });

    // A picked round-up page without a Recipe offers the other candidates again.
    const roundUp = fakeFetch({ "https://www.plantkitchen.example/cookie-round-up/": "archive.html" });
    const again = await followCreatorLink(
      {
        caption: "link in bio",
        dishName: "Holiday Cookies",
        handle: "plantkitchen",
        knownWebsite: null,
        pickedUrl: "https://www.plantkitchen.example/cookie-round-up/",
        otherCandidates: [
          { url: "https://www.plantkitchen.example/cookie-round-up/", title: "22 Holiday Cookies" },
          { url: "https://www.plantkitchen.example/best-holiday-cookies/", title: "Best Holiday Cookies" },
        ],
      },
      budgetFor(roundUp.fetch),
      noChoice,
    );
    expect(again).toMatchObject({
      state: "candidates",
      candidates: [{ url: "https://www.plantkitchen.example/best-holiday-cookies/", title: "Best Holiday Cookies" }],
    });
    expect(linkSearchMessage(again, { handle: null, dishName: null })).toMatch(/^The page you picked holds no recipe/);
  });
});
