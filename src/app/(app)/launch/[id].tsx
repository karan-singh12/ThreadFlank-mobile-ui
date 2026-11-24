import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { Bell, BellRing, Rocket } from "lucide-react-native";
import { useEffect, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen } from "@/components/layout/Screen";
import { StackHeader } from "@/components/layout/StackHeader";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/Pressable";
import { Skeleton, SkeletonGrid } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { useAuth } from "@/features/auth/AuthProvider";
import { BrandBanner, BrandLogo, brandAccent } from "@/features/brands/BrandVisuals";
import { PieceTile } from "@/features/brands/PieceTile";
import { discoverApi, type ApiLaunchPage } from "@/features/discover/api";
import { ApiError, errorMessage } from "@/lib/api/client";
import { assetUrl } from "@/lib/api/config";
import { colors, GUTTER, radius } from "@/theme";

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86_400), h: Math.floor((s % 86_400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

/** Ticks once a second while `active`. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

/** The muted teaser loop behind the countdown. */
function Teaser({ src }: { src: string }) {
  const player = useVideoPlayer(assetUrl(src), (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  return <VideoView player={player} contentFit="cover" nativeControls={false} style={[StyleSheet.absoluteFill, styles.dim]} accessible={false} />;
}

/** A launch page (the web's /launch/[dropId]): countdown and waitlist before launch, the collection after. */
export default function LaunchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const key = ["launch", id, token];
  const query = useQuery({ queryKey: key, queryFn: () => discoverApi.launch(id, token), enabled: Boolean(id) });
  const data = query.data;

  const launchAt = data ? new Date(data.drop.launchDate).getTime() : 0;
  const counting = Boolean(data && !data.drop.launched);
  const now = useNow(counting);
  // The moment the countdown ends, load the collection. Keyed on "due" rather than the ticking clock,
  // so the one-off timer isn't cleared and restarted every second.
  const due = counting && launchAt > 0 && now >= launchAt;
  const { refetch } = query;
  useEffect(() => {
    if (!due) return;
    const t = setTimeout(() => void refetch(), 1500);
    return () => clearTimeout(t);
  }, [due, refetch]);

  if (query.isLoading) {
    return (
      <Screen header={<StackHeader title="Launch" />}>
        <View style={styles.loading}>
          <Skeleton height={420} radius={24} />
          <SkeletonGrid count={2} />
        </View>
      </Screen>
    );
  }
  if (!data) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <Screen header={<StackHeader title="Launch" />}>
        {notFound ? (
          <EmptyState icon={Rocket} title="We couldn't find that launch" action={<Button onPress={() => router.replace("/brands")}>See all brands</Button>} />
        ) : (
          <ErrorState message={errorMessage(query.error, "We couldn't load this launch.")} onRetry={() => query.refetch()} />
        )}
      </Screen>
    );
  }

  const setData = (next: ApiLaunchPage) => queryClient.setQueryData(key, next);
  return <Launch data={data} now={now} launchAt={launchAt} onChange={setData} onRefresh={() => query.refetch()} refreshing={query.isRefetching} />;
}

function Launch({ data, now, launchAt, onChange, onRefresh, refreshing }: { data: ApiLaunchPage; now: number; launchAt: number; onChange: (d: ApiLaunchPage) => void; onRefresh: () => void; refreshing: boolean }) {
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const { drop, brand, pieces } = data;
  const accent = brandAccent(brand.themeAccent);
  const left = parts(launchAt - now);

  const toggleWaitlist = async () => {
    if (!token) return router.push("/login");
    setBusy(true);
    try {
      const r = drop.joined ? await discoverApi.leaveWaitlist(token, drop.id) : await discoverApi.joinWaitlist(token, drop.id);
      onChange({ ...data, drop: { ...drop, joined: r.joined, waitlistCount: r.waitlistCount } });
    } catch {
      /* the button stays as it was */
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={styles.headerWrap}>
      <View style={styles.hero}>
        {drop.teaserUrl ? <Teaser src={drop.teaserUrl} /> : <BrandBanner src={drop.bannerUrl} accent={accent} dim={0.6} />}
        <LinearGradient colors={["transparent", "rgba(7,9,25,0.4)", "#070919"]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
        <View style={styles.heroBody}>
          <Pressable onPress={() => router.push({ pathname: "/brand/[slug]", params: { slug: brand.slug } })} style={styles.brandLine} accessibilityRole="link">
            <BrandLogo src={brand.logo} name={brand.name} size={36} ring="rgba(255,255,255,0.3)" />
            <AppText variant="sm" color="rgba(255,255,255,0.85)">
              {brand.name}
            </AppText>
          </Pressable>
          <View style={styles.gapSm}>
            <AppText variant="micro" color={accent}>
              {drop.collectionName.toUpperCase()}
            </AppText>
            <AppText variant="h2" weight="semibold">
              {drop.title}
            </AppText>
            {drop.description ? (
              <AppText variant="sm" color="rgba(255,255,255,0.75)">
                {drop.description}
              </AppText>
            ) : null}
          </View>
          {drop.launched ? (
            <View style={styles.livePill}>
              <View style={styles.liveDot} />
              <AppText variant="sm" color="#6ee7b7">
                Live now
              </AppText>
            </View>
          ) : (
            <View style={styles.gap}>
              <View style={styles.countdown} accessible accessibilityLabel={`Launches in ${left.d} days, ${left.h} hours, ${left.m} minutes`}>
                {(
                  [
                    ["d", "DAYS"],
                    ["h", "HRS"],
                    ["m", "MIN"],
                    ["s", "SEC"],
                  ] as const
                ).map(([k, label]) => (
                  <View key={k} style={styles.cell}>
                    <AppText variant="h3" weight="semibold" style={styles.tabular}>
                      {String(left[k]).padStart(2, "0")}
                    </AppText>
                    <AppText variant="micro" color="rgba(255,255,255,0.6)">
                      {label}
                    </AppText>
                  </View>
                ))}
              </View>
              <Button icon={drop.joined ? BellRing : Bell} loading={busy} onPress={() => void toggleWaitlist()} accessibilityLabel={drop.joined ? "You'll be told when it's live. Tap to leave the waitlist" : "Notify me when it launches"}>
                {drop.joined ? "You'll be told when it's live" : "Notify me"}
              </Button>
              <AppText variant="xs" color="rgba(255,255,255,0.7)">
                {drop.waitlistCount.toLocaleString("en-IN")} waiting
              </AppText>
            </View>
          )}
        </View>
      </View>
      {drop.launched ? (
        <AppText variant="title" style={styles.collectionTitle}>
          The collection
        </AppText>
      ) : null}
    </View>
  );

  return (
    <Screen header={<StackHeader title={drop.title} />} scroll={false} padded={false}>
      <FlatList
        data={drop.launched ? pieces : []}
        keyExtractor={(p) => p.id}
        numColumns={2}
        columnWrapperStyle={styles.row}
        renderItem={({ item }) => <PieceTile piece={item} brandSlug={brand.slug} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          drop.launched ? (
            <AppText variant="sm" color={colors.muted} style={styles.empty}>
              The pieces are on their way. Check the brand&apos;s store in a little while.
            </AppText>
          ) : undefined
        }
        refreshing={refreshing}
        onRefresh={onRefresh}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { gap: 20, paddingTop: 4 },
  list: { paddingHorizontal: GUTTER },
  row: { gap: 12, marginBottom: 12 },
  headerWrap: { gap: 20, paddingTop: 4, paddingBottom: 12 },
  hero: { minHeight: 440, borderRadius: 24, overflow: "hidden", justifyContent: "flex-end", backgroundColor: "#0b0c22" },
  dim: { opacity: 0.6 },
  heroBody: { padding: 18, gap: 18 },
  brandLine: { flexDirection: "row", alignItems: "center", gap: 10, alignSelf: "flex-start" },
  gap: { gap: 12 },
  gapSm: { gap: 4 },
  countdown: { flexDirection: "row", gap: 8 },
  cell: { width: 64, alignItems: "center", borderRadius: radius.card, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", backgroundColor: "rgba(0,0,0,0.55)", paddingVertical: 8 },
  tabular: { fontVariant: ["tabular-nums"] },
  livePill: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", borderRadius: radius.pill, backgroundColor: "rgba(0,0,0,0.6)", paddingHorizontal: 14, paddingVertical: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#6ee7b7" },
  collectionTitle: { marginTop: 8 },
  empty: { paddingVertical: 24 },
});
