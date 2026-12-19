import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Easing,
  FlatList,
  PanResponder,
  StyleSheet,
  Text,
  View,
  type PanResponderGestureState,
} from "react-native";
import { fetchPosts, fetchSources, type Post, type Source } from "../../api";
import PostRow from "../../components/PostRow";
import Rail from "../../components/Rail";
import SourceGrid from "../../components/SourceGrid";
import { colors } from "../../theme";

// Only clearly sideways moves count as a swipe, so the rail, list and grid still scroll vertically.
const sideways = ({ dx, dy }: PanResponderGestureState) => Math.abs(dx) > 10 && Math.abs(dx) > 1.5 * Math.abs(dy);
// On release the grid opens (or closes) if it was dragged this share of the screen, or flicked faster than FLICK.
const SNAP_SHARE = 0.3;
const FLICK = 0.5;
const SLIDE_MS = 220;
const screenWidth = () => Dimensions.get("window").width;

export default function Blogs() {
  const [sources, setSources] = useState<Source[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const selectedRef = useRef(selected);
  const [gridOpen, setGridOpen] = useState(false);
  const [slide] = useState(() => new Animated.Value(0));
  // The grid's offset follows the finger while dragging; settle finishes the move from wherever it was let go.
  const settle = (open: boolean) =>
    Animated.timing(slide, {
      toValue: open ? 0 : -screenWidth(),
      duration: SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => !open && setGridOpen(false));
  const showGrid = (open: boolean) => {
    if (open) {
      slide.setValue(-screenWidth());
      setGridOpen(true);
    }
    settle(open);
  };
  const [openSwipe] = useState(() => {
    const release = (_: unknown, { dx, vx }: PanResponderGestureState) => settle(dx > screenWidth() * SNAP_SHARE || vx > FLICK);
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) => gesture.dx > 0 && sideways(gesture),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        slide.setValue(-screenWidth());
        setGridOpen(true);
      },
      onPanResponderMove: (_, { dx }) => slide.setValue(Math.min(0, -screenWidth() + Math.max(0, dx))),
      onPanResponderRelease: release,
      onPanResponderTerminate: release,
    });
  });
  const [closeSwipe] = useState(() => {
    const release = (_: unknown, { dx, vx }: PanResponderGestureState) => settle(!(-dx > screenWidth() * SNAP_SHARE || vx < -FLICK));
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) => gesture.dx < 0 && sideways(gesture),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, { dx }) => slide.setValue(Math.max(-screenWidth(), Math.min(0, dx))),
      onPanResponderRelease: release,
      onPanResponderTerminate: release,
    });
  });

  useEffect(() => {
    fetchSources()
      .then(setSources)
      .catch((e: Error) => setError(e.message));
  }, []);

  const load = useCallback(() => {
    selectedRef.current = selected;
    fetchPosts(selected, null)
      .then((page) => {
        if (selectedRef.current !== selected) return;
        setPosts(page.items);
        setNext(page.next);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [selected]);

  useEffect(load, [load]);

  const show = (handle: string | null) => {
    if (handle === selected) return;
    setPosts([]);
    setLoading(true);
    setError(null);
    setSelected(handle);
  };

  const loadMore = () => {
    if (!next || loading) return;
    const view = selected;
    setLoading(true);
    fetchPosts(selected, next)
      .then((page) => {
        if (selectedRef.current !== view) return;
        setPosts((shown) => [...shown, ...page.items]);
        setNext(page.next);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  const sourcesByHandle = useMemo(() => new Map(sources.map((s) => [s.handle, s])), [sources]);
  const source = selected ? sourcesByHandle.get(selected) : undefined;

  return (
    <View style={styles.screen}>
      <View style={styles.body} {...openSwipe.panHandlers}>
        <Rail sources={sources} selected={selected} onSelect={show} />
        <View style={styles.panel}>
          {source ? (
            <View style={styles.header}>
              <Text style={styles.title} numberOfLines={1}>
                {source.name}
                {source.verified ? "  ✓" : ""}
              </Text>
              {source.description ? (
                <Text style={styles.description} numberOfLines={2}>
                  {source.description}
                </Text>
              ) : null}
            </View>
          ) : null}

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
            ListEmptyComponent={loading ? undefined : <Text style={styles.empty}>No posts yet.</Text>}
            ListFooterComponent={
              loading && posts.length > 0 ? <ActivityIndicator color={colors.muted} style={styles.spinner} /> : undefined
            }
            renderItem={({ item }) => <PostRow post={item} source={source ? undefined : sourcesByHandle.get(item.source)} />}
          />
        </View>
      </View>
      {gridOpen ? (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: slide }] }]} {...closeSwipe.panHandlers}>
          <SourceGrid
            sources={sources}
            selected={selected}
            onSelect={(handle) => {
              show(handle);
              showGrid(false);
            }}
            onClose={() => showGrid(false)}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.rail },
  body: { flex: 1, flexDirection: "row" },
  panel: { flex: 1, backgroundColor: colors.panel },
  header: { padding: 12, gap: 6, borderBottomWidth: 1, borderBottomColor: colors.rail },
  title: { fontSize: 17, fontWeight: "700", color: colors.bright },
  description: { fontSize: 12, color: colors.muted },
  error: { margin: 12, color: colors.danger },
  empty: { margin: 16, color: colors.muted },
  spinner: { margin: 16 },
});
