import "server-only"

import { createHmac, timingSafeEqual } from "node:crypto"

import { BusinessError } from "@/shared/errors"

// O token do link do portal do favorecido (RN-38): o id do PortalLink seguido
// de uma assinatura HMAC-SHA256 desse id, feita com PORTAL_LINK_SECRET. Nada
// disso fica no banco, que guarda só o id — então o sistema remonta o mesmo
// link sempre que alguém clica em "Copiar link" (link fixo), e uma cópia do
// banco sem a chave não basta para montar link nenhum.
//
// Formato: 22 caracteres base64url do UUID (16 bytes) + 22 da assinatura
// truncada em 128 bits. 128 bits de assinatura não se adivinham por força
// bruta. Trocar a chave invalida todos os links de uma vez.

const SECRET_ENV = "PORTAL_LINK_SECRET"
const MIN_SECRET_LENGTH = 32
const ID_BYTES = 16
const MAC_BYTES = 16
const TOKEN = /^[A-Za-z0-9_-]{44}$/
// Separa este uso da chave de qualquer outro que ela venha a ter.
const CONTEXT = "capi:portal-link:v1:"

function secret(): string | null {
  const value = process.env[SECRET_ENV]
  return value && value.length >= MIN_SECRET_LENGTH ? value : null
}

/** Se o servidor tem a chave — sem ela, o portal fica desligado. */
export function isPortalConfigured(): boolean {
  return secret() !== null
}

function uuidToBytes(id: string): Buffer {
  return Buffer.from(id.replace(/-/g, ""), "hex")
}

function bytesToUuid(bytes: Buffer): string {
  const hex = bytes.toString("hex")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function sign(key: string, idBytes: Buffer): Buffer {
  return createHmac("sha256", key).update(CONTEXT).update(idBytes).digest().subarray(0, MAC_BYTES)
}

/** O token do link `linkId`. Lança se o servidor não tiver a chave configurada. */
export function signPortalToken(linkId: string): string {
  const key = secret()
  if (!key) {
    throw new BusinessError("O portal do favorecido não está configurado neste servidor (PORTAL_LINK_SECRET).")
  }
  const idBytes = uuidToBytes(linkId)
  if (idBytes.length !== ID_BYTES) throw new Error("Invalid portal link id.")
  return idBytes.toString("base64url") + sign(key, idBytes).toString("base64url")
}

/** O id do link, se o token for autêntico; null para qualquer outra coisa. */
export function verifyPortalToken(token: string): string | null {
  const key = secret()
  if (!key) {
    console.error(`[portal] ${SECRET_ENV} não configurada: nenhum link do portal abre.`)
    return null
  }
  if (!TOKEN.test(token)) return null

  const idBytes = Buffer.from(token.slice(0, 22), "base64url")
  const mac = Buffer.from(token.slice(22), "base64url")
  if (idBytes.length !== ID_BYTES || mac.length !== MAC_BYTES) return null
  // Só a grafia canônica: base64 aceita variações no último caractere que
  // decodificam igual, e um link deve ter um único endereço.
  if (idBytes.toString("base64url") + mac.toString("base64url") !== token) return null

  return timingSafeEqual(mac, sign(key, idBytes)) ? bytesToUuid(idBytes) : null
}

/** O caminho do portal, sem origem — a tela que copia junta window.location.origin. */
export function portalPath(linkId: string): string {
  return `/f/${signPortalToken(linkId)}`
}
