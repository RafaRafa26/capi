import { describe, expect, it } from "vitest"

import { posthogRegion } from "./config"

describe("PostHog region", () => {
  it("reads the region variable loosely", () => {
    expect(posthogRegion("us", undefined)).toBe("us")
    expect(posthogRegion(" US ", undefined)).toBe("us")
    expect(posthogRegion("eu", "https://us.i.posthog.com")).toBe("eu")
  })

  it("falls back to the host PostHog's setup page lists", () => {
    expect(posthogRegion(undefined, "https://us.i.posthog.com")).toBe("us")
    expect(posthogRegion("", "https://us.posthog.com/")).toBe("us")
    expect(posthogRegion(undefined, "https://eu.i.posthog.com")).toBe("eu")
  })

  it("accepts the host pasted into the region variable", () => {
    expect(posthogRegion("https://us.i.posthog.com", undefined)).toBe("us")
    expect(posthogRegion("https://eu.i.posthog.com", undefined)).toBe("eu")
  })

  it("defaults to eu", () => {
    expect(posthogRegion(undefined, undefined)).toBe("eu")
    expect(posthogRegion("brazil", undefined)).toBe("eu")
  })
})
