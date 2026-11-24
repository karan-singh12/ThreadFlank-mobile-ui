import { router } from "expo-router";
import { Shirt } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { AppText } from "@/components/ui/AppText";
import { Photo } from "@/components/ui/Photo";
import { Pressable } from "@/components/ui/Pressable";
import type { ApiStorePiece } from "@/features/discover/api";
import { colors, radius } from "@/theme";
import { stockBadge } from "./PieceDetails";
import { rupees } from "./StoreParts";

/** A piece in a campaign or launch grid; opens the brand's store (as the web cards link there). */
export function PieceTile({ piece, brandSlug, brandName }: { piece: ApiStorePiece; brandSlug: string; brandName?: string }) {
  const badge = stockBadge(piece);
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/brand/[slug]", params: { slug: brandSlug } })}
      accessibilityLabel={`${piece.title}${brandName ? ` by ${brandName}` : ""}, ${rupees(piece.price)}`}
      style={styles.card}
    >
      <View style={styles.image}>
        {piece.images[0] ? <Photo src={piece.images[0]} alt={piece.title} style={StyleSheet.absoluteFill} /> : <Shirt size={26} color={colors.subtle} />}
        {badge ? (
          <View style={styles.badge}>
            <AppText variant="micro" color="#f6c453">
              {badge}
            </AppText>
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        {brandName ? (
          <AppText variant="micro" color={colors.subtle} numberOfLines={1}>
            {brandName.toUpperCase()}
          </AppText>
        ) : null}
        <AppText variant="sm" numberOfLines={1}>
          {piece.title}
        </AppText>
        <AppText variant="sm" weight="semibold">
          {rupees(piece.price)}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // maxWidth keeps a lone last tile in a two-column list at half width.
  card: { flex: 1, maxWidth: "48.5%", borderRadius: radius.card, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.07)", backgroundColor: "#0e0f26" },
  image: { aspectRatio: 3 / 4, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.5)" },
  badge: { position: "absolute", left: 8, top: 8, borderRadius: 6, backgroundColor: "rgba(0,0,0,0.75)", paddingHorizontal: 7, paddingVertical: 2 },
  body: { padding: 10, gap: 2 },
});
