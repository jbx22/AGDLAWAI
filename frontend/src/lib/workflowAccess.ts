import { and, desc, eq, getTableColumns, isNotNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, workflows, workflowShares } from "@/db/schema";

function hasShare(userId: string, editing = false) {
  return sql<boolean>`exists (
    select 1 from ${workflowShares}
    join ${users} on lower(${users.email}) = ${workflowShares.shared_with_email}
    where ${workflowShares.workflow_id} = ${workflows.id}
      and ${users.id} = ${userId} and ${isNotNull(users.email_verified_at)}
      ${editing ? sql`and ${workflowShares.allow_edit}` : sql``}
  )`;
}

export function canEditWorkflow(userId: string) {
  return and(eq(workflows.is_system, false), or(eq(workflows.user_id, userId), hasShare(userId, true)));
}

export function accessibleWorkflows(userId: string, options: { id?: string; type?: string | null } = {}) {
  return db.select({
    ...getTableColumns(workflows),
    is_owner: sql<boolean>`coalesce(${workflows.user_id} = ${userId}, false) and not ${workflows.is_system}`,
    allow_edit: sql<boolean>`coalesce(${canEditWorkflow(userId)}, false)`,
  }).from(workflows).where(and(
    or(eq(workflows.user_id, userId), eq(workflows.is_system, true), hasShare(userId)),
    options.id ? eq(workflows.id, options.id) : undefined,
    options.type ? eq(workflows.type, options.type) : undefined,
  )).orderBy(desc(workflows.is_system), desc(workflows.created_at));
}
