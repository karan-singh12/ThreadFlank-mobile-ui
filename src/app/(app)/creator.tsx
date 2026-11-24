import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { Check, Copy, ExternalLink, Handshake } from "lucide-react-native";
import { useState } from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import { Screen } from "@/components/layout/Screen";
import { StackHeader } from "@/components/layout/StackHeader";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { GlassCard } from "@/components/ui/GlassCard";
import { Photo } from "@/components/ui/Photo";
import { Pressable } from "@/components/ui/Pressable";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/States";
import { TextField } from "@/components/ui/TextField";
import { useAuth } from "@/features/auth/AuthProvider";
import { creatorApi, type CollabKind, type CollabStatus, type CreatorCollab } from "@/features/creator/api";
import { errorMessage } from "@/lib/api/client";
import { WEB_ORIGIN } from "@/lib/api/config";
import { colors, radius } from "@/theme";

const KIND: Record<CollabKind, string> = { DRAPE_LOOK: "Styled look", UNBOXING: "Unboxing", LAUNCH_PROMO: "Launch post" };
const STATUS: Record<CollabStatus, { label: string; color: string }> = {
  PENDING: { label: "New request", color: colors.accentBright },
  ACCEPTED: { label: "In progress", color: "#4ade80" },
  DONE: { label: "Delivered", color: "#4ade80" },
  DECLINED: { label: "Declined", color: colors.subtle },
  CANCELLED: { label: "Called off by the brand", color: colors.subtle },
};

/** A verified stylist's collab requests from brands (the web's /creator): accept, deliver, and see what the link brought in. */
export default function CreatorScreen() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const key = ["creator", "collabs", token];
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [s, items] = await Promise.all([creatorApi.status(token!), creatorApi.collabs(token!)]);
      return { status: s.status, items };
    },
    enabled: Boolean(token),
  });
  const reload = () => queryClient.invalidateQueries({ queryKey: key });
  const state = query.data;

  return (
    <Screen header={<StackHeader title="Brand collabs" />} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <View style={styles.intro}>
        <AppText variant="label" color={colors.subtle}>
          Creator
        </AppText>
        <AppText variant="sm" color={colors.muted}>
          Brands on Threadflank can ask verified stylists for a styled look, an unboxing or a launch post. Each collab has its own link; share it with your post so the brand sees what you brought. Fees are agreed and paid between you and the brand.
        </AppText>
      </View>

      {query.isLoading ? (
        <SkeletonRows count={3} />
      ) : query.error || !state ? (
        <ErrorState message={errorMessage(query.error, "We couldn't load your collabs.")} onRetry={() => query.refetch()} />
      ) : state.items.length === 0 ? (
        <GlassCard style={styles.gap}>
          {state.status === "VERIFIED" ? (
            <View style={styles.row}>
              <Handshake size={20} color={colors.accentBright} />
              <AppText variant="sm" color={colors.muted} style={styles.flex}>
                No requests yet. Brands see your looks and niches when they search for creators.
              </AppText>
            </View>
          ) : (
            <>
              <AppText variant="sm">Brands can only find verified stylists.</AppText>
              <AppText variant="sm" color={colors.muted}>
                {state.status === "PENDING" ? "Your stylist profile is being reviewed." : "Apply from the Stylist tab on your profile. Once we verify you, brands can send you requests."}
              </AppText>
              <Button variant="glass" size="sm" onPress={() => router.push("/stylist")} style={styles.start}>
                Open Stylist
              </Button>
            </>
          )}
        </GlassCard>
      ) : (
        <View style={styles.list}>
          {state.items.map((c) => (
            <CollabCard key={c.id} c={c} onChanged={reload} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function CollabCard({ c, onChanged }: { c: CreatorCollab; onChanged: () => void }) {
  const { token } = useAuth();
  const [busy, setBusy] = useState<"" | "accept" | "decline" | "deliver">("");
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const st = STATUS[c.status];
  const link = `${WEB_ORIGIN}${c.linkPath}`;

  const run = async (kind: "accept" | "decline" | "deliver") => {
    if (!token) return;
    setBusy(kind);
    setError("");
    try {
      if (kind === "deliver") await creatorApi.deliver(token, c.id, { ...(url.trim() ? { url: url.trim() } : {}), ...(note.trim() ? { note: note.trim() } : {}) });
      else await creatorApi.respond(token, c.id, kind === "accept");
      onChanged();
    } catch (e) {
      setError(errorMessage(e, "Something went wrong. Try again."));
    } finally {
      setBusy("");
    }
  };
  const copy = async () => {
    await Clipboard.setStringAsync(link).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <GlassCard style={styles.gap}>
      <View style={styles.between}>
        <View style={styles.flex}>
          <Pressable onPress={() => router.push({ pathname: "/brand/[slug]", params: { slug: c.brand.slug } })} accessibilityRole="link">
            <AppText variant="body" weight="medium">
              {c.brand.name}
            </AppText>
          </Pressable>
          <AppText variant="xs" color={colors.subtle}>
            {KIND[c.kind]}
            {c.drop ? ` · for "${c.drop.name}"` : ""}
            {c.fee != null ? ` · offering ₹${c.fee.toLocaleString("en-IN")}` : ""}
          </AppText>
        </View>
        <AppText variant="xs" weight="medium" color={st.color}>
          {st.label}
        </AppText>
      </View>
      <AppText variant="sm" color="rgba(255,255,255,0.9)">
        {c.brief}
      </AppText>
      {c.pieces.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pieces}>
          {c.pieces.map((p) => (
            <View key={p.id} style={styles.piece}>
              <View style={styles.pieceImage}>{p.image ? <Photo src={p.image} alt={p.title} style={StyleSheet.absoluteFill} /> : null}</View>
              <AppText variant="micro" color={colors.subtle} numberOfLines={1}>
                {p.title}
              </AppText>
            </View>
          ))}
        </ScrollView>
      )}
      {(c.status === "ACCEPTED" || c.status === "DONE") && (
        <Pressable onPress={() => void copy()} accessibilityRole="button" accessibilityLabel={copied ? "Link copied" : "Copy your collab link"} style={styles.link}>
          <AppText variant="xs" numberOfLines={1} style={styles.flex}>
            {link}
          </AppText>
          {copied ? <Check size={16} color="#4ade80" /> : <Copy size={16} color={colors.subtle} />}
        </Pressable>
      )}
      {c.stats && (
        <View style={styles.stats}>
          {(
            [
              ["Visits", c.stats.visits],
              ["Try-ons", c.stats.drapes],
              ["Follows", c.stats.follows],
              ["Buy clicks", c.stats.clicks],
              ["Look views", c.stats.lookViews],
            ] as const
          ).map(([k, v]) => (
            <View key={k} style={styles.stat}>
              <AppText variant="micro" color={colors.subtle}>
                {k}
              </AppText>
              <AppText variant="sm" weight="medium">
                {v.toLocaleString("en-IN")}
              </AppText>
            </View>
          ))}
        </View>
      )}
      {c.status === "DONE" && c.deliverableUrl ? (
        <Pressable onPress={() => void Linking.openURL(c.deliverableUrl!)} style={styles.row} accessibilityRole="link">
          <AppText variant="xs" color={colors.accentBright}>
            Your post
          </AppText>
          <ExternalLink size={12} color={colors.accentBright} />
        </Pressable>
      ) : null}
      {c.status === "ACCEPTED" && (
        <View style={styles.gap}>
          <TextField value={url} onChangeText={setUrl} placeholder="https:// link to your post" autoCapitalize="none" keyboardType="url" accessibilityLabel="Link to your post" />
          <TextField value={note} onChangeText={setNote} maxLength={500} placeholder="A note for the brand (optional)" accessibilityLabel="Note for the brand" />
        </View>
      )}
      {error ? (
        <AppText variant="sm" color="#fca5a5" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
      {c.status === "PENDING" && (
        <View style={[styles.row, styles.end]}>
          <Button variant="glass" size="sm" loading={busy === "decline"} disabled={Boolean(busy)} onPress={() => void run("decline")}>
            Decline
          </Button>
          <Button size="sm" loading={busy === "accept"} disabled={Boolean(busy)} onPress={() => void run("accept")}>
            Accept
          </Button>
        </View>
      )}
      {c.status === "ACCEPTED" && (
        <View style={[styles.row, styles.end]}>
          <Button size="sm" loading={busy === "deliver"} disabled={Boolean(busy) || !url.trim()} onPress={() => void run("deliver")}>
            Mark as delivered
          </Button>
        </View>
      )}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  intro: { gap: 6, marginBottom: 16 },
  list: { gap: 14 },
  gap: { gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  end: { justifyContent: "flex-end" },
  start: { alignSelf: "flex-start" },
  between: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  pieces: { gap: 8 },
  piece: { width: 72, gap: 4 },
  pieceImage: { aspectRatio: 3 / 4, borderRadius: 8, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.05)" },
  link: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.md, backgroundColor: "rgba(255,255,255,0.04)", paddingHorizontal: 12, paddingVertical: 10 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: { flexGrow: 1, minWidth: 90, alignItems: "center", borderRadius: 8, backgroundColor: "rgba(255,255,255,0.04)", padding: 8 },
});
