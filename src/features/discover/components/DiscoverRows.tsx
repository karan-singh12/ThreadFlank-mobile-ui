import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { CalendarClock, Shirt, Trophy } from "lucide-react-native";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { AppText } from "@/components/ui/AppText";
import { Photo } from "@/components/ui/Photo";
import { Pressable } from "@/components/ui/Pressable";
import { useAuth } from "@/features/auth/AuthProvider";
import { BrandBanner, BrandLogo } from "@/features/brands/BrandVisuals";
import { PollCard } from "@/features/brands/StoreCommunity";
import { discoverApi } from "@/features/discover/api";
import { colors, GUTTER, radius } from "@/theme";

// The phone versions of the web Discover rows: RankedRows, FollowingUpdates, LiveCampaigns and LatestLaunches.
// Each row hides itself when it has nothing to show.

const STALE = 5 * 60_000;
const openBrand = (slug: string) => router.push({ pathname: "/brand/[slug]", params: { slug } });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

function Row({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.section} accessibilityLabel={title}>
      <View style={styles.head}>
        {icon}
        <AppText variant="label" color={colors.subtle}>
          {title.toUpperCase()}
        </AppText>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.track}>
        {children}
      </ScrollView>
    </View>
  );
}

/**
 * Top brands of the month by what shoppers did: try-ons, saves, shares, click-outs and launches.
 * Earned only; paid placement has its own row, always labelled Sponsored.
 */
export function TopBrandsRow() {
  const { data = [] } = useQuery({ queryKey: ["rankings", "brands"], queryFn: () => discoverApi.rankedBrands(20), staleTime: STALE });
  if (data.length === 0) return null;
  return (
    <Row title="Top brands this month" icon={<Trophy size={13} color="#f6c453" />}>
      {data.map((t) => (
        <Pressable key={t.brand.id} onPress={() => openBrand(t.brand.slug)} accessibilityLabel={`${t.brand.name}, number ${t.rank} this month`} style={styles.ringItem}>
          <LinearGradient colors={["#f6c453", "#6645eb", "#1fc5db", "#f6c453"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.ring}>
            <View style={styles.ringInner}>
              <BrandLogo src={t.brand.logo} name={t.brand.name} size={58} />
            </View>
          </LinearGradient>
          <View style={styles.rankTag}>
            <AppText variant="micro" weight="semibold" color="#f6c453">
              #{t.rank}
            </AppText>
          </View>
          <AppText variant="micro" color={colors.subtle} numberOfLines={1} align="center" style={styles.ringName}>
            {t.brand.name}
          </AppText>
        </Pressable>
      ))}
    </Row>
  );
}

/** Updates and polls from the brands the shopper follows. */
export function FollowingUpdates() {
  const { token } = useAuth();
  const { data = [] } = useQuery({ queryKey: ["brand-updates", "following", token], queryFn: () => discoverApi.followingUpdates(token!), enabled: Boolean(token), staleTime: 60_000 });
  if (data.length === 0) return null;
  return (
    <Row title="From brands you follow">
      {data.map((u) => (
        <View key={u.id} style={styles.update}>
          <Pressable onPress={() => openBrand(u.brand.slug)} style={styles.brandLine} accessibilityRole="link">
            <BrandLogo src={u.brand.logo} name={u.brand.name} size={24} />
            <AppText variant="xs" color={colors.subtle} numberOfLines={1}>
              {u.brand.name}
            </AppText>
          </Pressable>
          <AppText variant="sm" numberOfLines={4}>
            {u.body}
          </AppText>
          {u.poll ? <PollCard update={u} /> : null}
        </View>
      ))}
    </Row>
  );
}

/** Threadflank campaigns running now (Diwali Edit, Wedding Season Edit…). */
export function LiveCampaigns() {
  const { data = [] } = useQuery({ queryKey: ["campaigns"], queryFn: () => discoverApi.campaigns(), staleTime: STALE });
  if (data.length === 0) return null;
  return (
    <Row title="Edits running now">
      {data.map((c) => (
        <Pressable key={c.id} onPress={() => router.push({ pathname: "/campaign/[slug]", params: { slug: c.slug } })} accessibilityLabel={`${c.name}, ${c.brands} brands`} style={styles.campaign}>
          <BrandBanner src={c.bannerUrl} accent={colors.accent} dim={0.65} />
          <LinearGradient colors={["transparent", "rgba(0,0,0,0.85)"]} locations={[0.3, 1]} style={StyleSheet.absoluteFill} />
          <View style={styles.overlayText}>
            <AppText variant="body" weight="semibold" numberOfLines={1}>
              {c.name}
            </AppText>
            <AppText variant="micro" color="rgba(255,255,255,0.7)">
              {c.brands} brands
            </AppText>
          </View>
        </Pressable>
      ))}
    </Row>
  );
}

/** Latest launches: newest first, then what's coming soonest. Each opens its launch page. */
export function LatestLaunches() {
  const { data } = useQuery({ queryKey: ["launches", "latest"], queryFn: () => discoverApi.latestLaunches(), staleTime: 60_000 });
  const cards = [...(data?.live ?? []).map((d) => ({ d, live: true })), ...(data?.upcoming ?? []).map((d) => ({ d, live: false }))];
  if (cards.length === 0) return null;
  return (
    <Row title="Latest launches">
      {cards.map(({ d, live }) => (
        <Pressable key={d.id} onPress={() => router.push({ pathname: "/launch/[id]", params: { id: d.id } })} accessibilityLabel={`${d.brand.name}: ${d.title}${live ? ", just launched" : `, launches ${day(d.launchDate)}`}`} style={styles.launch}>
          <View style={styles.launchArt}>
            <BrandBanner src={d.bannerUrl} accent={colors.accent} dim={0.75} />
            <View style={[styles.pill, live ? styles.livePill : styles.soonPill]}>
              {live ? null : <CalendarClock size={11} color="#fff" />}
              <AppText variant="micro" weight="medium" color={live ? "#6ee7b7" : "#fff"}>
                {live ? "Just launched" : day(d.launchDate)}
              </AppText>
            </View>
          </View>
          <View style={styles.launchBody}>
            <AppText variant="micro" color={colors.subtle} numberOfLines={1}>
              {d.brand.name.toUpperCase()}
            </AppText>
            <AppText variant="sm" numberOfLines={1}>
              {d.title}
            </AppText>
            {!live ? (
              <AppText variant="micro" color={colors.muted}>
                {d.waitlistCount.toLocaleString("en-IN")} waiting
              </AppText>
            ) : null}
          </View>
        </Pressable>
      ))}
    </Row>
  );
}

/** The pieces shoppers tried on most this week. */
export function MostDrapedRail() {
  const { data = [] } = useQuery({ queryKey: ["rankings", "draped", 7], queryFn: () => discoverApi.mostDraped(7, 16), staleTime: STALE });
  if (data.length === 0) return null;
  return (
    <Row title="Most tried on this week">
      {data.map(({ piece, brand, drapes }) => (
        <Pressable key={piece.id} onPress={() => openBrand(brand.slug)} accessibilityLabel={`${piece.title} by ${brand.name}, ${drapes} try-ons`} style={styles.draped}>
          <View style={styles.drapedArt}>
            {piece.images[0] ? <Photo src={piece.images[0]} alt={piece.title} style={StyleSheet.absoluteFill} /> : <Shirt size={24} color={colors.subtle} />}
            <LinearGradient colors={["transparent", "rgba(0,0,0,0.8)"]} locations={[0.5, 1]} style={StyleSheet.absoluteFill} />
            <AppText variant="micro" color="#fff" style={styles.drapes}>
              {drapes.toLocaleString("en-IN")} try-ons
            </AppText>
          </View>
          <AppText variant="xs" numberOfLines={1}>
            {piece.title}
          </AppText>
          <AppText variant="micro" color={colors.subtle} numberOfLines={1}>
            {brand.name}
          </AppText>
        </Pressable>
      ))}
    </Row>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24 },
  head: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: GUTTER, marginBottom: 12 },
  track: { gap: 12, paddingHorizontal: GUTTER },
  ringItem: { width: 76, alignItems: "center" },
  ring: { width: 68, height: 68, borderRadius: 34, padding: 2, alignItems: "center", justifyContent: "center" },
  ringInner: { width: 64, height: 64, borderRadius: 32, overflow: "hidden", borderWidth: 3, borderColor: colors.canvas, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  rankTag: { position: "absolute", top: 58, alignSelf: "center", borderRadius: radius.pill, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", backgroundColor: colors.canvas, paddingHorizontal: 6 },
  ringName: { marginTop: 10, width: "100%" },
  update: { width: 270, gap: 8, borderRadius: radius.card, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", backgroundColor: "#0e0f26", padding: 14 },
  brandLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  campaign: { width: 260, aspectRatio: 16 / 9, borderRadius: radius.card, overflow: "hidden", justifyContent: "flex-end" },
  overlayText: { padding: 12, gap: 2 },
  launch: { width: 240, borderRadius: radius.card, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", backgroundColor: "#0e0f26" },
  launchArt: { aspectRatio: 16 / 10, backgroundColor: "rgba(0,0,0,0.5)" },
  pill: { position: "absolute", left: 10, top: 10, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  livePill: { backgroundColor: "rgba(52,211,153,0.2)" },
  soonPill: { backgroundColor: "rgba(0,0,0,0.6)" },
  launchBody: { padding: 12, gap: 2 },
  draped: { width: 140, gap: 4 },
  drapedArt: { aspectRatio: 3 / 4, borderRadius: radius.card, overflow: "hidden", backgroundColor: "#0b0c22", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" },
  drapes: { position: "absolute", left: 8, bottom: 8 },
});
