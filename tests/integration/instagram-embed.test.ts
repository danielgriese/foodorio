import { describe, expect, it } from "vitest";

import {
  firstInstagramEmbed,
  firstSourcePlayback,
  instagramEmbed,
  watchOnInstagramOnly,
} from "../../src/sources/instagram-embed";

describe("instagramEmbed", () => {
  it("embeds a /p/ post as a post of unknown media type", () => {
    expect(instagramEmbed("https://www.instagram.com/p/DgAJBcUkYD8/")).toEqual({
      shortcode: "DgAJBcUkYD8",
      kind: "post",
      embedUrl: "https://www.instagram.com/p/DgAJBcUkYD8/embed/",
      postUrl: "https://www.instagram.com/p/DgAJBcUkYD8/",
    });
  });

  it("embeds /reel/, /reels/, and /tv/ links as a reel", () => {
    for (const path of ["reel", "reels", "tv"]) {
      expect(instagramEmbed(`https://www.instagram.com/${path}/DdWIAkGNY0f`)).toEqual({
        shortcode: "DdWIAkGNY0f",
        kind: "reel",
        embedUrl: "https://www.instagram.com/reel/DdWIAkGNY0f/embed/",
        postUrl: "https://www.instagram.com/reel/DdWIAkGNY0f/",
      });
    }
  });

  it("strips query strings, fragments, and extra path segments", () => {
    expect(
      instagramEmbed("https://instagram.com/reel/DdWIAkGNY0f/?igsh=abc&utm_source=ig_web#x")?.embedUrl,
    ).toBe("https://www.instagram.com/reel/DdWIAkGNY0f/embed/");
    expect(instagramEmbed("https://www.instagram.com/p/C0hLeD2MUmx/embed/captioned/?a=1")?.embedUrl).toBe(
      "https://www.instagram.com/p/C0hLeD2MUmx/embed/",
    );
  });

  it("accepts links with the creator's handle before the post path and mobile hosts", () => {
    expect(instagramEmbed("https://www.instagram.com/antonikocht/reel/DdWIAkGNY0f/")?.shortcode).toBe(
      "DdWIAkGNY0f",
    );
    expect(instagramEmbed("https://m.instagram.com/p/DgAJBcUkYD8")?.kind).toBe("post");
  });

  it("returns null for profiles, stories, other hosts, and bad input", () => {
    expect(instagramEmbed("https://www.instagram.com/minimalistbaker/")).toBeNull();
    expect(instagramEmbed("https://www.instagram.com/stories/minimalistbaker/123/")).toBeNull();
    expect(instagramEmbed("https://www.tiktok.com/@a/video/1")).toBeNull();
    expect(instagramEmbed("https://evil-instagram.com/p/DgAJBcUkYD8/")).toBeNull();
    expect(instagramEmbed("https://instagram.com.evil.test/p/DgAJBcUkYD8/")).toBeNull();
    expect(instagramEmbed("javascript:alert(1)//instagram.com/p/x")).toBeNull();
    expect(instagramEmbed("not a url")).toBeNull();
    expect(instagramEmbed(null)).toBeNull();
    expect(instagramEmbed(undefined)).toBeNull();
  });
});

describe("firstInstagramEmbed", () => {
  it("prefers the Recipe's Source, then its Discovery Sources", () => {
    expect(
      firstInstagramEmbed([
        { normalizedUrl: "https://minimalistbaker.com/vegan-biscuits/" },
        { url: "https://www.instagram.com/p/Dg0rnhtIxPT/" },
      ])?.shortcode,
    ).toBe("Dg0rnhtIxPT");
    expect(
      firstInstagramEmbed([
        { normalizedUrl: "https://www.instagram.com/reel/DdWIAkGNY0f" },
        { normalizedUrl: "https://www.instagram.com/p/Dg0rnhtIxPT" },
      ])?.shortcode,
    ).toBe("DdWIAkGNY0f");
  });

  it("returns null when no Source is an Instagram post", () => {
    expect(firstInstagramEmbed([null, { normalizedUrl: null }, { url: "https://example.com/" }])).toBeNull();
    expect(firstInstagramEmbed([])).toBeNull();
  });
});

describe("firstSourcePlayback", () => {
  it("plays a Stored video first and falls back to the embed", () => {
    const plain = { normalizedUrl: "https://www.instagram.com/p/Dg0rnhtIxPT" };
    const stored = {
      normalizedUrl: "https://www.instagram.com/reel/DdWIAkGNY0f",
      videoUrl: "https://storage.googleapis.com/foodorio-videos/videos/abc.mp4",
    };

    expect(firstSourcePlayback([plain, stored])).toEqual({
      embed: instagramEmbed(stored.normalizedUrl),
      videoUrl: stored.videoUrl,
      instagramPlayback: null,
    });
    expect(firstSourcePlayback([plain, { ...stored, videoUrl: null }])).toEqual({
      embed: instagramEmbed(plain.normalizedUrl),
      videoUrl: null,
      instagramPlayback: null,
    });
    expect(firstSourcePlayback([{ url: "https://example.com/" }])).toBeNull();
  });
});

describe("watchOnInstagramOnly", () => {
  it("links to Instagram only for a linkOnly post without a Stored video", () => {
    const post = "https://www.instagram.com/reel/DgdKs-tx2XO";
    const linkOnly = firstSourcePlayback([{ normalizedUrl: post, instagramPlayback: "linkOnly" }]);
    expect(watchOnInstagramOnly(linkOnly)).toBe(true);
    expect(
      watchOnInstagramOnly({ videoUrl: "https://videos.test/a.mp4", instagramPlayback: "linkOnly" }),
    ).toBe(false);
    for (const instagramPlayback of ["playable", "notVideo", null] as const) {
      expect(watchOnInstagramOnly({ videoUrl: null, instagramPlayback })).toBe(false);
    }
    expect(watchOnInstagramOnly(null)).toBe(false);
  });
});
