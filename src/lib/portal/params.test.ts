import { describe, expect, it } from "vitest"

import { parseChipsFromParams, parsePeriodFromParams } from "@/lib/accounts/params"
import { portalReportParams, withPortalDefaults } from "./params"

const today = new Date(2026, 11, 2)

describe("portal params", () => {
  it("opens on the whole period, but keeps a period the favorecido chose", () => {
    expect(parsePeriodFromParams(withPortalDefaults(new URLSearchParams()), today).preset).toBe("all")
    expect(parsePeriodFromParams(withPortalDefaults(new URLSearchParams("period=month")), today).preset).toBe("month")
  })

  it("pins the report to the favorecido and drops filters the portal doesn't offer", () => {
    const params = portalReportParams(
      new URLSearchParams("f_contact=Outro&f_bankAccount=Asaas&f_marker=Cobrado%252C%20sem%20retorno"),
      "Antônio, o Ribeiro",
    )
    expect(parseChipsFromParams(params)).toEqual({
      contact: ["Antônio, o Ribeiro"],
      marker: ["Cobrado, sem retorno"],
    })
    expect(params.get("period")).toBe("all")
  })
})
