import type { PluginPopoverProps } from "@getpaseo/plugin/client";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { useCallback, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { formatClock, type YoloDurationMinutes } from "../shared/yolo";
import { useNow, useYolo } from "./use-yolo";
import {
  DEFAULT_DURATION,
  WarningBanner,
  ScopeChecklist,
  DurationPicker,
  ActionButton,
  formatArmLabel,
} from "./controls";
import { ArmedBeacon } from "./armed-beacon";
import { ActivityRow } from "./activity";
import { createStyles } from "./styles";

export function YoloConfirmPopover({ theme, layout, close, openScreen }: PluginPopoverProps) {
  const yolo = useYolo();
  const [duration, setDuration] = useState<YoloDurationMinutes>(DEFAULT_DURATION);
  const now = useNow(yolo.enabled || yolo.recent.length > 0);
  const styles = useMemo(() => createStyles(theme, layout.compact), [theme, layout.compact]);

  const handleEnable = useCallback(async () => {
    try {
      await yolo.enable(duration);
      close();
    } catch {
      // Toast already shown by useYolo.
    }
  }, [close, duration, yolo]);

  const handleDisable = useCallback(async () => {
    try {
      await yolo.disable();
      close();
    } catch {
      // Toast already shown by useYolo.
    }
  }, [close, yolo]);

  const handleExtend = useCallback(() => {
    void yolo.extend(15).catch(() => {});
  }, [yolo]);

  const handleOpenConsole = useCallback(() => {
    close();
    openScreen({ screenId: "yolo" });
  }, [close, openScreen]);

  if (yolo.enabled) {
    const remainingMs = yolo.expiresAt !== null ? Math.max(0, yolo.expiresAt - now) : null;
    const elapsedMs = yolo.armedAt !== null ? Math.max(0, now - yolo.armedAt) : 0;
    const previewRecent = yolo.recent.slice(0, 3);

    return (
      <View style={styles.popoverRoot}>
        <ScrollView style={styles.popoverScroll} contentContainerStyle={styles.popoverScrollContent}>
          <View style={styles.popoverHeader}>
            <View style={styles.titleRow}>
              <ArmedBeacon armed theme={theme} size={9} />
              <Text style={styles.title}>YOLO mode armed</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open YOLO console"
              onPress={handleOpenConsole}
              style={({ pressed }) => [styles.linkButton, pressed ? styles.pressed : null]}
            >
              <Text style={styles.linkText}>Console</Text>
              <Icon name="ArrowUpRight" size={14} color={theme.colors.accent} />
            </Pressable>
          </View>

          <View style={styles.armedMetaStrip}>
            <View style={styles.armedMetaLeft}>
              <Icon
                name={remainingMs !== null ? "Timer" : "Zap"}
                size={15}
                color={theme.colors.statusWarning}
              />
              <Text style={styles.armedMetaTimer}>
                {remainingMs !== null
                  ? `Disarms in ${formatClock(remainingMs)}`
                  : `Armed ${formatClock(elapsedMs)}`}
              </Text>
            </View>
            {remainingMs !== null ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Extend timer by 15 minutes"
                disabled={yolo.busy}
                onPress={handleExtend}
                style={({ pressed }) => [styles.miniChip, pressed ? styles.pressed : null]}
              >
                <Text style={styles.miniChipText}>+15m</Text>
              </Pressable>
            ) : null}
          </View>

          {previewRecent.length > 0 ? (
            <View style={styles.popoverFeed}>
              <Text style={styles.sectionCaption}>
                Approved this session ({yolo.approvedCount})
              </Text>
              {previewRecent.map((item) => (
                <ActivityRow
                  key={item.id}
                  item={item}
                  now={now}
                  theme={theme}
                  compact={layout.compact}
                />
              ))}
            </View>
          ) : (
            <Text style={styles.muted}>
              Watching active agents. Commands, edits, tools, and plans are approved automatically;
              questions still wait for you.
            </Text>
          )}
        </ScrollView>

        <View style={styles.popoverFooter}>
          <ActionButton
            theme={theme}
            compact={layout.compact}
            label="Close"
            variant="secondary"
            disabled={yolo.busy}
            onPress={close}
          />
          <ActionButton
            theme={theme}
            compact={layout.compact}
            label={yolo.busy ? "Disarming..." : "Disarm YOLO mode"}
            icon="ZapOff"
            variant="primary"
            disabled={yolo.busy}
            onPress={() => void handleDisable()}
          />
        </View>
      </View>
    );
  }

  const approvablePreview = yolo.pending.filter((item) => item.approvable).slice(0, 3);

  return (
    <View style={styles.popoverRoot}>
      <ScrollView style={styles.popoverScroll} contentContainerStyle={styles.popoverScrollContent}>
        <View style={styles.popoverHeader}>
          <Text style={styles.title}>Arm YOLO mode?</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open YOLO console"
            onPress={handleOpenConsole}
            style={({ pressed }) => [styles.linkButton, pressed ? styles.pressed : null]}
          >
            <Text style={styles.linkText}>Full view</Text>
            <Icon name="ArrowUpRight" size={14} color={theme.colors.accent} />
          </Pressable>
        </View>

        <WarningBanner theme={theme} compact={layout.compact} dense />
        <ScopeChecklist theme={theme} compact={layout.compact} />

        <DurationPicker
          theme={theme}
          compact={layout.compact}
          value={duration}
          disabled={yolo.busy}
          onChange={setDuration}
        />

        {approvablePreview.length > 0 ? (
          <View style={styles.popoverQueue}>
            <Text style={styles.sectionCaption}>
              Waiting now ({yolo.pendingCount})
            </Text>
            {approvablePreview.map((item) => (
              <View key={`${item.agentId}:${item.id}`} style={styles.compactQueueRow}>
                <Text style={styles.compactQueueTool} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.compactQueueSummary} numberOfLines={1}>
                  {item.summary}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.popoverFooter}>
        <ActionButton
          theme={theme}
          compact={layout.compact}
          label="Cancel"
          variant="secondary"
          disabled={yolo.busy}
          onPress={close}
        />
        <ActionButton
          theme={theme}
          compact={layout.compact}
          label={formatArmLabel(duration, yolo.pendingCount, yolo.busy)}
          icon="Zap"
          variant="danger"
          disabled={yolo.busy}
          onPress={() => void handleEnable()}
        />
      </View>
    </View>
  );
}
