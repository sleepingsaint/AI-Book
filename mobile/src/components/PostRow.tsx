import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { shortDate, type Post, type Source } from "../api";
import { useSettings } from "../settings";
import { colors } from "../theme";
import SourceIcon from "./SourceIcon";

// source is the post's blog when the list mixes blogs; omit it inside a single blog's list.
export default function PostRow({ post, source }: { post: Post; source?: Source }) {
  const { showDescriptions } = useSettings().settings;
  return (
    <Pressable onPress={() => router.push(`/post/${post.id}`)} style={({ pressed }) => [styles.post, pressed && styles.pressed]}>
      <Text style={styles.title} numberOfLines={3}>
        {post.title}
      </Text>
      {showDescriptions && post.summary ? (
        <Text style={styles.summary} numberOfLines={3}>
          {post.summary}
        </Text>
      ) : null}
      <View style={styles.meta}>
        {source ? (
          <>
            <SourceIcon source={source} size={14} />
            <Text style={[styles.metaText, styles.sourceName]} numberOfLines={1}>
              {source.name}
            </Text>
          </>
        ) : null}
        <Text style={[styles.metaText, source && styles.date]} numberOfLines={1}>
          {shortDate(post.published_at)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  post: { marginHorizontal: 6, marginVertical: 1, paddingHorizontal: 10, paddingVertical: 10, borderRadius: 6 },
  pressed: { backgroundColor: colors.selected },
  title: { fontSize: 15, lineHeight: 20, color: colors.text },
  summary: { marginTop: 3, fontSize: 13, lineHeight: 18, color: colors.muted },
  meta: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  metaText: { flexShrink: 0, fontSize: 12, color: colors.faint },
  sourceName: { flexShrink: 1 },
  date: { marginLeft: "auto", paddingLeft: 8 },
});
