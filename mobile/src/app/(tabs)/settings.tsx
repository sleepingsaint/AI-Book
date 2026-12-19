import { StyleSheet, Switch, Text, View } from "react-native";
import { useSettings } from "../../settings";
import { colors } from "../../theme";

export default function SettingsScreen() {
  const { settings, update } = useSettings();

  return (
    <View style={styles.screen}>
      <Text style={styles.heading}>READING</Text>
      <View style={styles.row}>
        <View style={styles.label}>
          <Text style={styles.title}>Show descriptions</Text>
          <Text style={styles.hint}>A few lines about each post under its title in the list.</Text>
        </View>
        <Switch
          value={settings.showDescriptions}
          onValueChange={(showDescriptions) => update({ showDescriptions })}
          trackColor={{ true: colors.accent, false: colors.selected }}
          thumbColor={colors.bright}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16, gap: 8 },
  heading: { fontSize: 12, fontWeight: "700", letterSpacing: 0.5, color: colors.muted },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 8, backgroundColor: colors.panel },
  label: { flex: 1, gap: 2 },
  title: { fontSize: 16, color: colors.bright },
  hint: { fontSize: 13, color: colors.muted },
});
