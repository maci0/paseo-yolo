import type { PluginTheme } from "@getpaseo/plugin";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import { formatRelativeAge, type YoloActivityItem, type YoloPendingItem } from "../shared/yolo";
import { createStyles } from "./styles";

function kindLabel(kind: string): string {
  switch (kind) {
    case "tool":
      return "TOOL";
    case "plan":
      return "PLAN";
    case "mode":
      return "MODE";
    case "question":
      return "QUESTION";
    default:
      return "REQUEST";
  }
}

export function ActivityRow({
  item,
  now,
  theme,
  compact,
  onOpenAgent,
}: {
  item: YoloActivityItem;
  now: number;
  theme: PluginTheme;
  compact: boolean;
  onOpenAgent?: (agentId: string) => void;
}) {
  const styles = useMemo(() => createStyles(theme, compact), [theme, compact]);
  const content = (
    <View style={styles.feedRow}>
      <View style={styles.feedRowTop}>
        <View style={styles.feedTitleGroup}>
          <View style={styles.kindTag}>
            <Text style={styles.kindTagText}>{kindLabel(item.kind)}</Text>
          </View>
          <Text style={styles.feedToolName} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.feedAgent} numberOfLines={1}>
            {item.agentLabel}
          </Text>
        </View>
        <Text style={styles.feedTime}>{formatRelativeAge(item.approvedAt, now)}</Text>
      </View>
      {item.summary !== item.name ? (
        <Text style={styles.feedSummary} numberOfLines={2}>
          {item.summary}
        </Text>
      ) : null}
    </View>
  );

  if (!onOpenAgent) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open agent ${item.agentLabel}`}
      onPress={() => onOpenAgent(item.agentId)}
      style={({ pressed }) => [pressed ? styles.pressedRow : null]}
    >
      {content}
    </Pressable>
  );
}

export function PendingRow({
  item,
  theme,
  compact,
  onOpenAgent,
}: {
  item: YoloPendingItem;
  theme: PluginTheme;
  compact: boolean;
  onOpenAgent?: (agentId: string) => void;
}) {
  const styles = useMemo(() => createStyles(theme, compact), [theme, compact]);
  const content = (
    <View style={styles.feedRow}>
      <View style={styles.feedRowTop}>
        <View style={styles.feedTitleGroup}>
          <View
            style={[
              styles.kindTag,
              item.approvable ? styles.kindTagWarn : styles.kindTagSafe,
            ]}
          >
            <Text
              style={[
                styles.kindTagText,
                item.approvable ? styles.kindTagTextWarn : styles.kindTagTextSafe,
              ]}
            >
              {kindLabel(item.kind)}
            </Text>
          </View>
          <Text style={styles.feedToolName} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.feedAgent} numberOfLines={1}>
            {item.agentLabel}
          </Text>
        </View>
        <Text
          style={[
            styles.queueTag,
            { color: item.approvable ? theme.colors.statusWarning : theme.colors.statusSuccess },
          ]}
        >
          {item.approvable ? "Approves on arm" : "Waits for you"}
        </Text>
      </View>
      {item.summary !== item.name ? (
        <Text style={styles.feedSummary} numberOfLines={2}>
          {item.summary}
        </Text>
      ) : null}
    </View>
  );

  if (!onOpenAgent) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open agent ${item.agentLabel}`}
      onPress={() => onOpenAgent(item.agentId)}
      style={({ pressed }) => [pressed ? styles.pressedRow : null]}
    >
      {content}
    </Pressable>
  );
}
