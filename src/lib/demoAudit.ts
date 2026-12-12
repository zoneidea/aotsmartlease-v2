import { z } from "zod";

export const auditStorageKey = "dmk-audit-v1";
const entrySchema = z.object({
  id: z.string(), at: z.iso.datetime(), actor: z.string(), area: z.enum(["Admin", "Editor", "Tenants"]),
  action: z.string(), target: z.string(), detail: z.string().optional(),
});
const entries = z.array(entrySchema);
export type AuditEntry = z.infer<typeof entrySchema>;
export type AuditChange = Pick<AuditEntry, "area" | "action" | "target" | "detail">;

export function loadAudit(): AuditEntry[] {
  try { return entries.parse(JSON.parse(localStorage.getItem(auditStorageKey) ?? "[]")); }
  catch { return []; }
}

export function prepareAudit(changes: AuditChange[]) {
  const at = new Date().toISOString();
  return JSON.stringify([...changes.map(change => ({ ...change, id: crypto.randomUUID(), at, actor: "Demo Admin" })), ...loadAudit()]);
}

export function recordAudit(...changes: AuditChange[]) {
  if (changes.length) localStorage.setItem(auditStorageKey, prepareAudit(changes));
}
