import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { safeUrl, type Source } from "../api";
import { colors } from "../theme";

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join("");

export default function SourceIcon({ source, size }: { source: Source; size: number }) {
  const [broken, setBroken] = useState(false);
  const shape = { width: size, height: size, borderRadius: size / 2 };
  const uri = safeUrl(source.icon_url) ?? (source.icon_url?.startsWith("data:image/") ? source.icon_url : undefined);

  if (!uri || broken) {
    return (
      <View style={[styles.fallback, shape]}>
        <Text style={[styles.initials, { fontSize: size * 0.32 }]}>{initials(source.name)}</Text>
      </View>
    );
  }
  // A tile inside a clear margin is zoomed so the margin, which shows our white backing as a ring, is cropped off.
  const zoom = source.icon_inset > 0 ? [{ scale: 1 / (1 - 2 * source.icon_inset) }] : undefined;
  return (
    <View style={[styles.image, shape]}>
      <Image source={{ uri }} style={[styles.fill, zoom && { transform: zoom }]} contentFit="contain" onError={() => setBroken(true)} />
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: "center", justifyContent: "center", backgroundColor: colors.chat },
  initials: { color: colors.text, fontWeight: "600" },
  image: { overflow: "hidden", backgroundColor: colors.bright },
  fill: { flex: 1 },
});
