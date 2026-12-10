"use server";

import { revalidatePath } from "next/cache";

import { orgPath } from "@/lib/org-path";
import { UUID } from "@/modules/auth/constants";
import { requireSession } from "@/modules/auth/session";
import { revokeUserConnection } from "@/modules/oauth/service";
import { BusinessError, failure, type Result } from "@/shared/errors";

/** Disconnects one AI app from the signed-in person's account. Any role may revoke their own. */
export async function revokeConnectionAction(connectionId: string): Promise<Result> {
  try {
    const session = await requireSession();
    if (!UUID.test(connectionId)) throw new BusinessError("Conexão não encontrada. Atualize a página.");
    await revokeUserConnection(session.userId, connectionId);
    revalidatePath(orgPath(session.organizationId, "/integrations"));
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}
