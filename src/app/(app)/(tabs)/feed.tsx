import { router, useScrollToTop } from "expo-router";
import { Newspaper } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, View, type ListViewToken } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen } from "@/components/layout/Screen";
import { AppText } from "@/components/ui/AppText";
import { Chip } from "@/components/ui/Chip";
import { Skeleton, SkeletonLines } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { AppHeader } from "@/features/app/AppHeader";
import { useAuth } from "@/features/auth/AuthProvider";
import { discoverApi, type ApiBrandPost } from "@/features/discover/api";
import { BrandStories } from "@/features/discover/components/BrandStories";
import { PostCard } from "@/features/discover/components/PostCard";
import { StoryViewer } from "@/features/discover/components/StoryViewer";
import { useBrands, useStories } from "@/features/discover/hooks";
import { brandFromPost, mapApiPost } from "@/features/discover/model";
import { feedApi, type ApiFeedMedia } from "@/features/feed/api";
import { MediaPost } from "@/features/feed/MediaPost";
import { colors, GUTTER, TAB_BAR_HEIGHT } from "@/theme";

// The phone version of the web Feed (User-Panel/src/features/feed/FeedView.tsx): brand stories, then
// catalog posts mixed with brands' AI reels, motion clips and model shoots.

const POSTS_PAGE = 10;
const MEDIA_PAGE = 8;

const FILTERS = [
  { id: "all", label: "All" },
  { id: "videos", label: "Videos" },
  { id: "shoots", label: "Model shoots" },
  { id: "pieces", label: "New pieces" },
] as const;
type FilterId = (typeof FILTERS)[number]["id"];

type Entry = { key: string; type: "post"; post: ApiBrandPost } | { key: string; type: "media"; media: ApiFeedMedia };

/** Two catalog posts, then a reel or shoot, so the feed never runs long on one kind of post. */
function interleave(posts: ApiBrandPost[], media: ApiFeedMedia[]): Entry[] {
  const out: Entry[] = [];
  let p = 0;
  let m = 0;
  while (p < posts.length || m < media.length) {
    for (let k = 0; k < 2 && p < posts.length; k++, p++) out.push({ key: `p-${posts[p].id}`, type: "post", post: posts[p] });
    if (m < media.length) {
      out.push({ key: `m-${media[m].id}`, type: "media", media: media[m] });
      m++;
    }
  }
  return out;
}

export default function FeedScreen() {
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<Entry>>(null);
  useScrollToTop(listRef);
  const [filter, setFilter] = useState<FilterId>("all");

  const [posts, setPosts] = useState<ApiBrandPost[]>([]);
  const [postsMore, setPostsMore] = useState(true);
  const postsPage = useRef(0);
  const [media, setMedia] = useState<ApiFeedMedia[]>([]);
  const [mediaCursor, setMediaCursor] = useState<string | null>(null);
  const [mediaMore, setMediaMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reload, setReload] = useState(0);
  const busy = useRef(false);

  const brands = useBrands();
  const stories = useStories(brands.data ?? []);
  const storyBrands = useMemo(() => stories.brandsWithStories.filter((b) => b.hasStory), [stories.brandsWithStories]);
  const [viewing, setViewing] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const [p, m] = await Promise.all([discoverApi.listBrandPosts(token, { page: 1, limit: POSTS_PAGE }), feedApi.media({ limit: MEDIA_PAGE })]);
      if (!live) return;
      postsPage.current = 1;
      setPosts(p.posts);
      setPostsMore(p.posts.length === POSTS_PAGE);
      setMedia(m.items);
      setMediaCursor(m.nextCursor);
      setMediaMore(Boolean(m.nextCursor));
      setLoading(false);
    })();
    return () => {
      live = false;
    };
  }, [token, reload]);

  const wantPosts = filter === "all" || filter === "pieces";
  const wantMedia = filter !== "pieces";
  const hasMore = (wantPosts && postsMore) || (wantMedia && mediaMore);

  const loadMore = useCallback(async () => {
    if (busy.current || loading) return;
    const getPosts = wantPosts && postsMore;
    const getMedia = wantMedia && mediaMore;
    if (!getPosts && !getMedia) return;
    busy.current = true;
    setLoadingMore(true);
    try {
      const [p, m] = await Promise.all([
        getPosts ? discoverApi.listBrandPosts(token, { page: postsPage.current + 1, limit: POSTS_PAGE }) : null,
        getMedia ? feedApi.media({ before: mediaCursor, limit: MEDIA_PAGE }) : null,
      ]);
      if (p) {
        postsPage.current += 1;
        setPosts((list) => {
          const seen = new Set(list.map((x) => x.id));
          return [...list, ...p.posts.filter((x) => !seen.has(x.id))];
        });
        setPostsMore(p.posts.length === POSTS_PAGE);
      }
      if (m) {
        setMedia((list) => {
          const seen = new Set(list.map((x) => x.id));
          return [...list, ...m.items.filter((x) => !seen.has(x.id))];
        });
        setMediaCursor(m.nextCursor);
        setMediaMore(Boolean(m.nextCursor));
      }
    } finally {
      busy.current = false;
      setLoadingMore(false);
    }
  }, [loading, wantPosts, wantMedia, postsMore, mediaMore, token, mediaCursor]);

  const entries = useMemo<Entry[]>(() => {
    const asMedia = (list: ApiFeedMedia[]): Entry[] => list.map((m) => ({ key: `m-${m.id}`, type: "media", media: m }));
    if (filter === "pieces") return posts.map((post) => ({ key: `p-${post.id}`, type: "post", post }));
    if (filter === "videos") return asMedia(media.filter((m) => m.mediaType === "video"));
    if (filter === "shoots") return asMedia(media.filter((m) => m.kind === "shoot"));
    return interleave(posts, media);
  }, [filter, posts, media]);

  // The video most on screen plays; every other one is paused.
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const onViewable = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const first = viewableItems.map((v) => v.item as Entry | undefined).find((e) => e?.type === "media");
    setActiveKey(first?.key ?? null);
  }, []);

  const header = (
    <View style={styles.header}>
      {storyBrands.length > 0 && <BrandStories brands={storyBrands} selected="all" onSelect={() => undefined} onOpen={setViewing} />}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {FILTERS.map((f) => (
          <Chip key={f.id} size="sm" label={f.label} selected={filter === f.id} onPress={() => setFilter(f.id)} />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <Screen header={<AppHeader />} scroll={false} padded={false} tabBar>
      {loading ? (
        <View style={styles.skeleton} accessibilityLabel="Loading the feed">
          {[0, 1].map((i) => (
            <View key={i} style={styles.skPost}>
              <View style={styles.skHead}>
                <Skeleton width={36} height={36} radius={18} />
                <SkeletonLines lines={2} height={9} gap={6} style={styles.skLines} />
              </View>
              <Skeleton height={420} radius={0} />
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={entries}
          keyExtractor={(e) => e.key}
          ListHeaderComponent={header}
          renderItem={({ item }) =>
            item.type === "post" ? <PostCard post={mapApiPost(item.post)} brand={brandFromPost(item.post, item.post.brandId)} /> : <MediaPost item={item.media} active={activeKey === item.key} />
          }
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={1.5}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          windowSize={7}
          initialNumToRender={3}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: TAB_BAR_HEIGHT + insets.bottom + 24 }}
          refreshControl={
            <RefreshControl
              refreshing={false}
              onRefresh={() => {
                setReload((n) => n + 1);
                void stories.refetch();
              }}
              tintColor={colors.accentBright}
              colors={[colors.accentBright]}
              progressBackgroundColor={colors.surface}
            />
          }
          ListEmptyComponent={
            hasMore ? undefined : (
              <EmptyState icon={Newspaper} title="Nothing here yet" description={filter === "all" ? "Brands haven't posted yet. Check back soon." : "No posts of this kind yet. Try another tab."} style={styles.empty} />
            )
          }
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator color={colors.accentBright} style={styles.footer} />
            ) : !hasMore && entries.length > 0 ? (
              <AppText variant="xs" color={colors.muted} align="center" style={styles.footer}>
                You&apos;re all caught up
              </AppText>
            ) : undefined
          }
        />
      )}

      {viewing && stories.groups.length > 0 && (
        <StoryViewer
          groups={stories.groups}
          startBrandId={viewing}
          onClose={() => setViewing(null)}
          onSeen={stories.markSeen}
          onShowPosts={(brandId) => {
            const g = stories.groups.find((x) => x.brandId === brandId);
            setViewing(null);
            if (g) {
              router.push({ pathname: "/brand/[slug]", params: { slug: g.brand.slug } });
            }
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 4, paddingTop: 4, paddingBottom: 6 },
  chips: { gap: 8, paddingHorizontal: GUTTER, paddingVertical: 8 },
  skeleton: { gap: 20, paddingTop: 12, overflow: "hidden" },
  skPost: { gap: 10 },
  skHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: GUTTER },
  skLines: { flex: 1 },
  empty: { marginHorizontal: GUTTER, marginTop: 24 },
  footer: { paddingVertical: 24 },
});
