import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import type { YoloState } from "../shared/yolo";

type ServerPaseoApi = PluginHandlerContext["paseo"];
type ListedAgent = Awaited<ReturnType<ServerPaseoApi["agents"]["list"]>>["entries"][number]["agent"];
export type PermissionRequestLike = ListedAgent["pendingPermissions"][number];
export type PermissionResponseLike = Parameters<
  ReturnType<ServerPaseoApi["agents"]["ref"]>["respondToPermission"]
>[0]["response"];

export interface YoloStore {
  read(): boolean;
  write(enabled: boolean): void;
}

const MAX_AGENT_PAGES = 50;
const AGENT_PAGE_LIMIT = 200;

export function defaultStatePath(): string {
  const home = process.env.PASEO_HOME?.trim() || join(homedir(), ".paseo");
  return join(home, "plugin-data", "paseo-yolo", "state.json");
}

export function createFileYoloStore(filePath = defaultStatePath()): YoloStore {
  return {
    read() {
      try {
        const raw = readFileSync(filePath, "utf8");
        const parsed = JSON.parse(raw) as { enabled?: unknown };
        return parsed.enabled === true;
      } catch {
        return false;
      }
    },
    write(enabled) {
      const dir = dirname(filePath);
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
      writeFileSync(tmp, JSON.stringify({ enabled }, null, 2) + "\n", { mode: 0o600 });
      renameSync(tmp, filePath);
    },
  };
}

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

function requestKey(agentId: string, requestId: string): string {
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

async function listAllActiveAgents(paseo: ServerPaseoApi): Promise<ListedAgent[]> {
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

export interface YoloController {
  getState(): YoloState;
  subscribe(listener: (state: YoloState) => void): () => void;
  refresh(paseo: ServerPaseoApi): Promise<YoloState>;
  enable(paseo: ServerPaseoApi): Promise<YoloState & { enabled: true; approvedNow: number }>;
  disable(paseo: ServerPaseoApi): Promise<YoloState & { enabled: false }>;
  handlePermissionBefore(
    agentId: string,
    request: PermissionRequestLike,
    paseo: ServerPaseoApi,
  ): Promise<boolean>;
  handlePermissionAfter(
    agentId: string,
    requestId: string,
    paseo: ServerPaseoApi,
  ): Promise<void>;
}

export function createYoloController(options: { store?: YoloStore } = {}): YoloController {
  const store = options.store ?? createFileYoloStore();
  let enabled = store.read();
  let pendingCount = 0;
  let approvedCount = 0;
  let sweptOnStartup = !enabled;
  const inFlight = new Set<string>();
  const subscribers = new Set<(state: YoloState) => void>();

  function getState(): YoloState {
    return { enabled, pendingCount, approvedCount };
  }

  function broadcast() {
    const snapshot = getState();
    for (const listener of subscribers) {
      listener(snapshot);
    }
  }

  function countApprovable(agents: readonly ListedAgent[]): number {
    let count = 0;
    for (const agent of agents) {
      for (const req of agent.pendingPermissions ?? []) {
        if (inFlight.has(requestKey(agent.id, req.id))) continue;
        if (autoApproveAnswer(req) !== null) {
          count += 1;
        }
      }
    }
    return count;
  }

  async function tryApproveOne(
    paseo: ServerPaseoApi,
    agentId: string,
    request: PermissionRequestLike,
  ): Promise<boolean> {
    const response = autoApproveAnswer(request);
    if (response === null) {
      return false;
    }
    const key = requestKey(agentId, request.id);
    if (inFlight.has(key)) {
      return false;
    }
    inFlight.add(key);
    try {
      await paseo.agents.ref(agentId).respondToPermission({
        requestId: request.id,
        response,
      });
      approvedCount += 1;
      return true;
    } catch (error) {
      inFlight.delete(key);
      console.error("[paseo-yolo] Failed to approve permission", agentId, request.id, error);
      return false;
    }
  }

  async function approvePendingFromAgents(
    paseo: ServerPaseoApi,
    agents: readonly ListedAgent[],
  ): Promise<number> {
    const tasks: Array<Promise<boolean>> = [];
    for (const agent of agents) {
      for (const req of agent.pendingPermissions ?? []) {
        if (autoApproveAnswer(req) === null) continue;
        tasks.push(tryApproveOne(paseo, agent.id, req));
      }
    }
    const results = await Promise.all(tasks);
    return results.filter(Boolean).length;
  }

  function persistEnabled(next: boolean) {
    try {
      store.write(next);
    } catch (error) {
      console.error("[paseo-yolo] Failed to persist state", error);
    }
  }

  async function refresh(paseo: ServerPaseoApi): Promise<YoloState> {
    try {
      const agents = await listAllActiveAgents(paseo);
      let changed = false;
      if (enabled && !sweptOnStartup) {
        sweptOnStartup = true;
        const approvedNow = await approvePendingFromAgents(paseo, agents);
        if (approvedNow > 0) changed = true;
      }
      const nextPending = countApprovable(agents);
      if (nextPending !== pendingCount) {
        pendingCount = nextPending;
        changed = true;
      }
      if (changed) broadcast();
    } catch (error) {
      console.error("[paseo-yolo] Failed to refresh pending permissions", error);
    }
    return getState();
  }

  async function enable(
    paseo: ServerPaseoApi,
  ): Promise<YoloState & { enabled: true; approvedNow: number }> {
    enabled = true;
    sweptOnStartup = true;
    persistEnabled(true);

    let approvedNow = 0;
    try {
      const agents = await listAllActiveAgents(paseo);
      approvedNow = await approvePendingFromAgents(paseo, agents);
      pendingCount = countApprovable(agents);
    } catch (error) {
      console.error("[paseo-yolo] Failed to sweep pending permissions on enable", error);
    }

    broadcast();
    return { ...getState(), enabled: true, approvedNow };
  }

  async function disable(paseo: ServerPaseoApi): Promise<YoloState & { enabled: false }> {
    enabled = false;
    sweptOnStartup = true;
    inFlight.clear();
    persistEnabled(false);

    try {
      const agents = await listAllActiveAgents(paseo);
      pendingCount = countApprovable(agents);
    } catch (error) {
      console.error("[paseo-yolo] Failed to refresh pending permissions on disable", error);
    }

    broadcast();
    return { ...getState(), enabled: false };
  }

  async function handlePermissionBefore(
    agentId: string,
    request: PermissionRequestLike,
    paseo: ServerPaseoApi,
  ): Promise<boolean> {
    if (autoApproveAnswer(request) === null) {
      return false;
    }
    if (enabled) {
      const approved = await tryApproveOne(paseo, agentId, request);
      if (approved) {
        if (pendingCount > 0) pendingCount -= 1;
        broadcast();
      }
      return approved;
    }
    if (subscribers.size > 0) {
      await refresh(paseo);
    }
    return false;
  }

  async function handlePermissionAfter(
    agentId: string,
    requestId: string,
    paseo: ServerPaseoApi,
  ): Promise<void> {
    inFlight.delete(requestKey(agentId, requestId));
    if (!enabled && subscribers.size > 0) {
      await refresh(paseo);
    }
  }

  function subscribe(listener: (state: YoloState) => void): () => void {
    subscribers.add(listener);
    return () => {
      subscribers.delete(listener);
    };
  }

  return {
    getState,
    subscribe,
    refresh,
    enable,
    disable,
    handlePermissionBefore,
    handlePermissionAfter,
  };
}
