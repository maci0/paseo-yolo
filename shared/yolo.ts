import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

export const YOLO_DURATION_PRESETS = [
  { label: "15m", minutes: 15 },
  { label: "30m", minutes: 30 },
  { label: "1h", minutes: 60 },
  { label: "Always", minutes: null },
] as const;

export type YoloDurationMinutes = (typeof YOLO_DURATION_PRESETS)[number]["minutes"];

export const yoloActivityKindSchema = z.enum(["tool", "plan", "mode", "other"]);
export const yoloPendingKindSchema = z.enum(["tool", "plan", "mode", "question", "other"]);

export const yoloActivityItemSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  agentLabel: z.string(),
  kind: yoloActivityKindSchema,
  name: z.string(),
  summary: z.string(),
  approvedAt: z.number().int().nonnegative(),
});

export type YoloActivityItem = z.infer<typeof yoloActivityItemSchema>;

export const yoloPendingItemSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  agentLabel: z.string(),
  kind: yoloPendingKindSchema,
  name: z.string(),
  summary: z.string(),
  approvable: z.boolean(),
});

export type YoloPendingItem = z.infer<typeof yoloPendingItemSchema>;

export const yoloStateSchema = z.object({
  enabled: z.boolean(),
  armedAt: z.number().int().nonnegative().nullable(),
  expiresAt: z.number().int().nonnegative().nullable(),
  pendingCount: z.number().int().nonnegative(),
  questionCount: z.number().int().nonnegative(),
  approvedCount: z.number().int().nonnegative(),
  pending: z.array(yoloPendingItemSchema),
  recent: z.array(yoloActivityItemSchema),
});

export type YoloState = z.infer<typeof yoloStateSchema>;

export const yoloStatusRpc = defineRpc({
  name: "yolo.status",
  input: z.object({}),
  output: yoloStateSchema,
});

export const yoloEnableRpc = defineRpc({
  name: "yolo.enable",
  input: z.object({
    durationMinutes: z.number().int().positive().max(1440).nullable().optional(),
  }),
  output: yoloStateSchema.extend({
    enabled: z.literal(true),
    approvedNow: z.number().int().nonnegative(),
  }),
});

export const yoloExtendRpc = defineRpc({
  name: "yolo.extend",
  input: z.object({
    addMinutes: z.number().int().positive().max(1440),
  }),
  output: yoloStateSchema,
});

export const yoloDisableRpc = defineRpc({
  name: "yolo.disable",
  input: z.object({}),
  output: yoloStateSchema.extend({
    enabled: z.literal(false),
  }),
});

export const yoloClearHistoryRpc = defineRpc({
  name: "yolo.clear_history",
  input: z.object({}),
  output: yoloStateSchema,
});

export const yoloEventsSubscription = defineSubscription({
  name: "yolo.events",
  input: z.object({}),
  event: yoloStateSchema,
});

export const YOLO_WARNING_TITLE = "WARNING: NO APPROVAL PROMPTS";

export const YOLO_WARNING_TEXT =
  "Commands, file edits, tool calls and plans of every agent on this daemon are approved without asking you. Agents can run arbitrary shell commands and modify or delete any of your files while YOLO mode is on.";

export function formatEnableToast(
  approvedNow: number,
  durationMinutes?: number | null,
): string {
  const timerSuffix =
    typeof durationMinutes === "number" && durationMinutes > 0
      ? ` (${formatShortMinutes(durationMinutes)})`
      : "";
  if (approvedNow === 0) return `YOLO mode on${timerSuffix}`;
  if (approvedNow === 1) return `YOLO mode on${timerSuffix}. Approved 1 pending request.`;
  return `YOLO mode on${timerSuffix}. Approved ${approvedNow} pending requests.`;
}

export function formatPendingDetail(pendingCount: number): string {
  if (pendingCount === 0) return "Questions still wait for your answer.";
  if (pendingCount === 1) {
    return "Questions still wait for your answer. 1 waiting request will be approved at once.";
  }
  return `Questions still wait for your answer. ${pendingCount} waiting requests will be approved at once.`;
}

export function formatShortMinutes(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    return `${minutes / 60}h`;
  }
  return `${minutes}m`;
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatBadgeRemaining(expiresAt: number | null, now: number): string {
  if (expiresAt === null) return "ON";
  const remainingMs = Math.max(0, expiresAt - now);
  if (remainingMs < 60_000) {
    return `${Math.max(1, Math.ceil(remainingMs / 1000))}s`;
  }
  const minutes = Math.ceil(remainingMs / 60_000);
  if (minutes >= 60) {
    return `${Math.ceil(minutes / 60)}h`;
  }
  return `${minutes}m`;
}

export function formatRelativeAge(timestampMs: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((now - timestampMs) / 1000));
  if (diffSec < 5) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ago`;
}
