import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { prismaAdmin } from "@/db/client"
import { createTestOrganization, removeTestOrganizations, type TestOrg } from "@/db/__tests__/environment"
import { generatePayout, listAvailableCredits } from "@/modules/payouts/service"
import { createSettlement } from "@/modules/settlements/service"
import { BusinessError, NotFound } from "@/shared/errors"
import {
  createPortalLink,
  getPortalData,
  listActivePortalLinks,
  listPortalLinkViews,
  recordPortalAccess,
  resolvePortalToken,
  revokePortalLink,
} from "./service"
import { portalPath, signPortalToken, verifyPortalToken } from "./token"

const SECRET = "test-portal-secret-0123456789abcdef-0123456789"

let orgA: TestOrg
let orgB: TestOrg

beforeAll(async () => {
  vi.stubEnv("PORTAL_LINK_SECRET", SECRET)
  orgA = await createTestOrganization("Portal A")
  orgB = await createTestOrganization("Portal B")
})

afterEach(() => {
  vi.stubEnv("PORTAL_LINK_SECRET", SECRET)
})

afterAll(async () => {
  vi.unstubAllEnvs()
  await removeTestOrganizations([orgA.id, orgB.id])
})

async function newContact(org: TestOrg, name: string, contactType: "BENEFICIARY" | "CLIENT" = "BENEFICIARY") {
  return prismaAdmin.contact.create({
    data: {
      organizationId: org.id,
      name,
      document: `portal-${name}-${Date.now()}-${Math.random()}`,
      personType: "INDIVIDUAL",
      contactTypes: [contactType],
    },
  })
}

/** Uma venda com uma parcela por item de `installments`, dividida entre os favorecidos dados. */
async function createSale(
  org: TestOrg,
  description: string,
  installments: number[],
  allocations: { beneficiaryId: string; amount: number }[],
) {
  const totalAmount = installments.reduce((sum, amount) => sum + amount, 0)
  return prismaAdmin.sale.create({
    data: {
      organizationId: org.id,
      contactId: org.contactId,
      categoryId: org.categoryId,
      bankAccountId: org.bankAccountId,
      description,
      totalAmount,
      paymentMethod: "PIX",
      billingType: "INSTALLMENTS",
      installmentsCount: installments.length,
      billingFrequency: "MONTHLY",
      firstDueDate: new Date(2026, 7, 10),
      entries: {
        create: installments.map((amount, index) => ({
          organizationId: org.id,
          contactId: org.contactId,
          categoryId: org.categoryId,
          bankAccountId: org.bankAccountId,
          installmentNumber: index + 1,
          type: "RECEIVABLE" as const,
          description,
          dueDate: new Date(2026, 7 + index, 10),
          amount,
          paymentMethod: "PIX" as const,
        })),
      },
      allocations: {
        create: allocations.map((allocation, order) => ({
          organizationId: org.id,
          beneficiaryId: allocation.beneficiaryId,
          mode: "FIXED_AMOUNT" as const,
          amount: allocation.amount,
          order,
        })),
      },
    },
    include: { entries: { orderBy: { installmentNumber: "asc" } } },
  })
}

async function settle(org: TestOrg, entryId: string, amount: number) {
  const bankImport = await prismaAdmin.import.create({
    data: { organizationId: org.id, bankAccountId: org.bankAccountId, fileName: "test.ofx" },
  })
  const transaction = await prismaAdmin.bankTransaction.create({
    data: {
      organizationId: org.id,
      bankAccountId: org.bankAccountId,
      importId: bankImport.id,
      bankReference: `ref-${Date.now()}-${Math.random()}`,
      date: new Date(2026, 7, 10),
      amount,
      description: "PIX RECEBIDO FULANO CPF 000",
    },
  })
  await createSettlement(org.id, {
    entryId,
    bankTransactionId: transaction.id,
    settledAmount: amount,
    settledAt: new Date(2026, 7, 10),
  })
}

describe("portal token (RN-38)", () => {
  const linkId = "6f1c2b9e-3d4a-4b5c-8d7e-9f0a1b2c3d4e"

  it("round-trips the link id and has a fixed shape", () => {
    const token = signPortalToken(linkId)
    expect(token).toMatch(/^[A-Za-z0-9_-]{44}$/)
    expect(signPortalToken(linkId)).toBe(token)
    expect(verifyPortalToken(token)).toBe(linkId)
    expect(portalPath(linkId)).toBe(`/f/${token}`)
  })

  it("rejects a tampered token, another key's token and garbage", () => {
    const token = signPortalToken(linkId)
    const flipped = token.slice(0, 30) + (token[30] === "A" ? "B" : "A") + token.slice(31)
    expect(verifyPortalToken(flipped)).toBeNull()
    // Trocar o id sem a chave não produz uma assinatura válida.
    const otherId = signPortalToken("00000000-0000-4000-8000-000000000000")
    expect(verifyPortalToken(otherId.slice(0, 22) + token.slice(22))).toBeNull()
    expect(verifyPortalToken("")).toBeNull()
    expect(verifyPortalToken("not-a-token")).toBeNull()

    vi.stubEnv("PORTAL_LINK_SECRET", "another-secret-0123456789abcdef-0123456789")
    expect(verifyPortalToken(token)).toBeNull()
  })

  it("is off without a key: no link is signed and none opens", () => {
    const token = signPortalToken(linkId)
    vi.stubEnv("PORTAL_LINK_SECRET", "")
    vi.spyOn(console, "error").mockImplementationOnce(() => {})
    expect(() => signPortalToken(linkId)).toThrow(BusinessError)
    expect(verifyPortalToken(token)).toBeNull()
  })
})

describe("portal links", () => {
  it("creates one active link per favorecido and resolves it to that favorecido", async () => {
    const beneficiary = await newContact(orgA, "Antônio Ribeiro")
    const link = await createPortalLink(orgA.id, beneficiary.id, orgA.userId)
    expect(link.createdByName).toBe("Test User")

    await expect(createPortalLink(orgA.id, beneficiary.id, orgA.userId)).rejects.toThrow("já tem um link ativo")

    const access = await resolvePortalToken(signPortalToken(link.id))
    expect(access).toMatchObject({
      linkId: link.id,
      organizationId: orgA.id,
      organizationName: "Test Portal A",
      contactId: beneficiary.id,
      contactName: "Antônio Ribeiro",
    })
  })

  it("only gives favorecidos a portal", async () => {
    const client = await newContact(orgA, "Frigorífico", "CLIENT")
    await expect(createPortalLink(orgA.id, client.id, orgA.userId)).rejects.toThrow("Favorecido")
  })

  it("stops opening at once when revoked, and a new link is a different address", async () => {
    const beneficiary = await newContact(orgA, "Carlos Antunes")
    const first = await createPortalLink(orgA.id, beneficiary.id, orgA.userId)
    const firstToken = signPortalToken(first.id)

    await revokePortalLink(orgA.id, beneficiary.id, orgA.userId)
    expect(await resolvePortalToken(firstToken)).toBeNull()
    await expect(revokePortalLink(orgA.id, beneficiary.id, orgA.userId)).rejects.toBeInstanceOf(NotFound)

    const second = await createPortalLink(orgA.id, beneficiary.id, orgA.userId)
    expect(signPortalToken(second.id)).not.toBe(firstToken)
    expect((await resolvePortalToken(signPortalToken(second.id)))?.linkId).toBe(second.id)

    const revoked = await prismaAdmin.portalLink.findUniqueOrThrow({ where: { id: first.id } })
    expect(revoked.revokedById).toBe(orgA.userId)
  })

  it("stops opening when the contact is no longer a favorecido", async () => {
    const beneficiary = await newContact(orgA, "Ex-favorecido")
    const link = await createPortalLink(orgA.id, beneficiary.id, orgA.userId)
    await prismaAdmin.contact.update({ where: { id: beneficiary.id }, data: { contactTypes: ["CLIENT"] } })
    expect(await resolvePortalToken(signPortalToken(link.id))).toBeNull()
  })

  it("counts accesses", async () => {
    const beneficiary = await newContact(orgA, "Helena Prado")
    const link = await createPortalLink(orgA.id, beneficiary.id, orgA.userId)
    const access = (await resolvePortalToken(signPortalToken(link.id)))!
    await recordPortalAccess(access)
    await recordPortalAccess(access)

    const status = (await listActivePortalLinks(orgA.id)).find((item) => item.id === link.id)
    expect(status?.accessCount).toBe(2)
    expect(status?.lastAccessedAt).toBeInstanceOf(Date)
  })

  it("lists only the organization's own links (RLS) and refuses another's contact", async () => {
    const fromB = await newContact(orgB, "Favorecido de B")
    const linkB = await createPortalLink(orgB.id, fromB.id, orgB.userId)

    const idsA = (await listActivePortalLinks(orgA.id)).map((link) => link.id)
    expect(idsA).not.toContain(linkB.id)
    expect((await listActivePortalLinks(orgB.id)).map((link) => link.id)).toContain(linkB.id)

    // O contato de B não existe para A: nem gerar nem revogar.
    await expect(createPortalLink(orgA.id, fromB.id, orgA.userId)).rejects.toBeInstanceOf(NotFound)
    await expect(revokePortalLink(orgA.id, fromB.id, orgA.userId)).rejects.toBeInstanceOf(NotFound)
  })
})

describe("getPortalData", () => {
  it("shows every receivable that involves the favorecido, and nothing else", async () => {
    const me = await newContact(orgA, "Eu")
    const partner = await newContact(orgA, "Sócio")
    const stranger = await newContact(orgA, "Outro")

    const shared = await createSale(orgA, "Venda de 120 bois", [48_000, 48_000], [
      { beneficiaryId: me.id, amount: 57_600 },
      { beneficiaryId: partner.id, amount: 38_400 },
    ])
    // Recebimento de parcela única (o "avulso" com repasse).
    const single = await createSale(orgA, "Venda de bezerros", [7_200], [{ beneficiaryId: me.id, amount: 7_200 }])
    const notMine = await createSale(orgA, "Venda de outro", [9_999], [{ beneficiaryId: stranger.id, amount: 9_999 }])

    const fromB = await newContact(orgB, "Favorecido de B")
    await createSale(orgB, "Venda em B", [5_000], [{ beneficiaryId: fromB.id, amount: 5_000 }])

    const link = await createPortalLink(orgA.id, me.id, orgA.userId)
    const access = (await resolvePortalToken(signPortalToken(link.id)))!
    const data = await getPortalData(access)

    const ids = data.entries.map((entry) => entry.id).sort()
    expect(ids).toEqual([...shared.entries.map((entry) => entry.id), single.entries[0].id].sort())
    expect(ids).not.toContain(notMine.entries[0].id)
    expect(data.beneficiaryName).toBe("Eu")

    // A destinação mostra o outro favorecido da venda dividida.
    const first = data.entries.find((entry) => entry.id === shared.entries[0].id)!
    expect(first.allocations.map((allocation) => allocation.beneficiaryName)).toEqual(["Eu", "Sócio"])
  })

  it("lists, per receivable, the payouts made to the favorecido — without the bank statement text", async () => {
    const me = await newContact(orgA, "Com repasse")
    const sale = await createSale(orgA, "Venda com repasse", [10_000], [{ beneficiaryId: me.id, amount: 10_000 }])
    const entryId = sale.entries[0].id
    await settle(orgA, entryId, 10_000)

    const credits = await listAvailableCredits(orgA.id, me.id)
    await generatePayout(orgA.id, {
      beneficiaryId: me.id,
      dueDate: new Date(2026, 7, 12),
      credits: credits.map(({ settlementId, allocationId }) => ({ settlementId, allocationId })),
    })

    const link = await createPortalLink(orgA.id, me.id, orgA.userId)
    const data = await getPortalData((await resolvePortalToken(signPortalToken(link.id)))!)

    expect(data.payoutsByEntry[entryId]).toEqual([
      expect.objectContaining({ amount: 10_000, payoutAmount: 10_000, status: "PENDING", paidTo: null }),
    ])
    const entry = data.entries.find((item) => item.id === entryId)!
    expect(entry.settlements).toHaveLength(1)
    expect(entry.settlements[0].bankTransaction).toBeNull()
  })
})

describe("listPortalLinkViews", () => {
  it("rebuilds the same fixed path every time, and only for who may copy", async () => {
    const beneficiary = await newContact(orgA, "Link fixo")
    const link = await createPortalLink(orgA.id, beneficiary.id, orgA.userId)

    const first = await listPortalLinkViews(orgA.id, true)
    const again = await listPortalLinkViews(orgA.id, true)
    expect(first[beneficiary.id].path).toBe(`/f/${signPortalToken(link.id)}`)
    expect(again[beneficiary.id].path).toBe(first[beneficiary.id].path)

    const forViewer = await listPortalLinkViews(orgA.id, false)
    expect(forViewer[beneficiary.id]).toMatchObject({ id: link.id, path: null })
  })
})
