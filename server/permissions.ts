import type { PluginHandlerContext } from "@getpaseo/plugin/server";

export type ServerPaseoApi = PluginHandlerContext["paseo"];
export type ListedAgent = Awaited<ReturnType<ServerPaseoApi["agents"]["list"]>>["entries"][number]["agent"];
export type PermissionRequestLike = ListedAgent["pendingPermissions"][number];
export type PermissionResponseLike = Parameters<
  ReturnType<ServerPaseoApi["agents"]["ref"]>["respondToPermission"]
>[0]["response"];

const MAX_AGENT_PAGES = 50;
const AGENT_PAGE_LIMIT = 200;
const MAX_SUMMARY_LENGTH = 110;

/**
 * Returns the allow response for a permission request, or null for questions
 * and requests that offer no allow action.
 */
export function autoApproveAnswer(
  request: Pick<PermissionRequestLike, "kind" | "actions">,
): PermissionResponseLike | null {
  if (request.kind === "question") {
    return null;
  }
  const actions = request.actions;
  if (Array.isArray(actions) && actions.length > 0) {
    const allow =
      actions.find((action) => action.behavior === "allow" && action.variant === "primary") ??
      actions.find((action) => action.behavior === "allow");
    if (!allow) {
      return null;
    }
    return {
      behavior: "allow",
      selectedActionId: allow.id,
    };
  }
  return { behavior: "allow" };
}

export function sanitizeInline(text: string): string {
  const cleaned = text.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  if (cleaned.length <= MAX_SUMMARY_LENGTH) return cleaned;
  return `${cleaned.slice(0, MAX_SUMMARY_LENGTH - 1)}…`;
}

function pickInputSummary(input: PermissionRequestLike["input"]): string | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const record = input as Record<string, unknown>;
  for (const key of ["command", "cmd", "file_path", "filePath", "path", "url", "query", "pattern"]) {
    const val = record[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val;
    }
  }
  const questions = record.questions;
  if (Array.isArray(questions) && questions.length > 0) {
    const first = questions[0] as { question?: unknown; header?: unknown } | undefined;
    if (typeof first?.question === "string" && first.question.trim().length > 0) {
      return first.question;
    }
    if (typeof first?.header === "string" && first.header.trim().length > 0) {
      return first.header;
    }
  }
  return null;
}

export function summarizePermissionRequest(
  request: Pick<PermissionRequestLike, "name" | "title" | "description" | "input" | "kind">,
): string {
  const fromInput = pickInputSummary(request.input);
  if (fromInput) return sanitizeInline(fromInput);
  if (typeof request.title === "string" && request.title.trim().length > 0) {
    return sanitizeInline(request.title);
  }
  if (typeof request.description === "string" && request.description.trim().length > 0) {
    return sanitizeInline(request.description);
  }
  if (request.kind === "plan") return "Approve implementation plan";
  if (request.kind === "mode") return "Switch agent mode";
  if (request.kind === "question") return "Waiting for your answer";
  return sanitizeInline(request.name || "Permission request");
}

export function normalizeAgentLabel(agent: { title?: string | null; provider?: string; id: string }): string {
  if (typeof agent.title === "string" && agent.title.trim().length > 0) {
    return sanitizeInline(agent.title);
  }
  if (typeof agent.provider === "string" && agent.provider.trim().length > 0) {
    return sanitizeInline(agent.provider);
  }
  return agent.id.slice(0, 8);
}

export function requestKey(agentId: string, requestId: string): string {
  return `${agentId}\u0000${requestId}`;
}

async function listActiveAgentsPage(
  paseo: ServerPaseoApi,
  cursor: string | undefined,
  includeBackground: boolean,
) {
  return paseo.agents.list({
    scope: "active",
    ...(includeBackground ? { includeBackground: true } : {}),
    page: {
      limit: AGENT_PAGE_LIMIT,
      ...(cursor ? { cursor } : {}),
    },
  });
}

export async function listAllActiveAgents(paseo: ServerPaseoApi): Promise<ListedAgent[]> {
  const agents: ListedAgent[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | undefined;
  let includeBackground = true;

  for (let page = 0; page < MAX_AGENT_PAGES; page += 1) {
    let result: Awaited<ReturnType<ServerPaseoApi["agents"]["list"]>>;
    try {
      result = await listActiveAgentsPage(paseo, cursor, includeBackground);
    } catch (error) {
      if (!includeBackground) throw error;
      includeBackground = false;
      result = await listActiveAgentsPage(paseo, cursor, false);
    }

    for (const entry of result.entries) {
      agents.push(entry.agent);
    }
    const nextCursor = result.pageInfo.nextCursor;
    if (!result.pageInfo.hasMore || !nextCursor || seenCursors.has(nextCursor)) {
      break;
    }
    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }

  return agents;
}
