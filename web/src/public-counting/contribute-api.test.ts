import { ApiError } from "@wolbachia/api-client";
import { describe, expect, test } from "vitest";
import { contributionFailure, readContributionToken } from "./contribute-api";

const TOKEN = "a".repeat(40) + "_-Z";

describe("the public counting link token (#458)", () => {
  test("is read only from the #t= fragment and must be a 43-character urlsafe token", () => {
    expect(readContributionToken(`#t=${TOKEN}`)).toBe(TOKEN);
    expect(readContributionToken(`#x=1&t=${TOKEN}`)).toBe(TOKEN);
    expect(readContributionToken("#t=short")).toBe("");
    expect(readContributionToken(`#t=${TOKEN}/../x`)).toBe("");
    expect(readContributionToken("")).toBe("");
  });
});

describe("contribution failures map codes to copy, never server text", () => {
  test("an unusable link, an outdated licence and the quota", () => {
    expect(
      contributionFailure(new ApiError(404, { code: "contribution_link_unavailable", detail: "x" }))
        .unavailable,
    ).toBe(true);
    const outdated = contributionFailure(
      new ApiError(409, {
        code: "contribution_licence_outdated",
        detail: "x",
        fields: {
          licence_version: [{ code: "contribution_licence_outdated", params: { version: "v2" } }],
        },
      }),
    );
    expect(outdated).toMatchObject({ outdatedVersion: "v2", params: { version: "v2" } });
    expect(
      contributionFailure(new ApiError(429, { code: "contribution_quota_exceeded", detail: "x" }))
        .key,
    ).toBe("publicCounting.public.quota");
    expect(contributionFailure(new Error("offline")).key).toBe("publicCounting.public.failed");
  });
});
