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
  return <Image source={{ uri }} style={[styles.image, shape]} contentFit="contain" onError={() => setBroken(true)} />;
}

const styles = StyleSheet.create({
  fallback: { alignItems: "center", justifyContent: "center", backgroundColor: colors.chat },
  initials: { color: colors.text, fontWeight: "600" },
  image: { backgroundColor: colors.bright },
});
