import * as Clipboard from "expo-clipboard";
import { BadgePercent, Check, Copy, Timer } from "lucide-react-native";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { AppText } from "@/components/ui/AppText";
import { Pressable } from "@/components/ui/Pressable";
import { discoverApi, type ApiOffer } from "@/features/discover/api";
import { colors, radius } from "@/theme";

const OffersContext = createContext<ApiOffer[]>([]);

/** Loads the brand's running offers once for the whole store screen (web StoreOffers). */
export function OffersProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const [offers, setOffers] = useState<ApiOffer[]>([]);
  useEffect(() => {
    let live = true;
    discoverApi.brandOffers(slug).then((o) => live && setOffers(o));
    return () => {
      live = false;
    };
  }, [slug]);
  return <OffersContext.Provider value={offers}>{children}</OffersContext.Provider>;
}

/** The offer covering a piece: one naming the piece beats a whole-store one. */
export function useOfferFor(pieceId: string): ApiOffer | null {
  const offers = useContext(OffersContext);
  return useMemo(() => offers.find((o) => o.productIds.includes(pieceId)) ?? offers.find((o) => o.productIds.length === 0) ?? null, [offers, pieceId]);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "2d 4h" while there's time; "03:12:09" in the last day. */
export function timeLeft(endsAt: string, now: number) {
  const ms = Math.max(0, new Date(endsAt).getTime() - now);
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  if (d >= 1) return `${d}d ${h}h`;
  return `${pad(h)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

function Countdown({ endsAt }: { endsAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <AppText variant="xs" color="rgba(255,255,255,0.7)" style={styles.mono}>
      Ends in {timeLeft(endsAt, now)}
    </AppText>
  );
}

function CopyCode({ offer }: { offer: ApiOffer }) {
  const [copied, setCopied] = useState(false);
  if (!offer.code) return null;
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(offer.code!);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      void discoverApi.offerCopied(offer.id);
    } catch {
      // The code is still on screen to type.
    }
  };
  return (
    <Pressable onPress={() => void copy()} accessibilityRole="button" accessibilityLabel={copied ? `Copied ${offer.code}` : `Copy code ${offer.code}`} style={styles.code}>
      <AppText variant="sm" style={styles.mono}>
        {offer.code}
      </AppText>
      {copied ? <Check size={14} color="#4ade80" /> : <Copy size={14} color={colors.subtle} />}
    </Pressable>
  );
}

/** The store's running offers, under the hero. Hidden when there are none. */
export function OfferStrip({ accent }: { accent: string }) {
  const offers = useContext(OffersContext);
  if (offers.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail} accessibilityLabel="Offers">
      {offers.map((o) => (
        <View key={o.id} style={[styles.card, { borderColor: `${accent}73`, backgroundColor: `${accent}1f` }]}>
          <View style={styles.head}>
            <View style={styles.flex}>
              <View style={styles.row}>
                {o.kind === "FLASH_SALE" ? <Timer size={13} color="rgba(255,255,255,0.7)" /> : <BadgePercent size={13} color="rgba(255,255,255,0.7)" />}
                <AppText variant="micro" weight="medium" color="rgba(255,255,255,0.7)">
                  {o.kind === "FLASH_SALE" ? "FLASH SALE" : "OFFER"}
                </AppText>
              </View>
              <AppText variant="body" weight="medium" numberOfLines={1}>
                {o.title}
              </AppText>
            </View>
            <View style={[styles.label, { backgroundColor: accent }]}>
              <AppText variant="xs" weight="semibold" color="#fff">
                {o.label}
              </AppText>
            </View>
          </View>
          <View style={styles.foot}>
            <CopyCode offer={o} />
            <Countdown endsAt={o.endsAt} />
          </View>
          <AppText variant="micro" color={colors.subtle}>
            {o.productIds.length ? `On ${o.productIds.length} ${o.productIds.length === 1 ? "piece" : "pieces"}` : "On the whole store"}
            {o.code ? " · use the code at checkout on the brand’s site" : ""}
          </AppText>
        </View>
      ))}
    </ScrollView>
  );
}

/** Small pill on a piece card. */
export function OfferBadge({ pieceId, accent }: { pieceId: string; accent: string }) {
  const offer = useOfferFor(pieceId);
  if (!offer) return null;
  return (
    <View style={[styles.badge, { backgroundColor: accent }]}>
      <AppText variant="micro" weight="semibold" color="#fff">
        {offer.kind === "FLASH_SALE" && offer.label === "Flash sale" ? "Sale" : offer.label}
      </AppText>
    </View>
  );
}

/** The offer line in the quick view: label, code to copy, countdown. */
export function PieceOffer({ pieceId, accent }: { pieceId: string; accent: string }) {
  const offer = useOfferFor(pieceId);
  if (!offer) return null;
  return (
    <View style={styles.pieceOffer}>
      <View style={styles.row}>
        <View style={[styles.label, { backgroundColor: accent }]}>
          <AppText variant="xs" weight="semibold" color="#fff">
            {offer.label}
          </AppText>
        </View>
        <AppText variant="sm" numberOfLines={1} style={styles.flex}>
          {offer.title}
        </AppText>
      </View>
      <View style={styles.foot}>
        <CopyCode offer={offer} />
        <Countdown endsAt={offer.endsAt} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  rail: { gap: 12, paddingRight: 4 },
  card: { width: 290, gap: 12, borderRadius: radius.card, borderWidth: 1, padding: 14 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  label: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  foot: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  code: { flexDirection: "row", alignItems: "center", gap: 8, height: 36, borderRadius: 8, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.25)", backgroundColor: "rgba(0,0,0,0.3)", paddingHorizontal: 12 },
  mono: { fontVariant: ["tabular-nums"] },
  badge: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  pieceOffer: { gap: 10, borderRadius: radius.md, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", backgroundColor: "rgba(255,255,255,0.04)", padding: 12 },
});
