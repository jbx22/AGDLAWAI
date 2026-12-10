import { BUILT_IN_WORKFLOWS } from "@/lib/builtinWorkflows";
import { accessibleWorkflows } from "@/lib/workflowAccess";
import { jsonHttpError } from "@/lib/http-error";
import { checkProjectAccess, filterAccessibleDocumentIds } from "@/app/api/access";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function tabularWorkflowSource(id: unknown, userId: string) {
  if (id == null || id === "") return {};
  const builtin = BUILT_IN_WORKFLOWS.find(workflow => workflow.id === id && workflow.type === "tabular");
  if (builtin) return { builtin_workflow_id: builtin.id, columns_config: builtin.columns_config };
  if (typeof id === "string" && uuid.test(id)) {
    const [workflow] = await accessibleWorkflows(userId, { id, type: "tabular" });
    if (workflow) return { workflow_id: workflow.id, columns_config: workflow.columns_config };
  }
  throw jsonHttpError("Tabular workflow unavailable", 404);
}

export async function validateReviewInputs(userId: string, email: string, project: unknown, documents: unknown) {
  if (project != null && project !== "") {
    if (typeof project !== "string" || !uuid.test(project)) throw jsonHttpError("Invalid project", 400);
    if (!(await checkProjectAccess(project, userId, email)).ok) throw jsonHttpError("Project unavailable", 404);
  }
  if (documents == null) return;
  if (!Array.isArray(documents) || !documents.every(id => typeof id === "string" && uuid.test(id))) {
    throw jsonHttpError("Invalid document selection", 400);
  }
  const ids = [...new Set<string>(documents)];
  const accessible = await filterAccessibleDocumentIds(ids, userId, email);
  if (accessible.length !== ids.length) throw jsonHttpError("One or more documents are unavailable", 404);
}

export function presentReview<T extends { builtin_workflow_id: string | null; workflow_id: string | null }>(review: T) {
  const { builtin_workflow_id, ...fields } = review;
  return { ...fields, workflow_id: builtin_workflow_id ?? fields.workflow_id };
}
