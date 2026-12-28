import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

export const yoloStateSchema = z.object({
  enabled: z.boolean(),
  pendingCount: z.number().int().nonnegative(),
  approvedCount: z.number().int().nonnegative(),
});

export type YoloState = z.infer<typeof yoloStateSchema>;

export const yoloStatusRpc = defineRpc({
  name: "yolo.status",
  input: z.object({}),
  output: yoloStateSchema,
});

export const yoloEnableRpc = defineRpc({
  name: "yolo.enable",
  input: z.object({}),
  output: yoloStateSchema.extend({
    enabled: z.literal(true),
    approvedNow: z.number().int().nonnegative(),
  }),
});

export const yoloDisableRpc = defineRpc({
  name: "yolo.disable",
  input: z.object({}),
  output: yoloStateSchema.extend({
    enabled: z.literal(false),
  }),
});

export const yoloEventsSubscription = defineSubscription({
  name: "yolo.events",
  input: z.object({}),
  event: yoloStateSchema,
});

export const YOLO_WARNING_TITLE = "WARNING: NO APPROVAL PROMPTS";

export const YOLO_WARNING_TEXT =
  "Commands, file edits, tool calls and plans of every agent on this daemon are approved without asking you. Agents can run arbitrary shell commands and modify or delete any of your files while YOLO mode is on.";

export function formatEnableToast(approvedNow: number): string {
  if (approvedNow === 0) return "YOLO mode on";
  if (approvedNow === 1) return "YOLO mode on. Approved 1 pending request.";
  return `YOLO mode on. Approved ${approvedNow} pending requests.`;
}

export function formatPendingDetail(pendingCount: number): string {
  if (pendingCount === 0) return "Questions still wait for your answer.";
  if (pendingCount === 1) {
    return "Questions still wait for your answer. 1 request that waits now is approved at once.";
  }
  return `Questions still wait for your answer. ${pendingCount} requests that wait now are approved at once.`;
}
