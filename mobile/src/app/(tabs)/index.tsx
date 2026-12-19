import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { fetchPosts, fetchSources, searchPosts, type Page, type Post, type Source } from "../../api";
import PostRow from "../../components/PostRow";
import Rail from "../../components/Rail";
import { colors } from "../../theme";

export default function Blogs() {
  const [sources, setSources] = useState<Source[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [posts, setPosts] = useState<Post[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const viewRef = useRef({ selected, query });

  useEffect(() => {
    fetchSources()
      .then(setSources)
      .catch((e: Error) => setError(e.message));
  }, []);

  const load = useCallback(() => {
    viewRef.current = { selected, query };
    const request: Promise<Page<Post>> = query ? searchPosts(query, null) : fetchPosts(selected, null);
    request
      .then((page) => {
        if (viewRef.current.selected !== selected || viewRef.current.query !== query) return;
        setPosts(page.items);
        setNext(page.next);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [selected, query]);

  useEffect(load, [load]);

  const show = (handle: string | null, search: string) => {
    if (handle === selected && search === query) return;
    setPosts([]);
    setLoading(true);
    setError(null);
    setSelected(handle);
    setQuery(search);
  };

  const loadMore = () => {
    if (!next || loading) return;
    const view = { selected, query };
    setLoading(true);
    fetchPosts(selected, next)
      .then((page) => {
        if (viewRef.current.selected !== view.selected || viewRef.current.query !== view.query) return;
        setPosts((shown) => [...shown, ...page.items]);
        setNext(page.next);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  const sourcesByHandle = useMemo(() => new Map(sources.map((s) => [s.handle, s])), [sources]);
  const source = selected && !query ? sourcesByHandle.get(selected) : undefined;

  const clearSearch = () => {
    setDraft("");
    show(selected, "");
  };

  return (
    <View style={styles.screen}>
      <View style={styles.searchBar}>
        <Ionicons name="search" size={16} color={colors.muted} />
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => show(selected, draft.trim())}
          placeholder="Search all blogs"
          placeholderTextColor={colors.faint}
          returnKeyType="search"
          maxLength={200}
          style={styles.searchInput}
        />
        {draft || query ? (
          <Pressable onPress={clearSearch} accessibilityLabel="Clear search" hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.body}>
        <Rail
          sources={sources}
          selected={query ? undefined : selected}
          onSelect={(handle) => {
            setDraft("");
            show(handle, "");
          }}
        />
        <View style={styles.panel}>
          <View style={styles.header}>
            <Text style={styles.title} numberOfLines={1}>
              {query ? `Results for “${query}”` : source ? source.name : "All blogs"}
              {source?.verified ? "  ✓" : ""}
            </Text>
            {source?.description ? (
              <Text style={styles.description} numberOfLines={2}>
                {source.description}
              </Text>
            ) : null}
          </View>

          {error ? <Text style={styles.error}>Could not reach the API: {error}</Text> : null}

          <FlatList
            data={posts}
            keyExtractor={(post) => String(post.id)}
            onEndReached={loadMore}
            onEndReachedThreshold={0.5}
            refreshing={loading && posts.length === 0}
            onRefresh={() => {
              setLoading(true);
              load();
            }}
            ListEmptyComponent={
              loading ? undefined : <Text style={styles.empty}>{query ? "Nothing matches that search." : "No posts yet."}</Text>
            }
            ListFooterComponent={
              loading && posts.length > 0 ? <ActivityIndicator color={colors.muted} style={styles.spinner} /> : undefined
            }
            renderItem={({ item }) => <PostRow post={item} source={source ? undefined : sourcesByHandle.get(item.source)} />}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.rail },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    margin: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: colors.chat,
  },
  searchInput: { flex: 1, paddingVertical: 9, color: colors.text, fontSize: 15 },
  body: { flex: 1, flexDirection: "row" },
  panel: { flex: 1, backgroundColor: colors.panel },
  header: { padding: 12, gap: 6, borderBottomWidth: 1, borderBottomColor: colors.rail },
  title: { fontSize: 17, fontWeight: "700", color: colors.bright },
  description: { fontSize: 12, color: colors.muted },
  error: { margin: 12, color: colors.danger },
  empty: { margin: 16, color: colors.muted },
  spinner: { margin: 16 },
});
