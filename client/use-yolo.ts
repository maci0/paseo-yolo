import { useRpc, useSubscription } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import {
  formatEnableToast,
  formatShortMinutes,
  yoloClearHistoryRpc,
  yoloDisableRpc,
  yoloEnableRpc,
  yoloEventsSubscription,
  yoloExtendRpc,
  yoloStatusRpc,
  type YoloDurationMinutes,
  type YoloState,
} from "../shared/yolo";

const QUERY_KEY = ["paseo-yolo", "status"] as const;
const EMPTY_INPUT = {} as const;

const DEFAULT_STATE: YoloState = {
  enabled: false,
  armedAt: null,
  expiresAt: null,
  pendingCount: 0,
  questionCount: 0,
  approvedCount: 0,
  pending: [],
  recent: [],
};

export function useNow(active: boolean, intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [active, intervalMs]);
  return now;
}

export function useYolo() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const fetchStatus = useRpc(yoloStatusRpc);
  const callEnable = useRpc(yoloEnableRpc);
  const callExtend = useRpc(yoloExtendRpc);
  const callDisable = useRpc(yoloDisableRpc);
  const callClearHistory = useRpc(yoloClearHistoryRpc);

  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => fetchStatus(EMPTY_INPUT),
    staleTime: 10_000,
  });

  useSubscription(yoloEventsSubscription, EMPTY_INPUT, (next) => {
    queryClient.setQueryData(QUERY_KEY, next);
  });

  const enableMutation = useMutation({
    mutationFn: (durationMinutes: YoloDurationMinutes) =>
      callEnable({ durationMinutes }),
    onSuccess(result, durationMinutes) {
      const { approvedNow, ...nextState } = result;
      queryClient.setQueryData<YoloState>(QUERY_KEY, nextState);
      if (nextState.enabled) {
        toast.show(formatEnableToast(approvedNow, durationMinutes), { variant: "warning" });
      }
    },
    onError() {
      toast.error("Could not arm YOLO mode.");
    },
  });

  const extendMutation = useMutation({
    mutationFn: (addMinutes: number) => callExtend({ addMinutes }),
    onSuccess(nextState, addMinutes) {
      queryClient.setQueryData<YoloState>(QUERY_KEY, nextState);
      toast.show(`Extended YOLO timer by ${formatShortMinutes(addMinutes)}`, {
        variant: "info",
      });
    },
    onError() {
      toast.error("Could not extend YOLO timer.");
    },
  });

  const disableMutation = useMutation({
    mutationFn: () => callDisable(EMPTY_INPUT),
    onSuccess(nextState) {
      queryClient.setQueryData<YoloState>(QUERY_KEY, nextState);
      if (!nextState.enabled) {
        toast.show("YOLO mode off", { variant: "default" });
      }
    },
    onError() {
      toast.error("Could not disarm YOLO mode.");
    },
  });

  const clearHistoryMutation = useMutation({
    mutationFn: () => callClearHistory(EMPTY_INPUT),
    onSuccess(nextState) {
      queryClient.setQueryData<YoloState>(QUERY_KEY, nextState);
    },
    onError() {
      toast.error("Could not clear approval log.");
    },
  });

  const enable = useCallback(
    async (durationMinutes: YoloDurationMinutes = 30) => {
      return enableMutation.mutateAsync(durationMinutes);
    },
    [enableMutation],
  );

  const extend = useCallback(
    async (addMinutes: number) => {
      return extendMutation.mutateAsync(addMinutes);
    },
    [extendMutation],
  );

  const disable = useCallback(async () => {
    return disableMutation.mutateAsync();
  }, [disableMutation]);

  const clearHistory = useCallback(async () => {
    return clearHistoryMutation.mutateAsync();
  }, [clearHistoryMutation]);

  const state = query.data ?? DEFAULT_STATE;
  const busy =
    enableMutation.isPending ||
    extendMutation.isPending ||
    disableMutation.isPending ||
    clearHistoryMutation.isPending;

  return {
    ...state,
    loading: query.isLoading,
    busy,
    enable,
    extend,
    disable,
    clearHistory,
  };
}
