import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { Megaphone } from "lucide-react-native";
import { useMemo, useState } from "react";
import { FlatList, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen } from "@/components/layout/Screen";
import { StackHeader } from "@/components/layout/StackHeader";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Skeleton, SkeletonGrid } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { useAuth } from "@/features/auth/AuthProvider";
import { BrandBanner } from "@/features/brands/BrandVisuals";
import { PieceTile } from "@/features/brands/PieceTile";
import { discoverApi } from "@/features/discover/api";
import { colors, GUTTER } from "@/theme";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** A platform campaign (the web's /campaigns/[slug]): every brand's entered pieces, filterable by brand. */
export default function CampaignScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const [brand, setBrand] = useState("");
  const query = useQuery({ queryKey: ["campaign", slug, token], queryFn: () => discoverApi.campaign(slug, token), enabled: Boolean(slug) });
  const data = query.data;
  const brands = useMemo(() => [...new Map((data?.pieces ?? []).map((p) => [p.brand.id, p.brand])).values()], [data]);

  if (query.isLoading) {
    return (
      <Screen header={<StackHeader title="Edit" />}>
        <View style={styles.loading}>
          <Skeleton height={220} radius={24} />
          <SkeletonGrid count={4} />
        </View>
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen header={<StackHeader title="Edit" />}>
        <EmptyState icon={Megaphone} title="This edit isn't running" action={<Button onPress={() => router.replace("/discover")}>Back to Discover</Button>} />
      </Screen>
    );
  }

  const { campaign } = data;
  const shown = brand ? data.pieces.filter((p) => p.brand.id === brand) : data.pieces;
  const header = (
    <View style={styles.headerWrap}>
      <View style={styles.hero}>
        <BrandBanner src={campaign.bannerUrl || data.pieces[0]?.images[0] || ""} accent={colors.accent} dim={0.65} />
        <LinearGradient colors={["transparent", "#070919"]} locations={[0.2, 1]} style={StyleSheet.absoluteFill} />
        <View style={styles.heroText}>
          <AppText variant="micro" color="rgba(255,255,255,0.7)">
            {(campaign.status === "live" ? `Until ${day(campaign.endsAt)}` : campaign.status === "upcoming" ? `From ${day(campaign.startsAt)}` : "Ended").toUpperCase()} · {campaign.brands} BRANDS
          </AppText>
          <AppText variant="h2" weight="semibold">
            {campaign.name}
          </AppText>
          {campaign.description ? (
            <AppText variant="sm" color="rgba(255,255,255,0.75)">
              {campaign.description}
            </AppText>
          ) : null}
        </View>
      </View>
      {brands.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityLabel="Filter by brand">
          {[{ id: "", name: "All brands" }, ...brands].map((b) => (
            <Chip key={b.id} size="sm" label={b.name} selected={brand === b.id} onPress={() => setBrand(b.id)} />
          ))}
        </ScrollView>
      )}
    </View>
  );

  return (
    <Screen header={<StackHeader title={campaign.name} />} scroll={false} padded={false}>
      <FlatList
        data={shown}
        keyExtractor={(p) => p.id}
        numColumns={2}
        columnWrapperStyle={styles.row}
        renderItem={({ item }) => <PieceTile piece={item} brandSlug={item.brand.slug} brandName={item.brand.name} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <AppText variant="sm" color={colors.muted} align="center" style={styles.empty}>
            Brands are still adding their pieces. Check back soon.
          </AppText>
        }
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 32 }]}
        refreshing={query.isRefetching}
        onRefresh={() => query.refetch()}
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { gap: 20, paddingTop: 4 },
  list: { paddingHorizontal: GUTTER },
  row: { gap: 12, marginBottom: 12 },
  headerWrap: { gap: 16, paddingTop: 4, paddingBottom: 16 },
  hero: { height: 240, borderRadius: 24, overflow: "hidden", justifyContent: "flex-end", backgroundColor: "#0b0c22" },
  heroText: { padding: 18, gap: 4 },
  chips: { gap: 8, paddingRight: 4 },
  empty: { paddingVertical: 32 },
});
