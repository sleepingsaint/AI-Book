import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Source } from "../api";
import { colors, SECTIONS } from "../theme";
import SourceIcon from "./SourceIcon";

const COLUMNS = 4;
const PADDING = 12;
const GAP = 8;

interface Props {
  sources: Source[];
  selected: string | null;
  onSelect: (handle: string | null) => void;
  onClose: () => void;
}

export default function SourceGrid({ sources, selected, onSelect, onClose }: Props) {
  const { width } = useWindowDimensions();
  const tileWidth = (width - PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS;

  const tile = (key: string, label: string, active: boolean, onPress: () => void, icon: React.ReactNode) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.tile, { width: tileWidth }, active && styles.active, pressed && styles.pressed]}
    >
      {icon}
      <Text style={styles.name} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>Sources</Text>
        <Text style={styles.count}>{sources.length}</Text>
        <Pressable onPress={onClose} accessibilityLabel="Close sources" hitSlop={10} style={styles.close}>
          <Ionicons name="close" size={22} color={colors.bright} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.grid}>
          {tile(
            "all",
            "All blogs",
            selected === null,
            () => onSelect(null),
            <View style={styles.all}>
              <Ionicons name="newspaper-outline" size={22} color={colors.bright} />
            </View>,
          )}
        </View>
        {SECTIONS.map(({ category, name }) => {
          const members = sources.filter((source) => source.category === category);
          if (members.length === 0) return null;
          return (
            <View key={category ?? "other"} style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionName}>{name.toUpperCase()}</Text>
                <Text style={styles.sectionCount}>{members.length}</Text>
              </View>
              <View style={styles.grid}>
                {members.map((source) =>
                  tile(
                    source.handle,
                    source.name,
                    selected === source.handle,
                    () => onSelect(source.handle),
                    <SourceIcon source={source} size={52} />,
                  ),
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.rail },
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  title: { fontSize: 18, fontWeight: "700", color: colors.bright },
  count: { fontSize: 13, color: colors.muted },
  close: { marginLeft: "auto" },
  content: { padding: PADDING, paddingTop: 0, gap: 16 },
  section: { gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.panel },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: colors.panel,
  },
  sectionName: { fontSize: 12, fontWeight: "700", letterSpacing: 0.5, color: colors.text },
  sectionCount: { marginLeft: "auto", fontSize: 12, color: colors.muted },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP },
  tile: { alignItems: "center", gap: 6, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 10 },
  active: { backgroundColor: colors.selected },
  pressed: { backgroundColor: colors.hover },
  all: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent },
  name: { fontSize: 12, lineHeight: 15, textAlign: "center", color: colors.text },
});
