import "dotenv/config"

import { hash as argonHash } from "@node-rs/argon2"

import { prismaAdmin } from "@/db/client"
import { businessToday } from "@/lib/today"
import { updateEntryNotes } from "@/modules/accounts/service"
import { DEFAULT_MARKERS } from "@/modules/markers/defaults"
import { generatePayout, listAvailableCredits } from "@/modules/payouts/service"
import { createPortalLink } from "@/modules/portal/service"
import { createSale } from "@/modules/sales/service"
import { createSettlement, manualSettleEntry } from "@/modules/settlements/service"

// Dados de demonstração do portal do favorecido (RN-38) para o banco de
// PREVIEW da Vercel — e só ele. Roda no build (package.json), depois do
// migrate, e não faz nada fora de VERCEL_ENV=preview: produção e máquina
// local nunca são tocadas. Idempotente: se a empresa de demonstração já
// existe, sai sem mexer em nada. Uma falha aqui não derruba o build.
//
// Roda com `tsx --conditions=react-server` para que os serviços (que
// importam "server-only") carreguem fora do Next — e é por isso que os dados
// nascem pelos mesmos serviços da aplicação (venda, conciliação, repasse),
// com status e saldos derivados exatamente como na tela.

const DEMO_DOCUMENT = "99000000000099"
const DEMO_EMAIL = "portal-demo@capi.test"
const DEMO_PASSWORD = "capi1234"

async function seed() {
  if (await prismaAdmin.organization.findUnique({ where: { document: DEMO_DOCUMENT } })) {
    console.log("[seed-preview] Empresa de demonstração já existe — nada a fazer.")
    return
  }

  const today = businessToday()
  // Dia `day` do mês `months` meses a partir do atual, ao meio-dia.
  const at = (months: number, day: number) => new Date(today.getFullYear(), today.getMonth() + months, day, 12)
  const plusDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12)

  const org = await prismaAdmin.organization.create({
    data: { name: "Ribeiro & Matos Gestão Rural (demo)", document: DEMO_DOCUMENT },
  })
  const o = org.id
  await prismaAdmin.marker.createMany({ data: DEFAULT_MARKERS.map((marker) => ({ organizationId: o, ...marker })) })

  const existingUser = await prismaAdmin.user.findUnique({ where: { email: DEMO_EMAIL } })
  const user =
    existingUser ??
    (await prismaAdmin.user.create({
      data: { name: "Admin Demo", email: DEMO_EMAIL, passwordHash: await argonHash(DEMO_PASSWORD) },
    }))
  await prismaAdmin.membership.create({ data: { organizationId: o, userId: user.id, role: "ADMIN" } })

  const category = await prismaAdmin.category.create({ data: { organizationId: o, name: "Venda de gado", type: "INCOME" } })
  const account = await prismaAdmin.bankAccount.create({
    data: {
      organizationId: o,
      name: "Asaas",
      bank: "Asaas",
      branchNumber: "0001",
      accountNumber: "100200-3",
      holderType: "COMPANY",
      controlStartDate: at(-6, 1),
    },
  })
  const contact = (name: string, contactType: "CLIENT" | "SUPPLIER" | "BENEFICIARY") =>
    prismaAdmin.contact.create({ data: { organizationId: o, name, personType: "COMPANY", contactTypes: [contactType] } })
  const frigorifico = await contact("Frigorífico Boi Forte", "CLIENT")
  const valeVerde = await contact("Agropecuária Vale Verde", "CLIENT")
  const marcos = await contact("Marcos Teixeira", "CLIENT")
  const sitio = await contact("Sítio Boa Vista", "CLIENT")
  const casaAgro = await contact("Casa Agropecuária Ideal", "SUPPLIER")
  const antonio = await contact("Antônio Ribeiro", "BENEFICIARY")
  const carlos = await contact("Carlos Antunes", "BENEFICIARY")

  const base = {
    categoryId: category.id,
    bankAccountId: account.id,
    billingType: "INSTALLMENTS" as const,
    billingFrequency: "MONTHLY" as const,
  }
  const installments = (dates: Date[], amount: number) =>
    dates.map((dueDate, index) => ({ installmentNumber: index + 1, dueDate, amount }))
  async function sale(input: Parameters<typeof createSale>[1]) {
    const created = await createSale(o, input)
    return prismaAdmin.entry.findMany({ where: { saleId: created.id }, orderBy: { installmentNumber: "asc" } })
  }

  // Venda dividida 60/40 entre Antônio e Carlos.
  const bois = await sale({
    ...base,
    contactId: frigorifico.id,
    description: "Venda de 120 bois gordos",
    totalAmount: 24_000_000,
    paymentMethod: "BOLETO",
    installmentsCount: 5,
    firstDueDate: at(-4, 10),
    installments: installments([at(-4, 10), at(-3, 10), at(-2, 10), at(-1, 10), at(0, 10)], 4_800_000),
    allocationMode: "PERCENTAGE",
    allocations: [
      { beneficiaryId: antonio.id, value: 60 },
      { beneficiaryId: carlos.id, value: 40 },
    ],
  })
  const novilhas = await sale({
    ...base,
    contactId: valeVerde.id,
    description: "Venda de 40 novilhas",
    totalAmount: 9_300_000,
    paymentMethod: "PIX",
    installmentsCount: 6,
    firstDueDate: at(-2, 25),
    installments: installments([at(-2, 25), at(-1, 25), at(0, 25), at(1, 25), at(2, 25), at(3, 25)], 1_550_000),
    allocationMode: "PERCENTAGE",
    allocations: [{ beneficiaryId: antonio.id, value: 100 }],
  })
  // Recebimentos de parcela única — o "avulso" com repasse.
  const bezerros = await sale({
    ...base,
    contactId: marcos.id,
    description: "Venda de 30 bezerros",
    totalAmount: 720_000,
    paymentMethod: "BANK_TRANSFER",
    installmentsCount: 1,
    firstDueDate: today,
    installments: installments([today], 720_000),
    allocationMode: "PERCENTAGE",
    allocations: [{ beneficiaryId: antonio.id, value: 100 }],
  })
  const arrendamento = await sale({
    ...base,
    contactId: sitio.id,
    description: "Arrendamento de pasto",
    totalAmount: 350_000,
    paymentMethod: "PIX",
    installmentsCount: 1,
    firstDueDate: at(-1, 5),
    installments: installments([at(-1, 5)], 350_000),
    allocationMode: "PERCENTAGE",
    allocations: [{ beneficiaryId: antonio.id, value: 100 }],
  })
  await sale({
    ...base,
    contactId: sitio.id,
    description: "Arrendamento de pasto",
    totalAmount: 350_000,
    paymentMethod: "PIX",
    installmentsCount: 1,
    firstDueDate: at(1, 5),
    installments: installments([at(1, 5)], 350_000),
    allocationMode: "PERCENTAGE",
    allocations: [{ beneficiaryId: antonio.id, value: 100 }],
  })

  const statement = await prismaAdmin.import.create({
    data: { organizationId: o, bankAccountId: account.id, fileName: "asaas-demo.ofx" },
  })
  let reference = 0
  async function bankTransaction(date: Date, amount: number, description: string) {
    return prismaAdmin.bankTransaction.create({
      data: {
        organizationId: o,
        bankAccountId: account.id,
        importId: statement.id,
        bankReference: `demo-${reference++}`,
        date,
        amount,
        description,
      },
    })
  }
  async function receive(entryId: string, amount: number, date: Date, interest = 0) {
    const transaction = await bankTransaction(date, amount + interest, "PIX RECEBIDO")
    await createSettlement(o, { entryId, bankTransactionId: transaction.id, settledAmount: amount, settledAt: date, interest })
  }

  await receive(bois[0].id, 4_800_000, plusDays(at(-4, 10), 1))
  await receive(bois[1].id, 4_800_000, at(-3, 10))
  await receive(bois[2].id, 4_800_000, plusDays(at(-2, 10), 4), 48_000)
  await receive(novilhas[0].id, 1_550_000, at(-2, 25))
  await receive(novilhas[1].id, 900_000, plusDays(at(-1, 25), 2))
  await manualSettleEntry(o, { entryId: arrendamento[0].id, settledAt: at(-1, 5), note: "Pago direto ao Antônio" })

  // Repasses do Antônio: o das parcelas 1 e 2 (já pago), e o da 3 dividido
  // com a Casa Agropecuária, a pedido dele (RN-37).
  const credits = await listAvailableCredits(o, antonio.id)
  const of = (entryId: string) =>
    credits
      .filter((credit) => credit.entryId === entryId)
      .map(({ settlementId, allocationId }) => ({ settlementId, allocationId }))
  await generatePayout(o, {
    beneficiaryId: antonio.id,
    dueDate: plusDays(at(-3, 10), 2),
    credits: [...of(bois[0].id), ...of(bois[1].id)],
  })
  await generatePayout(o, {
    beneficiaryId: antonio.id,
    dueDate: plusDays(at(-2, 10), 6),
    credits: of(bois[2].id),
    amount: 200_000,
    payeeId: casaAgro.id,
    description: "Ração — a pedido do Antônio",
  })
  await generatePayout(o, { beneficiaryId: antonio.id, dueDate: plusDays(at(-2, 10), 6), credits: of(bois[2].id) })

  const firstPayout = await prismaAdmin.payout.findFirstOrThrow({
    where: { organizationId: o, beneficiaryId: antonio.id },
    orderBy: { createdAt: "asc" },
  })
  const paidOut = await bankTransaction(plusDays(at(-3, 10), 2), -firstPayout.amount, "PIX ENVIADO ANTONIO RIBEIRO")
  await createSettlement(o, {
    entryId: firstPayout.entryId,
    bankTransactionId: paidOut.id,
    settledAmount: firstPayout.amount,
    settledAt: plusDays(at(-3, 10), 2),
  })

  const markers = await prismaAdmin.marker.findMany({ where: { organizationId: o, type: "RECEIVABLE" } })
  const marker = (name: string) => markers.find((item) => item.name === name)?.id ?? markers[0]?.id ?? null
  await updateEntryNotes(o, bois[3].id, {
    markerId: marker("Cobrado, sem retorno"),
    notes: "Frigorífico pediu prorrogação de 15 dias. Cobramos de novo e aguardamos a confirmação por escrito.",
  })
  await updateEntryNotes(o, novilhas[1].id, {
    markerId: marker("Pagamento combinado"),
    notes: "Comprador pagou R$ 9.000,00 e combinou o restante para a próxima semana.",
  })
  await updateEntryNotes(o, bezerros[0].id, { markerId: marker("Em negociação"), notes: null })

  await createPortalLink(o, antonio.id, user.id)

  console.log(
    `[seed-preview] Empresa de demonstração criada. Entre com ${DEMO_EMAIL} / ${DEMO_PASSWORD} e copie o link do ` +
      "Antônio Ribeiro em Contatos ou Repasses.",
  )
}

async function main() {
  const env = process.env.VERCEL_ENV
  if (env !== "preview" || !process.env.DATABASE_URL) {
    console.log(`[seed-preview] Pulado (VERCEL_ENV=${env ?? "not set"}): só roda no banco de preview.`)
    return
  }
  try {
    await seed()
  } catch (error) {
    // Dado de demonstração não vale um build de preview quebrado.
    console.error("[seed-preview] Falhou, o build segue:", error)
  }
}

main().finally(() => process.exit(0))
