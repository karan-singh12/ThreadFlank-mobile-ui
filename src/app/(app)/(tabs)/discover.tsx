import * as Clipboard from "expo-clipboard";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Bookmark, CheckCircle2, ExternalLink, Search, SearchX, Share2, ShieldCheck, Shirt, ShoppingBag, X } from "lucide-react-native";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Linking, RefreshControl, ScrollView, Share, StyleSheet, TextInput, useWindowDimensions, View, type NativeScrollEvent, type ScrollViewInstance, type NativeSyntheticEvent } from "react-native";
import { Pressable } from "@/components/ui/Pressable";
import { Screen } from "@/components/layout/Screen";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Photo } from "@/components/ui/Photo";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton, SkeletonLines } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import type { BiddingWinnerBrand, BrandDetail, ShelfOutfit } from "@/data/discover-shelves";
import { AppHeader } from "@/features/app/AppHeader";
import { useAuth } from "@/features/auth/AuthProvider";
import { BrandBanner, BrandLogo } from "@/features/brands/BrandVisuals";
import { discoverApi } from "@/features/discover/api";
import { useDynamicDiscover } from "@/features/discover/dynamicData";
import { buildShelves, type Shelf } from "@/features/discover/shelves";
import { WEB_ORIGIN } from "@/lib/api/config";
import { colors, fonts, GUTTER, radius, TAB_BAR_HEIGHT } from "@/theme";

// Same page as the web's Discover (User-Panel/src/features/discover/DiscoverView.tsx): brands and
// shopping in one long page. Search, top brands, the three brands in the spotlight, up to twenty
// categorised rows, then every outfit in a grid. No page title.
const copy = {
  search: "Search outfits, brands",
  clearSearch: "Clear search",
  all: "All",
  sponsored: "Sponsored",
  featured: "Featured",
  visitStore: "Visit store",
  brands: "Top brands",
  allBrands: "All brands",
  spotlight: "Brands in the spotlight",
  allLooks: "All outfits",
  save: "Save look",
  saved: "Saved",
  seeAll: "See all",
  priceUnknown: "Price at store",
  noLooksTitle: "No looks yet",
  noLooksBody: "Brands are still adding their first looks. Check back soon.",
  emptyTitle: "Nothing matches that yet",
  emptyBody: "Try another word, or clear the filters to see every look.",
  clearFilters: "Clear filters",
};

/** How many brands the spotlight shows. */
const SPOTLIGHT = 3;
/** The grid renders this many more cards each time the end comes near. */
const PAGE = 24;
const GAP = 12;

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const slugOf = (s: string) => s.trim().toLowerCase();
const drape = (o: ShelfOutfit) => router.push({ pathname: "/drape", params: { image: o.imageUrl, title: o.title.slice(0, 50), brand: o.brandName, category: o.category || "" } });
const openBrand = (slug: string) => router.push({ pathname: "/brand/[slug]", params: { slug } });

export default function DiscoverScreen() {
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const { loading, biddingWinners, promotedIsAuction, brandsDirectory, outfits, showcase, refetch } = useDynamicDiscover(token);
  const { data: mostDraped = [] } = useQuery({ queryKey: ["rankings", "draped", 7], queryFn: () => discoverApi.mostDraped(7, 16), staleTime: 5 * 60_000 });
  const queryClient = useQueryClient();
  const refresh = () => {
    refetch();
    void queryClient.invalidateQueries({ queryKey: ["rankings"] });
  };

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [visible, setVisible] = useState(PAGE);
  const [selectedOutfit, setSelectedOutfit] = useState<ShelfOutfit | null>(null);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const offsets = useRef(new Map<string, number>());
  const scrollToKey = (key: string) => {
    const y = offsets.current.get(key);
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
  };
  const remember = (key: string) => (e: { nativeEvent: { layout: { y: number } } }) => offsets.current.set(key, e.nativeEvent.layout.y);

  const shelves = useMemo(() => buildShelves({ outfits, showcase, mostDraped }), [outfits, showcase, mostDraped]);

  // The grid's category chips: the categories outfits really have, most pieces first.
  const chips = useMemo(() => {
    const counts = new Map<string, { label: string; n: number }>();
    for (const o of outfits) {
      const id = slugOf(o.category || "");
      if (!id) continue;
      const cur = counts.get(id);
      counts.set(id, { label: cur?.label ?? o.category.trim().replace(/\b\w/g, (c) => c.toUpperCase()), n: (cur?.n ?? 0) + 1 });
    }
    return [{ id: "all", label: copy.all }, ...[...counts.entries()].sort((a, b) => b[1].n - a[1].n).map(([id, v]) => ({ id, label: v.label }))];
  }, [outfits]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return outfits.filter(
      (o) =>
        (category === "all" || slugOf(o.category || "") === category) &&
        (!q || o.title.toLowerCase().includes(q) || o.brandName.toLowerCase().includes(q) || (o.fabric ?? "").toLowerCase().includes(q))
    );
  }, [outfits, search, category]);

  const filtering = Boolean(search.trim()) || category !== "all";
  const cardWidth = Math.floor((width - GUTTER * 2 - GAP) / 2);

  const pickCategory = (id: string) => {
    setCategory(id);
    setVisible(PAGE);
  };
  const seeAllFor = (s: Shelf) => {
    if (!s.id.startsWith("cat-")) return undefined;
    const id = slugOf(s.title);
    if (!chips.some((c) => c.id === id)) return undefined;
    return () => {
      pickCategory(id);
      // The rows above hide while filtering, so the grid moves to just under the search.
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    };
  };

  // Render more of the grid as the end comes near.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    if (visible < shown.length && layoutMeasurement.height + contentOffset.y >= contentSize.height - 1200) setVisible((v) => v + PAGE);
  };

  return (
    <Screen header={<AppHeader />} scroll={false} padded={false} tabBar>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={onScroll}
        scrollEventThrottle={200}
        refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} tintColor={colors.accentBright} colors={[colors.accentBright]} progressBackgroundColor={colors.surface} />}
      >
        {/* Search only: no page title. */}
        <View style={styles.searchWrap}>
          <View style={styles.search}>
            <Search size={16} color={colors.muted} />
            <TextInput value={search} onChangeText={setSearch} placeholder={copy.search} placeholderTextColor={colors.muted} returnKeyType="search" style={styles.searchInput} accessibilityLabel="Search" />
            {search ? (
              <Pressable onPress={() => setSearch("")} hitSlop={8} accessibilityLabel={copy.clearSearch}>
                <X size={15} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {loading ? (
          <DiscoverSkeleton />
        ) : (
          <>
            {!filtering && (
              <>
                <BrandRow brands={brandsDirectory} />
                <BrandSpotlight brands={biddingWinners} details={brandsDirectory} sponsored={promotedIsAuction} />

                {shelves.length > 1 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.jump} accessibilityLabel="Jump to a category">
                    {shelves.map((s) => (
                      <Chip key={s.id} size="sm" label={s.title} onPress={() => scrollToKey(s.id)} />
                    ))}
                  </ScrollView>
                )}

                {shelves.map((s) => (
                  <View key={s.id} onLayout={remember(s.id)}>
                    <ShelfRow shelf={s} onOpen={setSelectedOutfit} onSeeAll={seeAllFor(s)} />
                  </View>
                ))}
              </>
            )}

            {/* Every outfit; category chips filter it. In the page flow, never sticky. */}
            <View style={[styles.grid, filtering && styles.gridFiltering]}>
              {!filtering && (
                <AppText variant="title" weight="medium" style={styles.pad}>
                  {copy.allLooks}
                </AppText>
              )}
              {chips.length > 1 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                  {chips.map((c) => (
                    <Chip key={c.id} size="sm" label={c.label} selected={category === c.id} onPress={() => pickCategory(c.id)} />
                  ))}
                </ScrollView>
              )}
              {shown.length === 0 ? (
                <EmptyState
                  icon={SearchX}
                  title={outfits.length === 0 ? copy.noLooksTitle : copy.emptyTitle}
                  description={outfits.length === 0 ? copy.noLooksBody : copy.emptyBody}
                  action={
                    outfits.length > 0 ? (
                      <Button
                        onPress={() => {
                          setSearch("");
                          pickCategory("all");
                        }}
                      >
                        {copy.clearFilters}
                      </Button>
                    ) : undefined
                  }
                  style={styles.empty}
                />
              ) : (
                <View style={styles.cards}>
                  {shown.slice(0, visible).map((o) => (
                    <View key={o.id} style={{ width: cardWidth }}>
                      <ListingCard outfit={o} onOpen={() => setSelectedOutfit(o)} />
                    </View>
                  ))}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      <OutfitQuickSheet outfit={selectedOutfit} onClose={() => setSelectedOutfit(null)} />
    </Screen>
  );
}

/* ── Loading: the page in outline ── */
function DiscoverSkeleton() {
  return (
    <View style={styles.skeleton} accessibilityLabel="Loading Discover">
      <View style={[styles.skRings, styles.pad]}>
        {Array.from({ length: 5 }, (_, i) => (
          <View key={i} style={styles.skRing}>
            <Skeleton width={64} height={64} radius={32} />
            <Skeleton width={52} height={8} radius={4} />
          </View>
        ))}
      </View>
      <View style={styles.pad}>
        <Skeleton height={340} radius={22} />
      </View>
      {[0, 1].map((shelf) => (
        <View key={shelf} style={styles.skShelf}>
          <View style={[styles.pad, styles.skShelfHead]}>
            <Skeleton width="55%" height={20} radius={7} />
            <Skeleton width="40%" height={10} radius={5} />
          </View>
          <View style={styles.skCards}>
            {[0, 1, 2].map((c) => (
              <View key={c} style={styles.skCard}>
                <Skeleton width={150} height={200} radius={12} />
                <SkeletonLines lines={2} height={10} gap={6} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function SectionHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionHead}>
      <View style={styles.flexShrink}>
        <AppText variant="title" weight="medium" numberOfLines={1}>
          {title}
        </AppText>
        {sub ? (
          <AppText variant="xs" color={colors.muted} numberOfLines={1}>
            {sub}
          </AppText>
        ) : null}
      </View>
      {action}
    </View>
  );
}

function SeeAll({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={styles.row} accessibilityRole="link">
      <AppText variant="sm" color={colors.accentBright}>
        {label}
      </AppText>
      <ArrowRight size={14} color={colors.accentBright} />
    </Pressable>
  );
}

/* ── Every brand as a round logo with the story ring, the first thing on the page ── */
function BrandRow({ brands }: { brands: BrandDetail[] }) {
  if (brands.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionHead title={copy.brands} action={<SeeAll label={copy.allBrands} onPress={() => router.push("/brands")} />} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.ringTrack}>
        {brands.map((brand) => (
          <Pressable key={brand.id} onPress={() => openBrand(brand.slug)} accessibilityLabel={brand.name} style={styles.ringItem}>
            <LinearGradient colors={["#6645eb", "#d61fff", "#f6c453", "#6645eb"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.ring}>
              <View style={styles.ringInner}>
                <BrandLogo src={brand.logo} name={brand.name} size={58} />
              </View>
            </LinearGradient>
            <AppText variant="micro" color={colors.subtle} numberOfLines={1} align="center" style={styles.full}>
              {brand.name}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/**
 * The top three brands as lookbook covers with their logo, line and three pieces. Discover bid
 * winners carry a gold rank and a Sponsored tag; with no auction closed yet, real brands are featured
 * without either.
 */
function BrandSpotlight({ brands, details, sponsored }: { brands: BiddingWinnerBrand[]; details: BrandDetail[]; sponsored: boolean }) {
  const { width } = useWindowDimensions();
  const top = brands.slice(0, SPOTLIGHT);
  if (top.length === 0) return null;
  const cardWidth = Math.min(340, Math.round(width * 0.78));
  return (
    <View style={styles.section}>
      <SectionHead title={copy.spotlight} sub={sponsored ? copy.sponsored : copy.featured} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={cardWidth + 14} decelerationRate="fast" contentContainerStyle={styles.spotTrack}>
        {top.map((b) => {
          const detail = details.find((d) => d.id === b.id);
          const pieces = (detail?.catalog ?? []).filter((p) => p.images[0]).slice(0, 3);
          return (
            <Pressable
              key={b.id}
              onPress={() => openBrand(b.slug)}
              accessibilityLabel={sponsored ? `${b.name}, sponsored, number ${b.rank}` : b.name}
              style={[styles.spot, { width: cardWidth }, sponsored ? styles.spotSponsored : null]}
            >
              <BrandBanner src={b.banner || b.heroOutfit.imageUrl} accent={detail?.themeAccent ?? "#6645eb"} />
              <LinearGradient colors={["rgba(0,0,0,0.45)", "transparent", "transparent", "rgba(0,0,0,0.72)", "rgba(0,0,0,0.95)"]} locations={[0, 0.26, 0.42, 0.68, 1]} style={StyleSheet.absoluteFill} />
              <View style={styles.spotTop}>
                <View style={styles.spotLogo}>
                  <BrandLogo src={b.logo} name={b.name} size={44} />
                </View>
                {sponsored && (
                  <View style={styles.spotRankCol}>
                    <AppText style={styles.spotRank}>{String(b.rank).padStart(2, "0")}</AppText>
                    <View style={styles.spotTag}>
                      <AppText variant="micro" weight="medium" color="#f6c453">
                        {copy.sponsored.toUpperCase()}
                      </AppText>
                    </View>
                  </View>
                )}
              </View>
              <View style={styles.spotBottom}>
                <AppText variant="h3" color="#fff" numberOfLines={1}>
                  {b.name}
                </AppText>
                {b.tagline ? (
                  <AppText variant="xs" color="rgba(255,255,255,0.8)" numberOfLines={2}>
                    {b.tagline}
                  </AppText>
                ) : null}
                <View style={styles.spotFoot}>
                  <View style={styles.row}>
                    {pieces.map((p, i) => (
                      <View key={p.id} style={[styles.spotPiece, i > 0 && styles.spotPieceOverlap]}>
                        <Photo src={p.images[0]} alt="" style={StyleSheet.absoluteFill} />
                      </View>
                    ))}
                  </View>
                  <View style={styles.spotVisit}>
                    <AppText variant="sm" weight="medium" color="#fff">
                      {copy.visitStore}
                    </AppText>
                    <ArrowRight size={14} color="#fff" />
                  </View>
                </View>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/* ── One categorised row of listings ── */
function ShelfRow({ shelf, onOpen, onSeeAll }: { shelf: Shelf; onOpen: (o: ShelfOutfit) => void; onSeeAll?: () => void }) {
  return (
    <View style={styles.section}>
      <SectionHead title={shelf.title} sub={shelf.sub} action={onSeeAll ? <SeeAll label={copy.seeAll} onPress={onSeeAll} /> : undefined} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={150 + GAP} decelerationRate="fast" contentContainerStyle={styles.track}>
        {shelf.items.map((o) => (
          <View key={o.id} style={styles.shelfCard}>
            <ListingCard outfit={o} onOpen={() => onOpen(o)} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/* ── The one outfit card, a plain product listing: photo with Save, brand, name, price. Tap opens the quick view. ── */
function ListingCard({ outfit, onOpen }: { outfit: ShelfOutfit; onOpen: () => void }) {
  const { token } = useAuth();
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const toggleSave = async () => {
    if (!token || saving) return;
    setSaving(true);
    setSaved((v) => !v);
    try {
      const res = await discoverApi.toggleSave(token, outfit.id);
      if (res) setSaved(res.saved);
    } catch {
      setSaved((v) => !v);
    } finally {
      setSaving(false);
    }
  };

  const off = outfit.originalPrice && outfit.originalPrice > outfit.price ? Math.round((1 - outfit.price / outfit.originalPrice) * 100) : 0;

  return (
    <View>
      <Pressable onPress={onOpen} accessibilityLabel={`Open ${outfit.title}`} style={styles.cardImage}>
        <Photo src={outfit.imageUrl} alt={`${outfit.title} by ${outfit.brandName}`} style={StyleSheet.absoluteFill} />
        {off > 0 && (
          <View style={styles.off}>
            <AppText variant="micro" weight="medium" color="#fff">
              {off}% off
            </AppText>
          </View>
        )}
        <Pressable onPress={toggleSave} hitSlop={6} accessibilityRole="button" accessibilityState={{ selected: saved }} accessibilityLabel={`${saved ? copy.saved : copy.save}: ${outfit.title}`} style={styles.save}>
          <Bookmark size={16} color={saved ? "#ff4f8b" : "#fff"} fill={saved ? "#ff4f8b" : "transparent"} strokeWidth={1.75} />
        </Pressable>
      </Pressable>
      <Pressable onPress={onOpen} accessible={false} style={styles.cardBody}>
        <View style={styles.row}>
          <AppText variant="xs" weight="medium" numberOfLines={1} style={styles.flexShrink}>
            {outfit.brandName}
          </AppText>
          {outfit.isVerified && <ShieldCheck size={12} color={colors.accentBright} accessibilityLabel="Verified brand" />}
        </View>
        <AppText variant="xs" color={colors.subtle} numberOfLines={1}>
          {outfit.title}
        </AppText>
        <View style={styles.priceRow}>
          {outfit.price > 0 ? (
            <AppText variant="sm" weight="medium">
              {rupees(outfit.price)}
            </AppText>
          ) : (
            <AppText variant="xs" color={colors.muted}>
              {copy.priceUnknown}
            </AppText>
          )}
          {off > 0 && (
            <AppText variant="xs" color={colors.muted} style={styles.strike}>
              {rupees(outfit.originalPrice!)}
            </AppText>
          )}
        </View>
      </Pressable>
    </View>
  );
}

/* ── Quick view, as the web's OutfitQuickModal ── */
function OutfitQuickSheet({ outfit, onClose }: { outfit: ShelfOutfit | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  if (!outfit) return null;
  const share = async () => {
    const url = outfit.brandSlug ? `${WEB_ORIGIN}/brands/${outfit.brandSlug}` : `${WEB_ORIGIN}/discover`;
    try {
      await Share.share({ title: `${outfit.title} — Threadflank`, message: `Check out ${outfit.title} by ${outfit.brandName} on Threadflank!\n${url}` });
    } catch {
      await Clipboard.setStringAsync(url).catch(() => undefined);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };
  return (
    <Sheet
      open
      onClose={onClose}
      maxHeight={0.92}
      footer={
        <View style={styles.row}>
          <Button
            icon={Shirt}
            fullWidth
            style={styles.flex}
            onPress={() => {
              onClose();
              drape(outfit);
            }}
          >
            Drape on My Twin
          </Button>
          {outfit.buyUrl ? (
            <Button variant="glass" icon={ShoppingBag} iconRight={ExternalLink} onPress={() => void Linking.openURL(outfit.buyUrl)}>
              Buy
            </Button>
          ) : null}
        </View>
      }
    >
      <View style={styles.qvImage}>
        <Photo src={outfit.imageUrl} alt={outfit.title} style={StyleSheet.absoluteFill} />
        {outfit.rank ? (
          <View style={styles.qvRank}>
            <AppText variant="micro" weight="semibold">
              Rank #{outfit.rank}
            </AppText>
          </View>
        ) : null}
        <View style={styles.qvBottom}>
          <View style={styles.qvPill}>
            <CheckCircle2 size={12} color="#34d399" />
            <AppText variant="micro" weight="medium" color="#34d399">
              Drape Ready
            </AppText>
          </View>
          {outfit.likesCount > 0 ? (
            <View style={styles.qvPill}>
              <AppText variant="micro" color="rgba(255,255,255,0.8)">
                {outfit.likesCount.toLocaleString()} {outfit.likesCount === 1 ? "like" : "likes"}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.qvBrand}>
        <View style={styles.row}>
          <BrandLogo src={outfit.brandLogo} name={outfit.brandName} size={32} />
          <AppText variant="xs" weight="semibold">
            {outfit.brandName}
          </AppText>
          {outfit.isVerified && <ShieldCheck size={14} color={colors.accentBright} />}
        </View>
        <Pressable onPress={share} accessibilityLabel="Share" style={styles.round}>
          <Share2 size={14} color={colors.subtle} />
        </Pressable>
      </View>

      <View style={styles.qvTitle}>
        <AppText variant="title" weight="semibold">
          {outfit.title}
        </AppText>
        <AppText variant="h3" weight="bold">
          {outfit.price > 0 ? rupees(outfit.price) : copy.priceUnknown}
        </AppText>
      </View>

      {outfit.fabric || outfit.occasion ? (
        <View style={styles.row}>
          {outfit.fabric ? (
            <View style={styles.spec}>
              <AppText variant="micro" weight="semibold" color={colors.subtle}>
                FABRIC
              </AppText>
              <AppText variant="xs" weight="medium">
                {outfit.fabric}
              </AppText>
            </View>
          ) : null}
          {outfit.occasion ? (
            <View style={styles.spec}>
              <AppText variant="micro" weight="semibold" color={colors.subtle}>
                OCCASION
              </AppText>
              <AppText variant="xs" weight="medium">
                {outfit.occasion}
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}

      {copied ? (
        <AppText variant="xs" color="#34d399" align="center">
          Link copied to clipboard
        </AppText>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  full: { width: "100%" },
  pad: { paddingHorizontal: GUTTER },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  scroll: { paddingBottom: TAB_BAR_HEIGHT + 48 },
  searchWrap: { paddingHorizontal: GUTTER, paddingTop: 12 },
  search: { height: 48, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", backgroundColor: "rgba(255,255,255,0.04)", paddingHorizontal: 16 },
  searchInput: { flex: 1, color: colors.ink, fontFamily: fonts.regular, fontSize: 14 },
  skeleton: { paddingTop: 24, gap: 26, overflow: "hidden" },
  skRings: { flexDirection: "row", gap: 16, overflow: "hidden" },
  skRing: { alignItems: "center", gap: 8 },
  skShelf: { gap: 14 },
  skShelfHead: { gap: 8 },
  skCards: { flexDirection: "row", gap: GAP, paddingLeft: GUTTER, overflow: "hidden" },
  skCard: { width: 150, gap: 10 },
  section: { marginTop: 30 },
  sectionHead: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12, paddingHorizontal: GUTTER, marginBottom: 12 },
  ringTrack: { gap: 16, paddingHorizontal: GUTTER },
  ringItem: { width: 72, alignItems: "center", gap: 8 },
  ring: { borderRadius: 40, padding: 2 },
  ringInner: { borderRadius: 34, borderWidth: 3, borderColor: colors.canvas, overflow: "hidden" },
  spotTrack: { gap: 14, paddingHorizontal: GUTTER, paddingBottom: 4 },
  spot: { aspectRatio: 4 / 5, borderRadius: 22, overflow: "hidden", backgroundColor: "#000", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" },
  spotSponsored: { borderColor: "rgba(246,196,83,0.45)" },
  spotTop: { position: "absolute", left: 16, right: 16, top: 16, flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  spotLogo: { borderRadius: 24, borderWidth: 2, borderColor: "rgba(255,255,255,0.8)", overflow: "hidden" },
  spotRankCol: { alignItems: "flex-end", gap: 4 },
  spotRank: { fontFamily: fonts.medium, fontSize: 36, lineHeight: 38, letterSpacing: -2, color: "#f6c453", textShadowColor: "rgba(0,0,0,0.8)", textShadowRadius: 12 },
  spotTag: { borderRadius: radius.pill, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", backgroundColor: "rgba(0,0,0,0.45)", paddingHorizontal: 10, paddingVertical: 4 },
  spotBottom: { position: "absolute", left: 16, right: 16, bottom: 16, gap: 4 },
  spotFoot: { marginTop: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  spotPiece: { width: 40, height: 48, borderRadius: 8, overflow: "hidden", backgroundColor: "#000", borderWidth: 2, borderColor: "rgba(0,0,0,0.7)" },
  spotPieceOverlap: { marginLeft: -14 },
  spotVisit: { height: 40, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.15)", paddingHorizontal: 16 },
  jump: { gap: 8, paddingHorizontal: GUTTER, marginTop: 30 },
  track: { gap: GAP, paddingHorizontal: GUTTER, paddingBottom: 4 },
  shelfCard: { width: 150 },
  grid: { marginTop: 36, gap: 14 },
  gridFiltering: { marginTop: 16 },
  chips: { gap: 8, paddingHorizontal: GUTTER },
  cards: { flexDirection: "row", flexWrap: "wrap", columnGap: GAP, rowGap: 22, paddingHorizontal: GUTTER },
  empty: { marginHorizontal: GUTTER, marginTop: 8 },
  cardImage: { aspectRatio: 3 / 4, borderRadius: radius.md, overflow: "hidden", backgroundColor: "#0b0c22" },
  off: { position: "absolute", left: 8, top: 8, borderRadius: radius.pill, backgroundColor: "#e0463f", paddingHorizontal: 8, paddingVertical: 2 },
  save: { position: "absolute", right: 8, top: 8, width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.4)" },
  cardBody: { paddingHorizontal: 2, paddingTop: 8, gap: 1 },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 3 },
  strike: { textDecorationLine: "line-through" },
  qvImage: { aspectRatio: 3 / 4, borderRadius: radius.card, overflow: "hidden", backgroundColor: "rgba(0,0,0,0.6)" },
  qvRank: { position: "absolute", left: 12, top: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", backgroundColor: "rgba(0,0,0,0.8)", paddingHorizontal: 10, paddingVertical: 3 },
  qvBottom: { position: "absolute", left: 12, right: 12, bottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  qvPill: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", backgroundColor: "rgba(0,0,0,0.75)", paddingHorizontal: 10, paddingVertical: 4 },
  qvBrand: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.1)" },
  round: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", backgroundColor: "rgba(255,255,255,0.05)", alignItems: "center", justifyContent: "center" },
  qvTitle: { gap: 6 },
  spec: { flex: 1, gap: 2, borderRadius: radius.md, borderWidth: 1, borderColor: "rgba(255,255,255,0.05)", backgroundColor: "rgba(255,255,255,0.03)", padding: 10 },
});
