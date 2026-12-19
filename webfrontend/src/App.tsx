import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchPost, fetchPosts, fetchSources, fetchTopicPosts, fetchTopics, searchPosts, type Post, type Source, type Topic } from "./api";
import { parseRoute, routeHash, SUBMIT_ROUTE, type Route } from "./routes";
import NavBar from "./components/NavBar";
import ServerRail from "./components/ServerRail";
import PostList from "./components/PostList";
import PostView from "./components/PostView";
import TopicSidebar from "./components/TopicSidebar";
import TopicGrid from "./components/TopicGrid";
import TopicPosts from "./components/TopicPosts";
import SubmitDialog from "./components/SubmitDialog";

function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return hash;
}

const go = (hash: string) => {
  window.location.hash = hash;
};

export default function App() {
  const hash = useHash();
  const submitRoute = hash.match(SUBMIT_ROUTE);
  // The submit dialog opens over whatever page was showing before it.
  const [pageHash, setPageHash] = useState(submitRoute ? "#/blogs" : hash || "#/blogs");
  if (!submitRoute && (hash || "#/blogs") !== pageHash) setPageHash(hash || "#/blogs");
  const route: Route = parseRoute(pageHash);
  const { section, key, postId, query } = route;

  const [sources, setSources] = useState<Source[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [openedPost, setOpenedPost] = useState<Post | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef("");

  useEffect(() => {
    fetchSources()
      .then(setSources)
      .catch((e: Error) => setError(e.message));
    fetchTopics()
      .then(setTopics)
      .catch((e: Error) => setError(e.message));
  }, []);

  const listName = `${section}|${key}|${query}`;
  useEffect(() => {
    listRef.current = listName;
    if (section === "topics" && !key) return;
    const request = section === "topics" ? fetchTopicPosts(key!) : query ? searchPosts(query, key) : fetchPosts(key, null);
    request
      .then((page) => {
        if (listRef.current !== listName) return;
        setPosts(page.items);
        setNext(page.next);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => listRef.current === listName && setLoading(false));
  }, [listName, section, key, query]);

  const [shownList, setShownList] = useState(listName);
  if (shownList !== listName) {
    setShownList(listName);
    setPosts([]);
    setNext(null);
    setLoading(!(section === "topics" && !key));
  }

  const listed = posts.find((p) => p.id === postId);
  useEffect(() => {
    if (postId === null || listed) return;
    let current = true;
    fetchPost(postId)
      .then((p) => current && setOpenedPost(p))
      .catch((e: Error) => setError(e.message));
    return () => {
      current = false;
    };
  }, [postId, listed]);
  const post = postId === null ? null : (listed ?? (openedPost?.id === postId ? openedPost : null));

  const loadMore = useCallback(() => {
    if (!next || loading || section !== "blogs" || query) return;
    setLoading(true);
    fetchPosts(key, next)
      .then((page) => {
        if (listRef.current !== listName) return;
        setPosts((shown) => [...shown, ...page.items]);
        setNext(page.next);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [next, loading, section, query, key, listName]);

  const sourcesByHandle = useMemo(() => new Map(sources.map((s) => [s.handle, s])), [sources]);
  const openPost = (p: Post) => go(routeHash({ ...route, postId: p.id }));

  return (
    <div className="flex h-screen flex-col bg-[#313338] text-[#dbdee1]">
      <NavBar
        key={query}
        section={section}
        query={query}
        scope={section === "blogs" && key ? (sourcesByHandle.get(key)?.name ?? key) : null}
        onSearch={(q) => go(routeHash({ section: "blogs", key: section === "blogs" ? key : null, query: q }))}
      />
      <div className="flex min-h-0 flex-1">
        {section === "topics" ? (
          <TopicSidebar topics={topics} selected={key} />
        ) : (
          <ServerRail
            sources={sources}
            selected={query ? undefined : key}
            onSelect={(handle) => go(routeHash({ section: "blogs", key: handle }))}
          />
        )}
        {section === "topics" && !key ? (
          <TopicGrid topics={topics} sourcesByHandle={sourcesByHandle} />
        ) : (
          <>
            {section === "topics" ? (
              <TopicPosts
                topic={topics.find((t) => t.slug === key)}
                posts={posts}
                loading={loading}
                sourcesByHandle={sourcesByHandle}
                selectedId={postId ?? undefined}
                onSelect={openPost}
              />
            ) : (
              <PostList
                source={key ? (sourcesByHandle.get(key) ?? null) : null}
                posts={posts}
                loading={loading}
                query={query}
                onClearSearch={() => go(routeHash({ section: "blogs", key }))}
                hasMore={next !== null}
                onLoadMore={loadMore}
                sourcesByHandle={sourcesByHandle}
                selectedId={postId ?? undefined}
                onSelect={openPost}
              />
            )}
            <PostView post={post} sourcesByHandle={sourcesByHandle} onOpen={openPost} />
          </>
        )}
      </div>
      {submitRoute && (
        <SubmitDialog
          submissionId={submitRoute[1] ?? null}
          onCreated={(id) => window.location.replace(`#/submit/${id}`)}
          onClose={() => go(pageHash)}
        />
      )}
      {error && (
        <div className="fixed right-4 bottom-4 rounded-md bg-[#f23f43] px-4 py-2 text-sm text-white shadow-lg">
          Could not reach the API: {error}
        </div>
      )}
    </div>
  );
}
