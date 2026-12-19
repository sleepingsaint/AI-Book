import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { Source } from "../api";
import { colors, SECTIONS } from "../theme";
import SourceIcon from "./SourceIcon";

interface Props {
  sources: Source[];
  selected: string | null | undefined;
  onSelect: (handle: string | null) => void;
}

export default function Rail({ sources, selected, onSelect }: Props) {
  return (
    <ScrollView style={styles.rail} contentContainerStyle={styles.content}>
      <RailItem label="All blogs" active={selected === null} onPress={() => onSelect(null)}>
        <View style={[styles.home, selected === null && styles.activeShape]}>
          <Text style={styles.homeText}>All</Text>
        </View>
      </RailItem>

      {SECTIONS.map(({ category, label, name }) => {
        const members = sources.filter((source) => source.category === category);
        if (members.length === 0) return null;
        return (
          <View key={category ?? "other"} style={styles.section}>
            <View style={styles.sectionBar} accessibilityRole="header" accessibilityLabel={name}>
              <Text style={styles.sectionLabel} numberOfLines={1} adjustsFontSizeToFit>
                {label.toUpperCase()}
              </Text>
            </View>
            {members.map((source) => (
              <RailItem key={source.handle} label={source.name} active={selected === source.handle} onPress={() => onSelect(source.handle)}>
                <SourceIcon source={source} size={44} />
              </RailItem>
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

function RailItem({
  label,
  active,
  onPress,
  children,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      style={styles.item}
    >
      <View style={[styles.pill, active && styles.pillActive]} />
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rail: { width: 68, flexGrow: 0, backgroundColor: colors.rail },
  content: { paddingVertical: 10, gap: 8 },
  section: { gap: 8, marginTop: 4, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.panel },
  sectionBar: { marginHorizontal: 6, paddingVertical: 4, borderRadius: 6, backgroundColor: colors.panel },
  sectionLabel: { textAlign: "center", fontSize: 10, fontWeight: "700", letterSpacing: 0.3, color: colors.text },
  item: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  pill: {
    position: "absolute",
    left: 0,
    width: 4,
    height: 0,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: colors.bright,
  },
  pillActive: { height: 36 },
  home: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent },
  activeShape: { borderRadius: 14 },
  homeText: { color: colors.bright, fontWeight: "700" },
});
