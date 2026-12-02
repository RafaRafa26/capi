"use client"

import { Analytics } from "@vercel/analytics/next"

import { sanitizeUrl } from "@/lib/analytics/sanitize"

// Vercel Analytics recebe a URL de cada página vista. Passa pela mesma
// limpeza do PostHog (src/lib/analytics/sanitize.ts): sem query string e sem
// os segmentos que são credencial — o token do convite e o do portal do
// favorecido, que abre a conta dele sem login.
export function VercelAnalytics() {
  return <Analytics beforeSend={(event) => ({ ...event, url: sanitizeUrl(event.url) })} />
}
