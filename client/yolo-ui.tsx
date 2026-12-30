import type { PluginScreenProps, PluginSurfaceProps } from "@getpaseo/plugin/client";
import {
  Icon,
  Modal,
  ScrollView,
  SettingsAction,
  SettingsCard,
  SettingsRow,
  SettingsSection,
} from "@getpaseo/plugin/client/ui";
import { useCallback, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  formatBadgeRemaining,
  formatClock,
  formatPendingDetail,
  type YoloDurationMinutes,
} from "../shared/yolo";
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
import { ActivityRow, PendingRow } from "./activity";
import { createStyles } from "./styles";

export { YoloConfirmPopover } from "./confirm-popover";
export { YoloFooterIcon, YoloFallbackRow, YoloComposerPill } from "./shortcuts";

export function YoloScreen({ theme, layout, host, navigation }: PluginScreenProps) {
  const yolo = useYolo();
  const [duration, setDuration] = useState<YoloDurationMinutes>(DEFAULT_DURATION);
  const now = useNow(yolo.enabled || yolo.recent.length > 0);
  const styles = useMemo(() => createStyles(theme, layout.compact), [theme, layout.compact]);

  const handleEnable = useCallback(() => {
    void yolo.enable(duration).catch(() => {});
  }, [duration, yolo]);

  const handleDisable = useCallback(() => {
    void yolo.disable().catch(() => {});
  }, [yolo]);

  const handleExtend = useCallback(() => {
    void yolo.extend(15).catch(() => {});
  }, [yolo]);

  const handleClear = useCallback(() => {
    void yolo.clearHistory().catch(() => {});
  }, [yolo]);

  const handleOpenAgent = useMemo(() => {
    if (!navigation?.openAgent) return undefined;
    return (agentId: string) => navigation.openAgent({ agentId, serverId: host.id });
  }, [host.id, navigation]);

  const remainingMs =
    yolo.enabled && yolo.expiresAt !== null ? Math.max(0, yolo.expiresAt - now) : null;
  const elapsedMs =
    yolo.enabled && yolo.armedAt !== null ? Math.max(0, now - yolo.armedAt) : null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.screenContent}>
      <View style={styles.consoleColumn}>
        <View style={styles.heroPanel}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroTitleBlock}>
              <View style={styles.titleRow}>
                <ArmedBeacon armed={yolo.enabled} theme={theme} size={10} />
                <Text style={styles.screenTitle}>
                  {yolo.enabled ? "YOLO mode is armed" : "YOLO mode is off"}
                </Text>
              </View>
              <Text style={styles.heroSubtitle}>
                {yolo.enabled
                  ? remainingMs !== null
                    ? `${host.label} · Auto-disarms in ${formatClock(remainingMs)}`
                    : `${host.label} · Armed for ${formatClock(elapsedMs ?? 0)}`
                  : `${host.label} · Manual approval active`}
              </Text>
            </View>
            <View
              style={[
                styles.statusPill,
                yolo.enabled ? styles.statusPillArmed : styles.statusPillSafe,
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  yolo.enabled ? styles.statusPillTextArmed : styles.statusPillTextSafe,
                ]}
              >
                {yolo.enabled ? "ARMED" : "SAFE"}
              </Text>
            </View>
          </View>

          <WarningBanner theme={theme} compact={layout.compact} />
          <ScopeChecklist theme={theme} compact={layout.compact} />

          {!yolo.enabled ? (
            <DurationPicker
              theme={theme}
              compact={layout.compact}
              value={duration}
              disabled={yolo.busy}
              onChange={setDuration}
            />
          ) : null}

          <View style={styles.heroControls}>
            {yolo.enabled ? (
              <>
                {remainingMs !== null ? (
                  <ActionButton
                    theme={theme}
                    compact={layout.compact}
                    label="+15m"
                    icon="Timer"
                    variant="secondary"
                    disabled={yolo.busy}
                    onPress={handleExtend}
                  />
                ) : null}
                <ActionButton
                  theme={theme}
                  compact={layout.compact}
                  label={yolo.busy ? "Disarming..." : "Disarm YOLO mode"}
                  icon="ZapOff"
                  variant="primary"
                  disabled={yolo.busy}
                  onPress={handleDisable}
                />
              </>
            ) : (
              <ActionButton
                theme={theme}
                compact={layout.compact}
                label={formatArmLabel(duration, yolo.pendingCount, yolo.busy)}
                icon="Zap"
                variant="danger"
                disabled={yolo.busy}
                onPress={handleEnable}
              />
            )}
          </View>
        </View>

        {yolo.pending.length > 0 ? (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionHeading}>Waiting right now</Text>
              <Text style={styles.sectionMeta}>
                {yolo.pendingCount} approval{yolo.pendingCount === 1 ? "" : "s"}
                {yolo.questionCount > 0
                  ? ` · ${yolo.questionCount} question${yolo.questionCount === 1 ? "" : "s"}`
                  : ""}
              </Text>
            </View>
            <View style={styles.feedSurface}>
              {yolo.pending.map((item, idx) => (
                <View key={`${item.agentId}:${item.id}`}>
                  {idx > 0 ? <View style={styles.rowHairline} /> : null}
                  <PendingRow
                    item={item}
                    theme={theme}
                    compact={layout.compact}
                    onOpenAgent={handleOpenAgent}
                  />
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionHeading}>Session approval log</Text>
            <View style={styles.sectionHeaderRight}>
              <Text style={styles.sectionMeta}>{yolo.approvedCount} approved</Text>
              {yolo.recent.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear approval log"
                  disabled={yolo.busy}
                  onPress={handleClear}
                  style={({ pressed }) => [styles.clearButton, pressed ? styles.pressed : null]}
                >
                  <Text style={styles.clearButtonText}>Clear</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          <View style={styles.feedSurface}>
            {yolo.recent.length > 0 ? (
              yolo.recent.map((item, idx) => (
                <View key={item.id}>
                  {idx > 0 ? <View style={styles.rowHairline} /> : null}
                  <ActivityRow
                    item={item}
                    now={now}
                    theme={theme}
                    compact={layout.compact}
                    onOpenAgent={handleOpenAgent}
                  />
                </View>
              ))
            ) : (
              <View style={styles.emptyFeed}>
                <Icon
                  name={yolo.enabled ? "Radio" : "Shield"}
                  size={18}
                  color={yolo.enabled ? theme.colors.statusWarning : theme.colors.foregroundMuted}
                />
                <Text style={styles.emptyFeedText}>
                  {yolo.enabled
                    ? "Listening to active agents. Auto-approved commands, edits, tools, and plans stream here in real time."
                    : "No requests auto-approved in this session yet. Arm YOLO mode above when you want unattended approvals."}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

export function YoloSettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const yolo = useYolo();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [duration, setDuration] = useState<YoloDurationMinutes>(DEFAULT_DURATION);
  const now = useNow(yolo.enabled && yolo.expiresAt !== null, 5000);
  const styles = useMemo(() => createStyles(theme, layout.compact), [theme, layout.compact]);

  const handleConfirmEnable = useCallback(async () => {
    try {
      await yolo.enable(duration);
      setConfirmOpen(false);
    } catch {
      // Toast already shown by useYolo.
    }
  }, [duration, yolo]);

  const handleDisable = useCallback(() => {
    void yolo.disable().catch(() => {});
  }, [yolo]);

  const statusText = !yolo.enabled
    ? "Off"
    : yolo.expiresAt !== null
      ? `Armed (${formatBadgeRemaining(yolo.expiresAt, now)} left)`
      : "Armed (no timer)";

  return (
    <>
      <SettingsSection title="YOLO mode">
        <SettingsCard>
          <SettingsRow
            label="Status"
            hint="Applies to all active agents on this daemon across desktop, web, and phone."
          >
            <Text
              style={[
                styles.settingsStatus,
                { color: yolo.enabled ? theme.colors.statusWarning : theme.colors.foregroundMuted },
              ]}
            >
              {statusText}
            </Text>
          </SettingsRow>
          <SettingsRow label="Auto-approved this session">
            <Text style={styles.settingsValue}>{yolo.approvedCount}</Text>
          </SettingsRow>
          <SettingsRow label="Waiting approvals now">
            <Text style={styles.settingsValue}>{yolo.pendingCount}</Text>
          </SettingsRow>
          {yolo.enabled ? (
            <SettingsAction
              label="Auto-approve permissions"
              hint="Stops approving new permission requests immediately."
              actionLabel={yolo.busy ? "Disarming..." : "Disarm"}
              disabled={yolo.busy}
              onPress={handleDisable}
            />
          ) : (
            <SettingsAction
              label="Auto-approve permissions"
              hint="Approve commands, file edits, tool calls, modes, and plans without asking. Questions still wait."
              actionLabel="Arm YOLO mode"
              disabled={yolo.busy}
              onPress={() => setConfirmOpen(true)}
            />
          )}
        </SettingsCard>
      </SettingsSection>

      <Modal title="Arm YOLO mode?" open={confirmOpen} onOpenChange={setConfirmOpen}>
        <Modal.Content>
          <WarningBanner theme={theme} compact={layout.compact} />
          <ScopeChecklist theme={theme} compact={layout.compact} />
          <DurationPicker
            theme={theme}
            compact={layout.compact}
            value={duration}
            disabled={yolo.busy}
            onChange={setDuration}
          />
          <Text style={styles.muted}>{formatPendingDetail(yolo.pendingCount)}</Text>
          <View style={styles.actionsRow}>
            <ActionButton
              theme={theme}
              compact={layout.compact}
              label="Cancel"
              variant="secondary"
              disabled={yolo.busy}
              onPress={() => setConfirmOpen(false)}
            />
            <ActionButton
              theme={theme}
              compact={layout.compact}
              label={formatArmLabel(duration, yolo.pendingCount, yolo.busy)}
              icon="Zap"
              variant="danger"
              disabled={yolo.busy}
              onPress={() => void handleConfirmEnable()}
            />
          </View>
        </Modal.Content>
      </Modal>
    </>
  );
}
