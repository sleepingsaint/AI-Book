import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { fetchSources, searchPosts, type Post, type Source } from "../api";
import PostRow from "./PostRow";
import { colors } from "../theme";

// Picked because their top results are clearly on topic; re-check when search ranking changes (T10.10).
const EXAMPLES = [
  "when language models hallucinate",
  "does the model's reasoning match what it did",
  "agents that use tools",
  "quantizing models to 4 bits",
  "how text gets split into tokens",
  "generating images by removing noise",
];

export default function SearchView() {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [posts, setPosts] = useState<Post[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef("");

  useEffect(() => {
    fetchSources()
      .then(setSources)
      .catch(() => {});
  }, []);

  const search = (text = draft) => {
    const q = text.trim();
    if (!q || q === query) return;
    latest.current = q;
    setQuery(q);
    setPosts([]);
    setError(null);
    setLoading(true);
    searchPosts(q, null)
      .then((page) => latest.current === q && setPosts(page.items))
      .catch((e: Error) => latest.current === q && setError(e.message))
      .finally(() => latest.current === q && setLoading(false));
  };

  const clear = () => {
    latest.current = "";
    setDraft("");
    setQuery("");
    setPosts([]);
    setLoading(false);
  };

  const sourcesByHandle = useMemo(() => new Map(sources.map((s) => [s.handle, s])), [sources]);

  return (
    <View style={styles.screen}>
      <View style={styles.searchBar}>
        <Ionicons name="search" size={16} color={colors.muted} />
        <TextInput
          autoFocus
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => search()}
          placeholder="Search all blogs"
          placeholderTextColor={colors.faint}
          returnKeyType="search"
          maxLength={200}
          style={styles.input}
        />
        {draft ? (
          <Pressable onPress={clear} accessibilityLabel="Clear search" hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>Could not reach the API: {error}</Text> : null}
      <FlatList
        data={posts}
        keyExtractor={(post) => String(post.id)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => <PostRow post={item} source={sourcesByHandle.get(item.source)} />}
        ListHeaderComponent={query && posts.length > 0 ? <Text style={styles.heading}>Results for “{query}”</Text> : undefined}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.muted} style={styles.spinner} />
          ) : query ? (
            <Text style={[styles.hint, styles.spaced]}>Nothing matches that search.</Text>
          ) : (
            <View style={styles.examples}>
              <Text style={styles.hint}>Search by meaning, in your own words. Try:</Text>
              {EXAMPLES.map((example) => (
                <Pressable
                  key={example}
                  onPress={() => {
                    setDraft(example);
                    search(example);
                  }}
                  style={({ pressed }) => [styles.example, pressed && styles.pressed]}
                >
                  <Ionicons name="search" size={14} color={colors.muted} />
                  <Text style={styles.exampleText}>{example}</Text>
                </Pressable>
              ))}
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.panel },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    margin: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: colors.chat,
  },
  input: { flex: 1, paddingVertical: 9, color: colors.text, fontSize: 15 },
  heading: { paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, fontWeight: "700", color: colors.muted },
  error: { margin: 12, color: colors.danger },
  hint: { color: colors.muted },
  spaced: { margin: 16 },
  examples: { gap: 8, padding: 16 },
  example: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.chat,
  },
  pressed: { backgroundColor: colors.hover },
  exampleText: { flex: 1, fontSize: 14, color: colors.text },
  spinner: { margin: 16 },
});
