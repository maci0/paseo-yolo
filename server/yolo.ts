import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import type { YoloActivityItem, YoloPendingItem, YoloState } from "../shared/yolo";

type ServerPaseoApi = PluginHandlerContext["paseo"];
type ListedAgent = Awaited<ReturnType<ServerPaseoApi["agents"]["list"]>>["entries"][number]["agent"];
export type PermissionRequestLike = ListedAgent["pendingPermissions"][number];
export type PermissionResponseLike = Parameters<
  ReturnType<ServerPaseoApi["agents"]["ref"]>["respondToPermission"]
>[0]["response"];

export interface PersistedYoloState {
  enabled: boolean;
  armedAt: number | null;
  expiresAt: number | null;
}

export interface YoloStore {
  read(): PersistedYoloState;
  write(state: PersistedYoloState): void;
}

const MAX_AGENT_PAGES = 50;
const AGENT_PAGE_LIMIT = 200;
const MAX_RECENT_ITEMS = 20;
const MAX_PENDING_PREVIEW = 12;
const MAX_SUMMARY_LENGTH = 110;
const PENDING_REFRESH_DELAY_MS = 500;

export function defaultStatePath(): string {
  const home = process.env.PASEO_HOME?.trim() || join(homedir(), ".paseo");
  return join(home, "plugin-data", "paseo-yolo", "state.json");
}

function parseOptionalTimestamp(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : null;
}

export function createFileYoloStore(filePath = defaultStatePath()): YoloStore {
  return {
    read() {
      try {
        const raw = readFileSync(filePath, "utf8");
        const parsed = JSON.parse(raw) as {
          enabled?: unknown;
          armedAt?: unknown;
          expiresAt?: unknown;
        };
        const enabled = parsed.enabled === true;
        return {
          enabled,
          armedAt: enabled ? parseOptionalTimestamp(parsed.armedAt) : null,
          expiresAt: enabled ? parseOptionalTimestamp(parsed.expiresAt) : null,
        };
      } catch {
        return { enabled: false, armedAt: null, expiresAt: null };
      }
    },
    write(state) {
      const dir = dirname(filePath);
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
      writeFileSync(tmp, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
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

function sanitizeInline(text: string): string {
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

function normalizeAgentLabel(agent: { title?: string | null; provider?: string; id: string }): string {
  if (typeof agent.title === "string" && agent.title.trim().length > 0) {
    return sanitizeInline(agent.title);
  }
  if (typeof agent.provider === "string" && agent.provider.trim().length > 0) {
    return sanitizeInline(agent.provider);
  }
  return agent.id.slice(0, 8);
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
  enable(
    paseo: ServerPaseoApi,
    options?: { durationMinutes?: number | null },
  ): Promise<YoloState & { approvedNow: number }>;
  extend(addMinutes: number): YoloState;
  disable(paseo?: ServerPaseoApi): Promise<YoloState>;
  clearHistory(): YoloState;
  /**
   * Returns whether the request is approved. With `byDecision` the caller passes that on to the
   * daemon; without it the request is already pending and is answered here.
   */
  handlePermissionBefore(
    agent: { id: string; title?: string | null; provider?: string },
    request: PermissionRequestLike,
    paseo: ServerPaseoApi,
    options?: { byDecision?: boolean },
  ): Promise<boolean>;
  handlePermissionAfter(
    agentId: string,
    requestId: string,
    paseo: ServerPaseoApi,
  ): Promise<void>;
  dispose(): void;
}

export function createYoloController(
  options: { store?: YoloStore; now?: () => number } = {},
): YoloController {
  const store = options.store ?? createFileYoloStore();
  const now = options.now ?? (() => Date.now());

  const persisted = store.read();
  let enabled = persisted.enabled;
  let armedAt = persisted.armedAt;
  let expiresAt = persisted.expiresAt;
  let pendingCount = 0;
  let questionCount = 0;
  let approvedCount = 0;
  let pendingPreview: YoloPendingItem[] = [];
  let recent: YoloActivityItem[] = [];
  let expiryTimer: ReturnType<typeof setTimeout> | null = null;
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  let lastPaseo: ServerPaseoApi | null = null;

  if (enabled && expiresAt !== null && expiresAt <= now()) {
    enabled = false;
    armedAt = null;
    expiresAt = null;
    try {
      store.write({ enabled: false, armedAt: null, expiresAt: null });
    } catch {
      // Ignore write errors during startup reconciliation.
    }
  }

  let sweptOnStartup = !enabled;
  let generation = 0;
  const inFlight = new Set<string>();
  const subscribers = new Set<(state: YoloState) => void>();

  function isArmedFor(expectedGeneration: number): boolean {
    return (
      enabled &&
      generation === expectedGeneration &&
      (expiresAt === null || expiresAt > now())
    );
  }

  function getState(): YoloState {
    return {
      enabled,
      armedAt,
      expiresAt,
      pendingCount,
      questionCount,
      approvedCount,
      pending: pendingPreview,
      recent,
    };
  }

  function broadcast() {
    const snapshot = getState();
    for (const listener of subscribers) {
      listener(snapshot);
    }
  }

  function clearExpiryTimer() {
    if (expiryTimer !== null) {
      clearTimeout(expiryTimer);
      expiryTimer = null;
    }
  }

  function scheduleExpiryTimer() {
    clearExpiryTimer();
    if (!enabled || expiresAt === null) return;
    const delayMs = Math.max(0, expiresAt - now());
    expiryTimer = setTimeout(() => {
      expiryTimer = null;
      void disable(lastPaseo ?? undefined).catch((error) => {
        console.error("[paseo-yolo] Failed to persist expired state", error);
      });
    }, delayMs);
    if (typeof expiryTimer === "object" && "unref" in expiryTimer && typeof expiryTimer.unref === "function") {
      expiryTimer.unref();
    }
  }

  scheduleExpiryTimer();

  function persistState(next: PersistedYoloState) {
    try {
      store.write(next);
    } catch (error) {
      console.error("[paseo-yolo] Failed to persist state", error);
      throw error;
    }
  }

  function inspectPending(agents: readonly ListedAgent[]): {
    approvableCount: number;
    questionCount: number;
    preview: YoloPendingItem[];
  } {
    let approvableCount = 0;
    let questions = 0;
    const preview: YoloPendingItem[] = [];

    for (const agent of agents) {
      const agentLabel = normalizeAgentLabel(agent);
      for (const req of agent.pendingPermissions ?? []) {
        if (inFlight.has(requestKey(agent.id, req.id))) continue;
        const approvable = autoApproveAnswer(req) !== null;
        if (approvable) {
          approvableCount += 1;
        } else if (req.kind === "question") {
          questions += 1;
        }
        if (preview.length < MAX_PENDING_PREVIEW) {
          preview.push({
            id: req.id,
            agentId: agent.id,
            agentLabel,
            kind: req.kind,
            name: sanitizeInline(req.name || req.kind),
            summary: summarizePermissionRequest(req),
            approvable,
          });
        }
      }
    }

    return { approvableCount, questionCount: questions, preview };
  }

  function recordApproval(
    agent: { id: string; title?: string | null; provider?: string },
    request: PermissionRequestLike,
  ) {
    if (request.kind === "question") return;
    const item: YoloActivityItem = {
      id: `${request.id}:${now()}`,
      agentId: agent.id,
      agentLabel: normalizeAgentLabel(agent),
      kind: request.kind,
      name: sanitizeInline(request.name || request.kind),
      summary: summarizePermissionRequest(request),
      approvedAt: now(),
    };
    recent = [item, ...recent].slice(0, MAX_RECENT_ITEMS);
  }

  async function tryApproveOne(
    paseo: ServerPaseoApi,
    agent: { id: string; title?: string | null; provider?: string },
    request: PermissionRequestLike,
    expectedGeneration: number,
  ): Promise<boolean> {
    if (!isArmedFor(expectedGeneration)) {
      return false;
    }
    const response = autoApproveAnswer(request);
    if (response === null) {
      return false;
    }
    const key = requestKey(agent.id, request.id);
    if (inFlight.has(key)) {
      return false;
    }
    inFlight.add(key);
    try {
      await paseo.agents.ref(agent.id).respondToPermission({
        requestId: request.id,
        response,
      });
      approvedCount += 1;
      recordApproval(agent, request);
      return true;
    } catch (error) {
      inFlight.delete(key);
      console.error("[paseo-yolo] Failed to approve permission", agent.id, request.id, error);
      return false;
    }
  }

  async function approvePendingFromAgents(
    paseo: ServerPaseoApi,
    agents: readonly ListedAgent[],
    expectedGeneration: number,
  ): Promise<number> {
    let approved = 0;
    for (const agent of agents) {
      for (const req of agent.pendingPermissions ?? []) {
        if (!isArmedFor(expectedGeneration)) {
          return approved;
        }
        if (autoApproveAnswer(req) === null) continue;
        if (await tryApproveOne(paseo, agent, req, expectedGeneration)) {
          approved += 1;
        }
      }
    }
    return approved;
  }

  function applyPendingSnapshot(snapshot: {
    approvableCount: number;
    questionCount: number;
    preview: YoloPendingItem[];
  }): boolean {
    const prevSerialized = JSON.stringify({ pendingCount, questionCount, pendingPreview });
    pendingCount = snapshot.approvableCount;
    questionCount = snapshot.questionCount;
    pendingPreview = snapshot.preview;
    const nextSerialized = JSON.stringify({ pendingCount, questionCount, pendingPreview });
    return prevSerialized !== nextSerialized;
  }

  async function refresh(paseo: ServerPaseoApi): Promise<YoloState> {
    lastPaseo = paseo;
    if (enabled && expiresAt !== null && expiresAt <= now()) {
      try {
        await disable(paseo);
      } catch (error) {
        console.error("[paseo-yolo] Failed to persist expired state", error);
      }
      return getState();
    }
    const startGeneration = generation;
    const shouldSweep = enabled && !sweptOnStartup;
    if (shouldSweep) {
      sweptOnStartup = true;
    }
    try {
      const agents = await listAllActiveAgents(paseo);
      let changed = false;
      if (shouldSweep && isArmedFor(startGeneration)) {
        const approvedNow = await approvePendingFromAgents(paseo, agents, startGeneration);
        if (approvedNow > 0) changed = true;
      }
      if (generation === startGeneration && applyPendingSnapshot(inspectPending(agents))) {
        changed = true;
      }
      if (changed) broadcast();
    } catch (error) {
      if (shouldSweep && isArmedFor(startGeneration)) {
        sweptOnStartup = false;
      }
      console.error("[paseo-yolo] Failed to refresh pending permissions", error);
    }
    return getState();
  }

  async function enable(
    paseo: ServerPaseoApi,
    enableOptions: { durationMinutes?: number | null } = {},
  ): Promise<YoloState & { approvedNow: number }> {
    lastPaseo = paseo;
    const current = now();
    const durationMinutes = enableOptions.durationMinutes ?? null;
    const nextExpiresAt =
      typeof durationMinutes === "number" && durationMinutes > 0
        ? current + durationMinutes * 60_000
        : null;
    persistState({ enabled: true, armedAt: current, expiresAt: nextExpiresAt });

    enabled = true;
    armedAt = current;
    expiresAt = nextExpiresAt;
    generation += 1;
    const armGeneration = generation;
    sweptOnStartup = true;
    scheduleExpiryTimer();
    broadcast();

    let approvedNow = 0;
    try {
      const agents = await listAllActiveAgents(paseo);
      if (isArmedFor(armGeneration)) {
        approvedNow = await approvePendingFromAgents(paseo, agents, armGeneration);
      }
      if (generation === armGeneration) {
        applyPendingSnapshot(inspectPending(agents));
        broadcast();
      }
    } catch (error) {
      console.error("[paseo-yolo] Failed to sweep pending permissions on enable", error);
    }

    return { ...getState(), approvedNow };
  }

  function extend(addMinutes: number): YoloState {
    if (!enabled) return getState();
    const base = expiresAt !== null && expiresAt > now() ? expiresAt : now();
    const nextExpiresAt = base + addMinutes * 60_000;
    persistState({ enabled, armedAt, expiresAt: nextExpiresAt });
    expiresAt = nextExpiresAt;
    scheduleExpiryTimer();
    broadcast();
    return getState();
  }

  async function disable(paseo?: ServerPaseoApi): Promise<YoloState> {
    if (paseo) lastPaseo = paseo;
    enabled = false;
    armedAt = null;
    expiresAt = null;
    generation += 1;
    const disarmGeneration = generation;
    sweptOnStartup = true;
    clearExpiryTimer();
    inFlight.clear();
    broadcast();

    persistState({ enabled: false, armedAt: null, expiresAt: null });

    const api = paseo ?? lastPaseo;
    if (api) {
      try {
        const agents = await listAllActiveAgents(api);
        if (generation === disarmGeneration) {
          applyPendingSnapshot(inspectPending(agents));
          broadcast();
        }
      } catch (error) {
        console.error("[paseo-yolo] Failed to refresh pending permissions on disable", error);
      }
    }

    return getState();
  }

  function clearHistory(): YoloState {
    if (recent.length > 0) {
      recent = [];
      broadcast();
    }
    return getState();
  }

  /** The daemon lists a request only after the hook returned, so the list is read a moment later. */
  function refreshOncePending() {
    if (subscribers.size === 0 || refreshTimer !== null) return;
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      if (lastPaseo) void refresh(lastPaseo);
    }, PENDING_REFRESH_DELAY_MS);
    refreshTimer.unref?.();
  }

  async function handlePermissionBefore(
    agent: { id: string; title?: string | null; provider?: string },
    request: PermissionRequestLike,
    paseo: ServerPaseoApi,
    { byDecision = false }: { byDecision?: boolean } = {},
  ): Promise<boolean> {
    lastPaseo = paseo;
    if (enabled && expiresAt !== null && expiresAt <= now()) {
      try {
        await disable(paseo);
      } catch (error) {
        console.error("[paseo-yolo] Failed to persist expired state", error);
      }
    }
    const currentGeneration = generation;
    if (byDecision) {
      if (isArmedFor(currentGeneration) && autoApproveAnswer(request) !== null) {
        approvedCount += 1;
        recordApproval(agent, request);
        broadcast();
        return true;
      }
      refreshOncePending();
      return false;
    }
    if (autoApproveAnswer(request) === null) {
      if (subscribers.size > 0) {
        await refresh(paseo);
      }
      return false;
    }
    if (isArmedFor(currentGeneration)) {
      const approved = await tryApproveOne(paseo, agent, request, currentGeneration);
      if (approved) {
        if (pendingCount > 0) pendingCount -= 1;
        pendingPreview = pendingPreview.filter(
          (item) => !(item.agentId === agent.id && item.id === request.id),
        );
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
    lastPaseo = paseo;
    inFlight.delete(requestKey(agentId, requestId));
    if (subscribers.size > 0) {
      await refresh(paseo);
    }
  }

  function subscribe(listener: (state: YoloState) => void): () => void {
    subscribers.add(listener);
    return () => {
      subscribers.delete(listener);
    };
  }

  function dispose() {
    clearExpiryTimer();
    if (refreshTimer !== null) clearTimeout(refreshTimer);
    subscribers.clear();
  }

  return {
    getState,
    subscribe,
    refresh,
    enable,
    extend,
    disable,
    clearHistory,
    handlePermissionBefore,
    handlePermissionAfter,
    dispose,
  };
}
