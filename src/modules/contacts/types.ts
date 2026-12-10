export type PersonType = "INDIVIDUAL" | "COMPANY"
export type ContactType = "CLIENT" | "SUPPLIER" | "BENEFICIARY" | "EMPLOYEE" | "PARTNER"

/** Todos os tipos, na ordem em que aparecem na tela e são guardados no contato. */
export const CONTACT_TYPES: readonly ContactType[] = ["CLIENT", "BENEFICIARY", "SUPPLIER", "EMPLOYEE", "PARTNER"]

/** Sem repetição e na ordem de CONTACT_TYPES — o primeiro é o tipo principal. */
export function sortContactTypes(types: readonly ContactType[]): ContactType[] {
  return CONTACT_TYPES.filter((type) => types.includes(type))
}

export interface BankDetails {
  pixKey: string
  bank: string
  branchNumber: string
  accountNumber: string
  accountType: string
  accountHolder: string
}

export interface Contact {
  id: string
  name: string
  legalName: string | null
  document: string | null
  personType: PersonType
  /** Um contato pode ter vários papéis (ex.: Cliente e Favorecido); nunca vazio. */
  contactTypes: ContactType[]
  phone: string | null
  email: string | null
  city: string | null
  state: string | null
  bankDetails: BankDetails | null
  active: boolean
}
