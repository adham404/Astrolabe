import { formatNumber, rankSources, searchObjects } from "@repo/orbit";
import type { DebrisKind } from "@repo/orbit";
import { useViewer } from "@repo/store";
import type { Scope } from "@repo/store";
import { useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "@/lib/theme";

import { ActionButton } from "./action-button";

const KINDS: { kind: DebrisKind; label: string; color: string }[] = [
  { kind: "fragment", label: "Fragments", color: colors.debris },
  { kind: "rocket-body", label: "Rocket bodies", color: colors.rocket }
];

interface Item {
  key: string;
  label: string;
  detail: string;
  active: boolean;
  onPress: () => void;
}

export function FilterSheet({
  visible,
  onClose
}: Readonly<{ visible: boolean; onClose: () => void }>) {
  const insets = useSafeAreaInsets();
  const { objects, scope, kinds, watchlist, setScope, toggleKind, select } = useViewer();
  const [query, setQuery] = useState("");
  const sources = useMemo(() => rankSources(objects, 20), [objects]);

  const items = useMemo<Item[]>(() => {
    if (query.trim()) {
      return searchObjects(objects, query, 50).map((i) => ({
        key: String(objects[i].id),
        label: objects[i].name,
        detail: String(objects[i].id),
        active: false,
        onPress: () => {
          select(i);
          onClose();
        }
      }));
    }
    const entry = (label: string, count: number, target: Scope, active: boolean): Item => ({
      key: `${target.type}-${label}`,
      label,
      detail: formatNumber(count),
      active,
      onPress: () => {
        setScope(target);
        onClose();
      }
    });
    return [
      entry("Everything", objects.length, { type: "all" }, scope.type === "all"),
      ...(watchlist.length > 0
        ? [entry("Tracked by you", watchlist.length, { type: "tracked" }, scope.type === "tracked")]
        : []),
      ...sources.map(({ source, count }) =>
        entry(
          source,
          count,
          { type: "source", source },
          scope.type === "source" && scope.source === source
        )
      )
    ];
  }, [query, objects, sources, scope, watchlist, select, setScope, onClose]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View
        style={[styles.sheet, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 12 }]}
      >
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Name or catalog number"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Search debris"
          autoCorrect={false}
          clearButtonMode="while-editing"
          style={styles.input}
        />
        {KINDS.map(({ kind, label, color }) => (
          <View key={kind} style={styles.row}>
            <View style={[styles.dot, { backgroundColor: color }]} />
            <Text style={[styles.text, styles.grow]}>{label}</Text>
            <Switch
              value={kinds[kind]}
              onValueChange={() => toggleKind(kind)}
              accessibilityLabel={label}
              trackColor={{ true: "#3d7be0", false: "#26345c" }}
            />
          </View>
        ))}
        <FlatList
          style={styles.grow}
          data={items}
          keyExtractor={(item) => item.key}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={styles.muted}>Nothing matches. Try a name such as COSMOS.</Text>
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: item.active }}
              onPress={item.onPress}
              style={[styles.row, styles.option, item.active && styles.active]}
            >
              <Text style={[styles.text, styles.grow]} numberOfLines={1}>
                {item.label}
              </Text>
              <Text style={styles.muted}>{item.detail}</Text>
            </Pressable>
          )}
        />
        <ActionButton label="Done" onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: "rgba(6, 14, 36, 0.97)", paddingHorizontal: 20, gap: 12 },
  grow: { flex: 1 },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 14
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  option: { minHeight: 46, borderRadius: 10, paddingHorizontal: 12 },
  active: { backgroundColor: "rgba(120, 165, 255, 0.18)" },
  dot: { width: 9, height: 9, borderRadius: 5 },
  text: { color: colors.text, fontSize: 16 },
  muted: { color: colors.muted, fontSize: 15 }
});
