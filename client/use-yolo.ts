import { useRpc, useSubscription } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import {
  formatEnableToast,
  yoloDisableRpc,
  yoloEnableRpc,
  yoloEventsSubscription,
  yoloStatusRpc,
  type YoloState,
} from "../shared/yolo";

const QUERY_KEY = ["paseo-yolo", "status"] as const;
const EMPTY_INPUT = {} as const;

const DEFAULT_STATE: YoloState = {
  enabled: false,
  pendingCount: 0,
  approvedCount: 0,
};

export function useYolo() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const fetchStatus = useRpc(yoloStatusRpc);
  const callEnable = useRpc(yoloEnableRpc);
  const callDisable = useRpc(yoloDisableRpc);

  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => fetchStatus(EMPTY_INPUT),
    staleTime: 10_000,
  });

  useSubscription(yoloEventsSubscription, EMPTY_INPUT, (next) => {
    queryClient.setQueryData(QUERY_KEY, next);
  });

  const enableMutation = useMutation({
    mutationFn: () => callEnable(EMPTY_INPUT),
    onSuccess(result) {
      queryClient.setQueryData<YoloState>(QUERY_KEY, {
        enabled: result.enabled,
        pendingCount: result.pendingCount,
        approvedCount: result.approvedCount,
      });
      toast.show(formatEnableToast(result.approvedNow), { variant: "warning" });
    },
    onError() {
      toast.error("Could not enable YOLO mode.");
    },
  });

  const disableMutation = useMutation({
    mutationFn: () => callDisable(EMPTY_INPUT),
    onSuccess(result) {
      queryClient.setQueryData<YoloState>(QUERY_KEY, {
        enabled: result.enabled,
        pendingCount: result.pendingCount,
        approvedCount: result.approvedCount,
      });
      toast.show("YOLO mode off", { variant: "default" });
    },
    onError() {
      toast.error("Could not turn off YOLO mode.");
    },
  });

  const enable = useCallback(async () => {
    return enableMutation.mutateAsync();
  }, [enableMutation]);

  const disable = useCallback(async () => {
    return disableMutation.mutateAsync();
  }, [disableMutation]);

  const state = query.data ?? DEFAULT_STATE;
  const busy = enableMutation.isPending || disableMutation.isPending;

  return {
    ...state,
    loading: query.isLoading,
    busy,
    enable,
    disable,
  };
}
