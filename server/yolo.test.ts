import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import {
  formatBadgeRemaining,
  formatClock,
  formatEnableToast,
  formatPendingDetail,
  formatRelativeAge,
  formatShortMinutes,
  type YoloState,
} from "../shared/yolo";
import {
  autoApproveAnswer,
  createFileYoloStore,
  createYoloController,
  summarizePermissionRequest,
  type PermissionRequestLike,
  type PermissionResponseLike,
  type PersistedYoloState,
  type YoloStore,
} from "./yolo";

type ServerPaseoApi = PluginHandlerContext["paseo"];

function makeRequest(
  overrides: Partial<PermissionRequestLike> & { id: string; kind: PermissionRequestLike["kind"] },
): PermissionRequestLike {
  return {
    provider: "claude",
    name: overrides.kind === "question" ? "AskUserQuestion" : "Bash",
    ...overrides,
  };
}

function createMemoryStore(
  initial: PersistedYoloState = { enabled: false, armedAt: null, expiresAt: null },
): YoloStore & { state: PersistedYoloState } {
  const holder = {
    state: { ...initial },
    read() {
      return { ...holder.state };
    },
    write(next: PersistedYoloState) {
      holder.state = { ...next };
    },
  };
  return holder;
}

interface FakeAgentRecord {
  id: string;
  title?: string | null;
  provider?: string;
  pendingPermissions: PermissionRequestLike[];
}

function createFakePaseo(options: {
  pages: FakeAgentRecord[][];
  rejectIncludeBackground?: boolean;
  listImpl?: (opts?: { includeBackground?: boolean; page?: { cursor?: string } }) => Promise<void>;
  respondImpl?: (agentId: string, requestId: string, response: PermissionResponseLike) => Promise<void>;
}) {
  const responses: Array<{ agentId: string; requestId: string; response: PermissionResponseLike }> = [];

  const paseo = {
    agents: {
      async list(opts?: { includeBackground?: boolean; page?: { cursor?: string } }) {
        if (options.listImpl) {
          await options.listImpl(opts);
        }
        if (options.rejectIncludeBackground && opts?.includeBackground) {
          throw new Error("Update the host to use includeBackground");
        }
        const pageIndex = opts?.page?.cursor ? Number(opts.page.cursor) : 0;
        const page = options.pages[pageIndex] ?? [];
        const hasMore = pageIndex + 1 < options.pages.length;
        return {
          requestId: `req-${pageIndex}`,
          entries: page.map((agent) => ({ agent, project: null })),
          pageInfo: {
            nextCursor: hasMore ? String(pageIndex + 1) : null,
            prevCursor: null,
            hasMore,
          },
        };
      },
      ref(agentId: string) {
        return {
          async respondToPermission({
            requestId,
            response,
          }: {
            requestId: string;
            response: PermissionResponseLike;
          }) {
            if (options.respondImpl) {
              await options.respondImpl(agentId, requestId, response);
            }
            responses.push({ agentId, requestId, response });
            for (const page of options.pages) {
              const agent = page.find((item) => item.id === agentId);
              if (agent) {
                agent.pendingPermissions = agent.pendingPermissions.filter((req) => req.id !== requestId);
              }
            }
          },
        };
      },
    },
  } as unknown as ServerPaseoApi;

  return { paseo, responses };
}

describe("autoApproveAnswer", () => {
  it("approves permissions and skips questions and deny-only requests", () => {
    assert.deepEqual(
      autoApproveAnswer(makeRequest({ id: "p1", kind: "tool" })),
      { behavior: "allow" },
    );

    assert.deepEqual(
      autoApproveAnswer(
        makeRequest({
          id: "p2",
          kind: "tool",
          actions: [
            { id: "deny", label: "Deny", behavior: "deny", variant: "danger" },
            { id: "allow_always", label: "Allow always", behavior: "allow", variant: "secondary" },
            { id: "allow_once", label: "Allow once", behavior: "allow", variant: "primary" },
          ],
        }),
      ),
      { behavior: "allow", selectedActionId: "allow_once" },
    );

    assert.deepEqual(
      autoApproveAnswer(
        makeRequest({
          id: "p3",
          kind: "plan",
          actions: [
            { id: "dismiss", label: "Dismiss", behavior: "deny", variant: "danger" },
            { id: "implement", label: "Implement", behavior: "allow", variant: "primary" },
          ],
        }),
      ),
      { behavior: "allow", selectedActionId: "implement" },
    );

    assert.deepEqual(
      autoApproveAnswer(
        makeRequest({
          id: "p4",
          kind: "other",
          actions: [
            { id: "deny", label: "Deny", behavior: "deny" },
            { id: "ok", label: "Allow", behavior: "allow" },
          ],
        }),
      ),
      { behavior: "allow", selectedActionId: "ok" },
    );

    assert.equal(
      autoApproveAnswer(
        makeRequest({
          id: "p5",
          kind: "other",
          actions: [{ id: "reject", label: "Reject", behavior: "deny" }],
        }),
      ),
      null,
    );

    assert.equal(
      autoApproveAnswer(
        makeRequest({
          id: "q1",
          kind: "question",
          actions: [{ id: "allow", label: "Allow", behavior: "allow", variant: "primary" }],
        }),
      ),
      null,
    );
  });
});

describe("summarizePermissionRequest", () => {
  it("extracts and sanitizes command, path, and question summaries", () => {
    assert.equal(
      summarizePermissionRequest(
        makeRequest({ id: "1", kind: "tool", input: { command: "bun test\n&&\techo ok" } }),
      ),
      "bun test && echo ok",
    );
    assert.equal(
      summarizePermissionRequest(
        makeRequest({ id: "2", kind: "tool", name: "Edit", input: { file_path: "client/yolo-ui.tsx" } }),
      ),
      "client/yolo-ui.tsx",
    );
    assert.equal(
      summarizePermissionRequest(
        makeRequest({
          id: "3",
          kind: "question",
          input: { questions: [{ question: "Deploy to staging?" }] },
        }),
      ),
      "Deploy to staging?",
    );
    assert.equal(
      summarizePermissionRequest(makeRequest({ id: "4", kind: "plan", name: "ExitPlanMode" })),
      "Approve implementation plan",
    );
  });
});

describe("createYoloController", () => {
  it("tracks pending queue, records live approvals, deduplicates, and supports timer + extend + clear", async () => {
    let clock = 1_700_000_000_000;
    const store = createMemoryStore();
    const pages: FakeAgentRecord[][] = [
      [
        {
          id: "a1",
          title: "Fix build",
          provider: "claude",
          pendingPermissions: [
            makeRequest({ id: "pending-tool", kind: "tool", input: { command: "bun test" } }),
            makeRequest({
              id: "pending-q",
              kind: "question",
              input: { questions: [{ question: "Target env?" }] },
            }),
          ],
        },
      ],
      [
        {
          id: "a2",
          title: "Refactor UI",
          provider: "codex",
          pendingPermissions: [
            makeRequest({
              id: "pending-plan",
              kind: "plan",
              name: "ExitPlanMode",
              actions: [{ id: "implement", label: "Implement", behavior: "allow", variant: "primary" }],
            }),
          ],
        },
      ],
    ];
    const { paseo, responses } = createFakePaseo({ pages, rejectIncludeBackground: true });
    const controller = createYoloController({ store, now: () => clock });
    const seen: YoloState[] = [];
    const unsubscribe = controller.subscribe((state) => seen.push(state));

    try {
      const initial = await controller.refresh(paseo);
      assert.equal(initial.enabled, false);
      assert.equal(initial.pendingCount, 2);
      assert.equal(initial.questionCount, 1);
      assert.equal(initial.pending.length, 3);
      assert.equal(responses.length, 0);

      const enabledResult = await controller.enable(paseo, { durationMinutes: 30 });
      assert.equal(store.state.enabled, true);
      assert.equal(store.state.armedAt, clock);
      assert.equal(store.state.expiresAt, clock + 30 * 60_000);
      assert.equal(enabledResult.enabled, true);
      assert.equal(enabledResult.approvedNow, 2);
      assert.equal(enabledResult.approvedCount, 2);
      assert.equal(enabledResult.pendingCount, 0);
      assert.equal(enabledResult.questionCount, 1);
      assert.equal(enabledResult.recent.length, 2);
      assert.deepEqual(responses, [
        { agentId: "a1", requestId: "pending-tool", response: { behavior: "allow" } },
        {
          agentId: "a2",
          requestId: "pending-plan",
          response: { behavior: "allow", selectedActionId: "implement" },
        },
      ]);

      // Extend timer by 15 minutes
      const extended = controller.extend(15);
      assert.equal(extended.expiresAt, clock + 45 * 60_000);

      // Live requests while enabled: tool approved once, duplicate ignored, question skipped.
      clock += 5_000;
      const liveTool = makeRequest({ id: "live-tool", kind: "tool", input: { command: "git status" } });
      const agentInfo = { id: "a1", title: "Fix build", provider: "claude" };
      const [first, second] = await Promise.all([
        controller.handlePermissionBefore(agentInfo, liveTool, paseo),
        controller.handlePermissionBefore(agentInfo, liveTool, paseo),
      ]);
      assert.equal(first, true);
      assert.equal(second, false);
      assert.equal(
        await controller.handlePermissionBefore(
          agentInfo,
          makeRequest({ id: "live-q", kind: "question" }),
          paseo,
        ),
        false,
      );
      assert.equal(responses.length, 3);
      assert.equal(controller.getState().approvedCount, 3);
      assert.equal(controller.getState().recent[0]?.summary, "git status");
      assert.equal(controller.getState().recent[0]?.agentLabel, "Fix build");

      // Clear session history keeps approvedCount but empties feed
      const cleared = controller.clearHistory();
      assert.equal(cleared.recent.length, 0);
      assert.equal(cleared.approvedCount, 3);

      await controller.handlePermissionAfter("a1", "live-tool", paseo);

      // Disabling persists false and stops auto-approval.
      const disabledResult = await controller.disable(paseo);
      assert.equal(store.state.enabled, false);
      assert.equal(store.state.expiresAt, null);
      assert.equal(disabledResult.enabled, false);

      const afterOff = makeRequest({ id: "after-off", kind: "tool" });
      pages[0]?.[0]?.pendingPermissions.push(afterOff);
      assert.equal(await controller.handlePermissionBefore(agentInfo, afterOff, paseo), false);
      assert.equal(responses.length, 3);
      assert.equal(controller.getState().pendingCount, 1);
      assert.ok(seen.length >= 4);
    } finally {
      unsubscribe();
      controller.dispose();
    }
  });

  it("auto-disarms on startup when a persisted timer has already expired", async () => {
    const nowMs = 1_700_000_060_000;
    const store = createMemoryStore({
      enabled: true,
      armedAt: nowMs - 120_000,
      expiresAt: nowMs - 1_000,
    });
    const controller = createYoloController({ store, now: () => nowMs });
    try {
      assert.equal(controller.getState().enabled, false);
      assert.equal(store.state.enabled, false);
      assert.equal(store.state.expiresAt, null);
    } finally {
      controller.dispose();
    }
  });

  it("sweeps pending permissions on startup when persisted enabled is true", async () => {
    const nowMs = 1_700_000_000_000;
    const store = createMemoryStore({ enabled: true, armedAt: nowMs - 5_000, expiresAt: null });
    const pages: FakeAgentRecord[][] = [
      [{ id: "a1", title: "Runner", pendingPermissions: [makeRequest({ id: "boot-tool", kind: "tool" })] }],
    ];
    const { paseo, responses } = createFakePaseo({ pages });
    const controller = createYoloController({ store, now: () => nowMs });

    try {
      const state = await controller.refresh(paseo);
      assert.equal(state.enabled, true);
      assert.equal(state.approvedCount, 1);
      assert.equal(state.pendingCount, 0);
      assert.equal(responses.length, 1);
    } finally {
      controller.dispose();
    }
  });

  it("only decides, without answering itself, when the daemon waits for the decision", async () => {
    const store = createMemoryStore({ enabled: true, armedAt: 1000, expiresAt: null });
    const { paseo, responses } = createFakePaseo({ pages: [] });
    const controller = createYoloController({ store });
    const decide = (request: PermissionRequestLike) =>
      controller.handlePermissionBefore({ id: "a1" }, request, paseo, { byDecision: true });
    try {
      assert.equal(await decide(makeRequest({ id: "tool", kind: "tool" })), true);
      assert.equal(await decide(makeRequest({ id: "question", kind: "question" })), false);
      assert.equal(controller.getState().approvedCount, 1);
      assert.equal(controller.getState().recent.length, 1);

      await controller.disable(paseo);
      assert.equal(await decide(makeRequest({ id: "after-off", kind: "tool" })), false);
      assert.deepEqual(responses, []);
    } finally {
      controller.dispose();
    }
  });

  it("handles respondToPermission rejection without inflating approvedCount", async () => {
    const store = createMemoryStore({ enabled: true, armedAt: 1000, expiresAt: null });
    const { paseo } = createFakePaseo({
      pages: [],
      async respondImpl() {
        throw new Error("Already resolved");
      },
    });
    const controller = createYoloController({ store });
    try {
      const req = makeRequest({ id: "r1", kind: "tool" });
      const approved = await controller.handlePermissionBefore({ id: "a1" }, req, paseo);
      assert.equal(approved, false);
      assert.equal(controller.getState().approvedCount, 0);
      assert.equal(controller.getState().recent.length, 0);
    } finally {
      controller.dispose();
    }
  });

  it("propagates write errors on disable while keeping YOLO off in memory", async () => {
    const backed = createMemoryStore({ enabled: true, armedAt: 1000, expiresAt: null });
    let failWrites = true;
    const flakyStore: YoloStore = {
      read: () => backed.read(),
      write(next) {
        if (failWrites) {
          throw new Error("ENOSPC: no space left on device");
        }
        backed.write(next);
      },
    };
    const { paseo, responses } = createFakePaseo({ pages: [] });
    const controller = createYoloController({ store: flakyStore });
    try {
      await assert.rejects(() => controller.disable(paseo), /ENOSPC/);
      assert.equal(controller.getState().enabled, false);
      assert.equal(
        await controller.handlePermissionBefore(
          { id: "a1" },
          makeRequest({ id: "after-failed-write", kind: "tool" }),
          paseo,
        ),
        false,
      );
      assert.deepEqual(responses, []);

      // A new controller on the same store reads the un-updated disk state.
      const restarted = createYoloController({ store: flakyStore });
      try {
        assert.equal(restarted.getState().enabled, true);
      } finally {
        restarted.dispose();
      }

      // enable and extend also surface write errors without mutating in-memory state.
      await assert.rejects(() => controller.enable(paseo, { durationMinutes: 30 }), /ENOSPC/);
      assert.equal(controller.getState().enabled, false);

      failWrites = false;
      await controller.enable(paseo, { durationMinutes: 30 });
      const beforeExtend = controller.getState().expiresAt;
      failWrites = true;
      assert.throws(() => controller.extend(15), /ENOSPC/);
      assert.equal(controller.getState().expiresAt, beforeExtend);
    } finally {
      controller.dispose();
    }
  });

  it("does not approve pending requests or report enabled when disabled during enable sweep", async () => {
    const store = createMemoryStore();
    const pages: FakeAgentRecord[][] = [
      [
        {
          id: "a1",
          title: "Builder",
          pendingPermissions: [makeRequest({ id: "gated-tool", kind: "tool" })],
        },
      ],
    ];
    let releaseList!: () => void;
    let enteredList!: () => void;
    const listEntered = new Promise<void>((resolve) => {
      enteredList = resolve;
    });
    let listCalls = 0;
    const { paseo, responses } = createFakePaseo({
      pages,
      async listImpl() {
        listCalls += 1;
        if (listCalls === 1) {
          enteredList();
          await new Promise<void>((resolve) => {
            releaseList = resolve;
          });
        }
      },
    });
    const controller = createYoloController({ store });
    try {
      const enablePromise = controller.enable(paseo, { durationMinutes: 30 });
      await listEntered;
      const disabledState = await controller.disable(paseo);
      assert.equal(disabledState.enabled, false);
      releaseList();

      const enableResult = await enablePromise;
      assert.equal(enableResult.enabled, false);
      assert.equal(enableResult.approvedNow, 0);
      assert.equal(controller.getState().enabled, false);
      assert.deepEqual(responses, []);
    } finally {
      controller.dispose();
    }
  });

  it("does not approve pending requests when disabled during startup refresh sweep", async () => {
    const store = createMemoryStore({ enabled: true, armedAt: 1000, expiresAt: null });
    const pages: FakeAgentRecord[][] = [
      [
        {
          id: "a1",
          title: "Runner",
          pendingPermissions: [makeRequest({ id: "startup-gated", kind: "tool" })],
        },
      ],
    ];
    let releaseList!: () => void;
    let enteredList!: () => void;
    const listEntered = new Promise<void>((resolve) => {
      enteredList = resolve;
    });
    let listCalls = 0;
    const { paseo, responses } = createFakePaseo({
      pages,
      async listImpl() {
        listCalls += 1;
        if (listCalls === 1) {
          enteredList();
          await new Promise<void>((resolve) => {
            releaseList = resolve;
          });
        }
      },
    });
    const controller = createYoloController({ store });
    try {
      const refreshPromise = controller.refresh(paseo);
      await listEntered;
      await controller.disable(paseo);
      releaseList();

      const refreshed = await refreshPromise;
      assert.equal(refreshed.enabled, false);
      assert.equal(controller.getState().approvedCount, 0);
      assert.deepEqual(responses, []);
    } finally {
      controller.dispose();
    }
  });

  it("stops approving remaining queued requests if disabled mid-sweep", async () => {
    const store = createMemoryStore();
    const pages: FakeAgentRecord[][] = [
      [
        {
          id: "a1",
          title: "Runner",
          pendingPermissions: [
            makeRequest({ id: "req-1", kind: "tool" }),
            makeRequest({ id: "req-2", kind: "tool" }),
          ],
        },
      ],
    ];
    let controller!: ReturnType<typeof createYoloController>;
    const { paseo, responses } = createFakePaseo({
      pages,
      async respondImpl(_agentId, requestId) {
        if (requestId === "req-1") {
          await controller.disable();
        }
      },
    });
    controller = createYoloController({ store });
    try {
      const result = await controller.enable(paseo, { durationMinutes: 30 });
      assert.equal(result.enabled, false);
      assert.equal(result.approvedNow, 1);
      assert.deepEqual(
        responses.map((item) => item.requestId),
        ["req-1"],
      );
    } finally {
      controller.dispose();
    }
  });
});

describe("createFileYoloStore", () => {
  it("persists enabled state and timers and defaults to off on missing or corrupt files", () => {
    const dir = mkdtempSync(join(tmpdir(), "paseo-yolo-test-"));
    try {
      const filePath = join(dir, "state.json");
      const store = createFileYoloStore(filePath);
      assert.deepEqual(store.read(), { enabled: false, armedAt: null, expiresAt: null });

      store.write({ enabled: true, armedAt: 1000, expiresAt: 2000 });
      assert.deepEqual(store.read(), { enabled: true, armedAt: 1000, expiresAt: 2000 });

      store.write({ enabled: false, armedAt: null, expiresAt: null });
      assert.deepEqual(store.read(), { enabled: false, armedAt: null, expiresAt: null });

      writeFileSync(filePath, "{bad json");
      assert.deepEqual(store.read(), { enabled: false, armedAt: null, expiresAt: null });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("shared formatting helpers", () => {
  it("formats enable toast, clocks, badges, and relative ages", () => {
    assert.equal(formatEnableToast(0), "YOLO mode on");
    assert.equal(formatEnableToast(0, 30), "YOLO mode on (30m)");
    assert.equal(formatEnableToast(1, 60), "YOLO mode on (1h). Approved 1 pending request.");
    assert.equal(formatEnableToast(3, null), "YOLO mode on. Approved 3 pending requests.");
    assert.equal(formatShortMinutes(15), "15m");
    assert.equal(formatShortMinutes(60), "1h");
    assert.equal(formatClock(65_000), "01:05");
    assert.equal(formatClock(3_665_000), "1:01:05");
    assert.equal(formatBadgeRemaining(null, 1000), "ON");
    assert.equal(formatBadgeRemaining(1000 + 25_000, 1000), "25s");
    assert.equal(formatBadgeRemaining(1000 + 14 * 60_000, 1000), "14m");
    assert.equal(formatBadgeRemaining(1000 + 60 * 60_000, 1000), "1h");
    assert.equal(formatRelativeAge(10_000, 12_000), "just now");
    assert.equal(formatRelativeAge(10_000, 42_000), "32s ago");
    assert.equal(formatRelativeAge(10_000, 130_000), "2m ago");
    assert.equal(formatPendingDetail(0), "Questions still wait for your answer.");
    assert.equal(
      formatPendingDetail(1),
      "Questions still wait for your answer. 1 waiting request will be approved at once.",
    );
    assert.equal(
      formatPendingDetail(4),
      "Questions still wait for your answer. 4 waiting requests will be approved at once.",
    );
  });
});
