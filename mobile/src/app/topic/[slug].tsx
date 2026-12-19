import { useEffect, useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { fetchSources, fetchTopic, type Post, type Source, type Topic } from "../../api";
import PostRow from "../../components/PostRow";
import { colors } from "../../theme";

export default function TopicScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchTopic(slug)
      .then((result) => {
        setTopic(result.topic);
        setPosts(result.items);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
    fetchSources()
      .then(setSources)
      .catch(() => {});
  }, [slug]);

  const sourcesByHandle = useMemo(() => new Map(sources.map((s) => [s.handle, s])), [sources]);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: topic?.name ?? "" }} />
      {topic ? (
        <View style={styles.header}>
          <Text style={styles.description}>{topic.description}</Text>
          <Text style={styles.counts}>
            {topic.blog_count} blogs · {topic.post_count} posts
            {topic.post_count > posts.length ? ` · the ${posts.length} closest, newest first` : " · newest first"}
          </Text>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>Could not reach the API: {error}</Text> : null}
      <FlatList
        data={posts}
        keyExtractor={(post) => String(post.id)}
        refreshing={loading}
        renderItem={({ item }) => <PostRow post={item} source={sourcesByHandle.get(item.source)} />}
        ListEmptyComponent={loading ? undefined : <Text style={styles.empty}>No posts on this topic yet.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.panel },
  header: { padding: 12, gap: 6, borderBottomWidth: 1, borderBottomColor: colors.rail },
  description: { fontSize: 13, lineHeight: 18, color: colors.text },
  counts: { fontSize: 12, color: colors.muted },
  error: { margin: 12, color: colors.danger },
  empty: { margin: 16, color: colors.muted },
});
