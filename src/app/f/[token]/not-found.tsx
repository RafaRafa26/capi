import { AuthShell } from "@/components/auth/auth-shell"

// Token adulterado, link revogado ou contato que deixou de ser favorecido:
// a mesma resposta para todos, sem dizer qual — nada para sondar.
export default function PortalNotFound() {
  return (
    <AuthShell
      title="Link indisponível"
      description="Este link não está mais ativo. Peça um novo link à empresa que enviou para você."
    >
      {null}
    </AuthShell>
  )
}
