import { cn } from "@/lib/utils"
import type { ContactType, PersonType } from "@/modules/contacts/types"

export const contactTypeLabel: Record<ContactType, string> = {
  CLIENT: "Cliente",
  SUPPLIER: "Fornecedor",
  BENEFICIARY: "Favorecido",
  EMPLOYEE: "Funcionário",
  PARTNER: "Sócio",
}

/** "Cliente, Favorecido" — os papéis de um contato, na ordem guardada. */
export function contactTypesLabel(types: readonly ContactType[]): string {
  return types.map((type) => contactTypeLabel[type]).join(", ")
}

/** Plural, para as abas da lista. */
export const contactTypePlural: Record<ContactType, string> = {
  CLIENT: "Clientes",
  SUPPLIER: "Fornecedores",
  BENEFICIARY: "Favorecidos",
  EMPLOYEE: "Funcionários",
  PARTNER: "Sócios",
}

export const personTypeLabel: Record<PersonType, string> = {
  INDIVIDUAL: "Pessoa física",
  COMPANY: "Pessoa jurídica",
}

// Um tom por tipo, da paleta dos marcadores (globals.css): o tipo se lê de
// longe na lista, sem precisar do selo. Com vários papéis, vale o primeiro
// (o principal, na ordem de CONTACT_TYPES).
const typeHue: Record<ContactType, string> = {
  CLIENT: "blue",
  SUPPLIER: "amber",
  BENEFICIARY: "violet",
  EMPLOYEE: "green",
  PARTNER: "pink",
}

function initials(name: string): string {
  const words = name.split(/\s+/).filter((word) => word.length > 2 || /^[A-ZÀ-Ú]/.test(word))
  return (words.length > 0 ? words : [name])
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("")
}

export function ContactAvatar({ name, type, size = "md" }: { name: string; type: ContactType; size?: "md" | "lg" }) {
  const hue = typeHue[type]
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-lg font-bold",
        size === "lg" ? "size-10 text-sm" : "size-8 text-xs",
      )}
      style={{
        backgroundColor: `color-mix(in oklch, var(--marker-${hue}) 18%, transparent)`,
        color: `var(--marker-${hue}-text)`,
      }}
    >
      {initials(name)}
    </span>
  )
}
