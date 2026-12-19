import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { fetchPost, fetchRelated, fetchSources, formatDate, safeUrl, shortDate, type Post, type Source } from "../../api";
import SourceIcon from "../../components/SourceIcon";
import { colors } from "../../theme";

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [post, setPost] = useState<Post | null>(null);
  const [sources, setSources] = useState<Map<string, Source>>(new Map());
  const [related, setRelated] = useState<Post[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPost(id)
      .then((loaded) => {
        setPost(loaded);
        fetchRelated(loaded.id).then(setRelated).catch(() => {});
      })
      .catch((e: Error) => setError(e.message));
    fetchSources()
      .then((all) => setSources(new Map(all.map((s) => [s.handle, s]))))
      .catch(() => {});
  }, [id]);

  if (error) return <Text style={styles.error}>{error}</Text>;
  if (!post) return <ActivityIndicator color={colors.muted} style={styles.loading} />;

  const url = safeUrl(post.url);
  const image = safeUrl(post.image_url);
  const source = sources.get(post.source);
  const name = source?.name ?? post.source;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: name }} />
      <View style={styles.byline}>
        {source ? <SourceIcon source={source} size={22} /> : null}
        <Text style={styles.sourceName} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.date}>{formatDate(post.published_at)}</Text>
      </View>
      <Text style={styles.title}>{post.title}</Text>
      {image ? <Image source={{ uri: image }} style={styles.image} contentFit="cover" /> : null}
      {post.summary ? <Text style={styles.summary}>{post.summary}</Text> : null}
      {url ? (
        // The OS in-app browser (SFSafariViewController / Custom Tabs) keeps the article isolated from this app.
        <Pressable onPress={() => WebBrowser.openBrowserAsync(url)} style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}>
          <Text style={styles.buttonText}>Read on {name}</Text>
        </Pressable>
      ) : null}
      <Text style={styles.note}>Full articles open on the author&apos;s site.</Text>

      {related.length > 0 ? (
        <View style={styles.related}>
          <Text style={styles.relatedHeading}>RELATED BLOGS</Text>
          {related.map((item) => {
            const itemSource = sources.get(item.source);
            return (
              <Pressable
                key={item.id}
                onPress={() => router.push(`/post/${item.id}`)}
                style={({ pressed }) => [styles.relatedItem, pressed && styles.relatedPressed]}
              >
                <Text style={styles.relatedTitle} numberOfLines={3}>
                  {item.title}
                </Text>
                <View style={styles.relatedMeta}>
                  {itemSource ? <SourceIcon source={itemSource} size={14} /> : null}
                  <Text style={[styles.relatedMetaText, styles.relatedSource]} numberOfLines={1}>
                    {itemSource?.name ?? item.source}
                  </Text>
                  <Text style={[styles.relatedMetaText, styles.relatedDate]} numberOfLines={1}>
                    {shortDate(item.published_at)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14 },
  loading: { marginTop: 40 },
  error: { margin: 20, color: colors.danger },
  byline: { flexDirection: "row", alignItems: "center", gap: 8 },
  sourceName: { flexShrink: 1, fontWeight: "600", color: colors.bright },
  date: { flexShrink: 0, color: colors.faint },
  title: { fontSize: 24, lineHeight: 30, fontWeight: "800", color: colors.bright },
  image: { width: "100%", aspectRatio: 16 / 9, borderRadius: 10, backgroundColor: colors.panel },
  summary: { fontSize: 16, lineHeight: 24, color: colors.text },
  button: { alignItems: "center", paddingVertical: 13, borderRadius: 8, backgroundColor: colors.accent },
  buttonPressed: { backgroundColor: "#4752c4" },
  buttonText: { fontSize: 15, fontWeight: "600", color: colors.bright },
  note: { fontSize: 12, color: colors.faint },
  related: { marginTop: 12, paddingTop: 16, gap: 4, borderTopWidth: 1, borderTopColor: colors.selected },
  relatedHeading: { marginBottom: 4, fontSize: 12, fontWeight: "700", letterSpacing: 0.5, color: colors.muted },
  relatedItem: { paddingVertical: 10, paddingHorizontal: 8, borderRadius: 6 },
  relatedPressed: { backgroundColor: colors.selected },
  relatedTitle: { fontSize: 15, lineHeight: 20, color: colors.text },
  relatedMeta: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  relatedMetaText: { fontSize: 12, color: colors.faint },
  relatedSource: { flexShrink: 1 },
  relatedDate: { flexShrink: 0, marginLeft: "auto", paddingLeft: 8 },
});
