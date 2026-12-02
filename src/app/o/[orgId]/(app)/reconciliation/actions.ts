"use server";

import { revalidatePath } from "next/cache";

import { track } from "@/lib/analytics/server";
import { orgPath } from "@/lib/org-path";
import { requireSession } from "@/modules/auth/session";
import { getBankAccountStatement } from "@/modules/bank-accounts/service";
import type { BankAccountStatement } from "@/modules/bank-accounts/types";
import {
  createAndSettlePayableInputSchema,
  createAndSettleTransferInputSchema,
  createSettlementBatchInputSchema,
  createSettlementInputSchema,
  manualSettleInputSchema,
  listCandidateEntriesInputSchema,
} from "@/modules/settlements/schema";
import {
  createAndSettlePayable,
  createAndSettleReceivable,
  createAndSettleTransfer,
  createSettlement,
  createSettlementBatch,
  deleteTransfer,
  getMatchInfoForTransactions,
  getTransfer,
  listCandidateEntries,
  manualSettleEntry,
  undoBankTransactionReconciliation,
} from "@/modules/settlements/service";
import type { CandidateEntry, TransactionMatchInfo, TransferDetail } from "@/modules/settlements/types";
import { importStatementInputSchema } from "@/modules/statements/schema";
import {
  deleteBankTransaction,
  getImportSummary,
  importStatement,
  listBankTransactions,
  listImports,
} from "@/modules/statements/service";
import type {
  BankTransaction,
  ImportStatementResult,
  ImportSummary,
  StatementImport,
} from "@/modules/statements/types";
import { failure, type Result } from "@/shared/errors";

export async function getBankAccountStatementAction(bankAccountId: string): Promise<Result<BankAccountStatement>> {
  try {
    const session = await requireSession();
    const statement = await getBankAccountStatement(session.organizationId, bankAccountId);
    return { ok: true, data: statement };
  } catch (error) {
    return failure(error);
  }
}

export async function importStatementAction(form: FormData): Promise<Result<ImportStatementResult>> {
  try {
    const session = await requireSession("write");

    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, error: "Selecione um arquivo OFX.", field: "file" };
    }

    const parsed = importStatementInputSchema.safeParse({
      bankAccountId: String(form.get("bankAccountId") ?? ""),
      fileName: file.name,
      content: await file.text(),
    });

    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, error: issue.message, field: String(issue.path[0]) };
    }

    const result = await importStatement(session.organizationId, session.userId, parsed.data);
    // A lista de contas mostra as conciliações pendentes.
    revalidatePath(orgPath(session.organizationId, "/accounts"));
    track(session, "statement_imported", {
      imported_count: result.importedCount,
      duplicate_count: result.duplicateCount,
      total_count: result.totalCount,
    });
    return { ok: true, data: result };
  } catch (error) {
    return failure(error);
  }
}

export async function listImportsAction(bankAccountId: string): Promise<Result<StatementImport[]>> {
  try {
    const session = await requireSession();
    const imports = await listImports(session.organizationId, bankAccountId);
    return { ok: true, data: imports };
  } catch (error) {
    return failure(error);
  }
}

export async function getImportSummaryAction(bankAccountId: string): Promise<Result<ImportSummary>> {
  try {
    const session = await requireSession();
    const summary = await getImportSummary(session.organizationId, bankAccountId);
    return { ok: true, data: summary };
  } catch (error) {
    return failure(error);
  }
}

export async function listBankTransactionsAction(bankAccountId: string): Promise<Result<BankTransaction[]>> {
  try {
    const session = await requireSession();
    const transactions = await listBankTransactions(session.organizationId, bankAccountId);
    return { ok: true, data: transactions };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteBankTransactionAction(id: string): Promise<Result> {
  try {
    const session = await requireSession("write");
    await deleteBankTransaction(session.organizationId, id);
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}

export async function listCandidateEntriesAction(input: unknown): Promise<Result<CandidateEntry[]>> {
  try {
    const session = await requireSession();
    const parsed = listCandidateEntriesInputSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, error: issue.message, field: String(issue.path[0]) };
    }
    const entries = await listCandidateEntries(session.organizationId, parsed.data);
    return { ok: true, data: entries };
  } catch (error) {
    return failure(error);
  }
}

export async function getMatchInfoForTransactionsAction(bankTransactionIds: string[]): Promise<Result<TransactionMatchInfo[]>> {
  try {
    const session = await requireSession();
    const info = await getMatchInfoForTransactions(session.organizationId, bankTransactionIds);
    return { ok: true, data: info };
  } catch (error) {
    return failure(error);
  }
}

export async function createSettlementAction(input: unknown): Promise<Result> {
  try {
    const session = await requireSession("write");
    const parsed = createSettlementInputSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, error: issue.message, field: String(issue.path[0]) };
    }
    await createSettlement(session.organizationId, parsed.data);
    track(session, "reconciliation_confirmed", { kind: "existing_entry", entry_count: 1 });
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}

export async function createSettlementBatchAction(input: unknown): Promise<Result> {
  try {
    const session = await requireSession("write");
    const parsed = createSettlementBatchInputSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, error: issue.message, field: String(issue.path[0]) };
    }
    await createSettlementBatch(session.organizationId, parsed.data);
    track(session, "reconciliation_confirmed", { kind: "existing_entry", entry_count: parsed.data.items.length });
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}

/** Desconciliar pelo extrato da conta — a transação volta para a tela de conciliação. */
export async function undoBankTransactionReconciliationAction(bankTransactionId: string): Promise<Result> {
  try {
    const session = await requireSession("write");
    await undoBankTransactionReconciliation(session.organizationId, bankTransactionId);
    revalidatePath(orgPath(session.organizationId, "/accounts"));
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}

export async function manualSettleEntryAction(input: unknown): Promise<Result> {
  try {
    const session = await requireSession("write");
    const parsed = manualSettleInputSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, error: issue.message, field: String(issue.path[0]) };
    }
    await manualSettleEntry(session.organizationId, parsed.data);
    track(session, "manual_settlement_confirmed");
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}

export async function createAndSettlePayableAction(input: unknown): Promise<Result> {
  try {
    const session = await requireSession("write");
    const parsed = createAndSettlePayableInputSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, error: issue.message, field: String(issue.path[0]) };
    }
    await createAndSettlePayable(session.organizationId, parsed.data);
    track(session, "reconciliation_confirmed", { kind: "new_payable", entry_count: 1 });
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}

export async function createAndSettleReceivableAction(input: unknown): Promise<Result> {
  try {
    const session = await requireSession("write");
    const parsed = createAndSettlePayableInputSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, error: issue.message, field: String(issue.path[0]) };
    }
    await createAndSettleReceivable(session.organizationId, parsed.data);
    track(session, "reconciliation_confirmed", { kind: "new_receivable", entry_count: 1 });
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}

export async function createAndSettleTransferAction(input: unknown): Promise<Result> {
  try {
    const session = await requireSession("write");
    const parsed = createAndSettleTransferInputSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, error: issue.message, field: String(issue.path[0]) };
    }
    await createAndSettleTransfer(session.organizationId, parsed.data);
    track(session, "reconciliation_confirmed", { kind: "transfer", entry_count: 1 });
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}

export async function getTransferAction(entryId: string): Promise<Result<TransferDetail>> {
  try {
    const session = await requireSession();
    const transfer = await getTransfer(session.organizationId, entryId);
    return { ok: true, data: transfer };
  } catch (error) {
    return failure(error);
  }
}

/** Exclui as duas pernas da transferência; a transação conciliada volta para a tela de conciliação. */
export async function deleteTransferAction(entryId: string): Promise<Result> {
  try {
    const session = await requireSession("write");
    await deleteTransfer(session.organizationId, entryId);
    revalidatePath(orgPath(session.organizationId, "/accounts"));
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}
