"use server";

import { revalidatePath } from "next/cache";

import { orgPath } from "@/lib/org-path";
import { requireSession } from "@/modules/auth/session";
import { createContact, createQuickContact, updateContact } from "@/modules/contacts/service";
import { createPortalLink, revokePortalLink } from "@/modules/portal/service";
import { portalPath } from "@/modules/portal/token";
import { contactInputSchema, quickContactSchema } from "@/modules/contacts/schema";
import { failure, type Result } from "@/shared/errors";
import type { Contact } from "@/modules/contacts/types";

export async function createContactAction(form: FormData): Promise<Result> {
  try {
    const session = await requireSession("write");

    const payload = JSON.parse(String(form.get("payload") ?? "{}"));
    const parsed = contactInputSchema.safeParse(payload);

    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, error: issue.message, field: String(issue.path[0]) };
    }

    await createContact(session.organizationId, parsed.data);
    revalidatePath(orgPath(session.organizationId, "/contacts"));

    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}

export async function updateContactAction(id: string, form: FormData): Promise<Result> {
  try {
    const session = await requireSession("write");

    const payload = JSON.parse(String(form.get("payload") ?? "{}"));
    const parsed = contactInputSchema.safeParse(payload);

    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, error: issue.message, field: String(issue.path[0]) };
    }

    await updateContact(session.organizationId, id, parsed.data);
    revalidatePath(orgPath(session.organizationId, "/contacts"));

    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}

/** Quick-add used by the Registrar sheet (venda/despesa)' contact combobox. */
export async function createQuickContactAction(form: FormData): Promise<Result<Contact>> {
  try {
    const session = await requireSession("write");

    const parsed = quickContactSchema.safeParse({
      name: String(form.get("name") ?? ""),
      contactType: String(form.get("contactType") ?? ""),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, error: issue.message, field: String(issue.path[0]) };
    }

    const contact = await createQuickContact(session.organizationId, parsed.data.name, parsed.data.contactType);
    revalidatePath(orgPath(session.organizationId, "/contacts"));

    return { ok: true, data: contact };
  } catch (error) {
    return failure(error);
  }
}

// Portal do favorecido (RN-38): só o administrador gera e revoga o link.
// Ele aparece em Contatos e em Repasses, então as duas telas se atualizam.
function revalidatePortalScreens(organizationId: string) {
  revalidatePath(orgPath(organizationId, "/contacts"));
  revalidatePath(orgPath(organizationId, "/payout"));
}

export async function generatePortalLinkAction(contactId: string): Promise<Result<{ path: string }>> {
  try {
    const session = await requireSession("managePortal");
    const link = await createPortalLink(session.organizationId, contactId, session.userId);
    revalidatePortalScreens(session.organizationId);
    return { ok: true, data: { path: portalPath(link.id) } };
  } catch (error) {
    return failure(error);
  }
}

export async function revokePortalLinkAction(contactId: string): Promise<Result> {
  try {
    const session = await requireSession("managePortal");
    await revokePortalLink(session.organizationId, contactId, session.userId);
    revalidatePortalScreens(session.organizationId);
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}
