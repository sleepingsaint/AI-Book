import { useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { fetchSources, fetchTopics, type Source, type Topic } from "../../api";
import SourceIcon from "../../components/SourceIcon";
import { colors } from "../../theme";

export default function TopicsScreen() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    fetchTopics()
      .then(setTopics)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    fetchSources()
      .then(setSources)
      .catch(() => {});
  }, []);

  const sourcesByHandle = useMemo(() => new Map(sources.map((s) => [s.handle, s])), [sources]);

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={topics}
      keyExtractor={(topic) => topic.slug}
      refreshing={loading}
      onRefresh={() => {
        setLoading(true);
        load();
      }}
      ListHeaderComponent={error ? <Text style={styles.error}>Could not reach the API: {error}</Text> : undefined}
      renderItem={({ item }) => (
        <Pressable onPress={() => router.push(`/topic/${item.slug}`)} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.description} numberOfLines={2}>
            {item.description}
          </Text>
          <View style={styles.footer}>
            <View style={styles.icons}>
              {item.top_blogs.map((handle, i) => {
                const source = sourcesByHandle.get(handle);
                return source ? (
                  <View key={handle} style={[styles.icon, i > 0 && styles.overlap]}>
                    <SourceIcon source={source} size={24} />
                  </View>
                ) : null;
              })}
            </View>
            <Text style={styles.counts}>
              <Text style={styles.count}>{item.blog_count}</Text> {item.blog_count === 1 ? "blog" : "blogs"} ·{" "}
              <Text style={styles.count}>{item.post_count}</Text> posts
            </Text>
          </View>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.chat },
  content: { padding: 12, gap: 10 },
  error: { marginBottom: 8, color: colors.danger },
  card: { gap: 8, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.selected, backgroundColor: colors.panel },
  pressed: { borderColor: colors.accent, backgroundColor: colors.hover },
  name: { fontSize: 16, fontWeight: "700", color: colors.bright },
  description: { fontSize: 13, lineHeight: 18, color: colors.muted },
  footer: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 },
  icons: { flexDirection: "row" },
  icon: { borderRadius: 14, borderWidth: 2, borderColor: colors.panel },
  overlap: { marginLeft: -8 },
  counts: { fontSize: 12, color: colors.muted },
  count: { fontWeight: "700", color: colors.text },
});
