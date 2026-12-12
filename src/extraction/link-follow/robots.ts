import type { FetchBudget } from "./fetch-budget";

/**
 * robots.txt rules for the follow-up search. The search behaves like a
 * small crawler (search API, sitemaps, listing pages), so it obeys the
 * site's `Disallow` rules for `*` and for Foodorio's agent token.
 */
const AGENT_TOKEN = "recipecapture";

type Rule = { allow: boolean; pattern: string };

export type RobotsRules = {
  isAllowed(path: string): boolean;
  sitemaps: string[];
};

function patternMatches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const regex = new RegExp(
    `^${body
      .split("*")
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*")}${anchored ? "$" : ""}`,
  );
  return regex.test(path);
}

export function parseRobots(text: string): RobotsRules {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  const sitemaps: string[] = [];
  let current: { agents: string[]; rules: Rule[] } | null = null;
  let lastWasAgent = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    const match = /^([\w-]+)\s*:\s*(.*)$/.exec(line);

    if (!match) {
      continue;
    }

    const key = match[1].toLowerCase();
    const value = match[2].trim();

    if (key === "sitemap") {
      sitemaps.push(value);
      continue;
    }

    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }

    lastWasAgent = false;

    if (key === "allow" || key === "disallow") {
      // Rules before any User-agent line apply to every agent.
      if (!current) {
        current = { agents: ["*"], rules: [] };
        groups.push(current);
      }
      if (value) {
        current.rules.push({ allow: key === "allow", pattern: value });
      }
    }
  }

  const specific = groups.filter((group) =>
    group.agents.some((agent) => agent !== "*" && AGENT_TOKEN.includes(agent)),
  );
  const applicable =
    specific.length > 0 ? specific : groups.filter((group) => group.agents.includes("*"));
  const rules = applicable.flatMap((group) => group.rules);

  return {
    sitemaps,
    isAllowed(path) {
      // The longest matching rule wins; Allow wins a tie.
      let best: Rule | null = null;
      for (const rule of rules) {
        if (
          patternMatches(rule.pattern, path) &&
          (!best ||
            rule.pattern.length > best.pattern.length ||
            (rule.pattern.length === best.pattern.length && rule.allow))
        ) {
          best = rule;
        }
      }
      return best ? best.allow : true;
    },
  };
}

const ALLOW_ALL: RobotsRules = { isAllowed: () => true, sitemaps: [] };

/**
 * Reads robots.txt once per origin within one search. A missing file (any
 * HTTP error status) allows all; null means the site is not reachable at
 * all (no such host, connection refused), so the search skips it.
 */
export async function readRobots(
  origin: string,
  budget: FetchBudget,
  cache: Map<string, RobotsRules | null>,
): Promise<RobotsRules | null> {
  if (cache.has(origin)) {
    return cache.get(origin) ?? null;
  }

  let rules: RobotsRules | null = ALLOW_ALL;

  try {
    const response = await budget.fetch(`${origin}/robots.txt`, {
      accept: "text/plain",
      maxBytes: 500_000,
    });
    rules = parseRobots(response.body.toString("utf8"));
  } catch (error) {
    // 404 means no rules; other HTTP errors also allow. The budget error
    // must surface.
    if (error instanceof Error && /budget/i.test(error.message)) {
      throw error;
    }
    if (!(error instanceof Error && /HTTP \d{3}/.test(error.message))) {
      rules = null;
    }
  }

  cache.set(origin, rules);
  return rules;
}
