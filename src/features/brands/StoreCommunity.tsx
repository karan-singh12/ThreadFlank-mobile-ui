import { router } from "expo-router";
import { Camera, MessageCircle, Send, Star } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Photo } from "@/components/ui/Photo";
import { Pressable } from "@/components/ui/Pressable";
import { Sheet } from "@/components/ui/Sheet";
import { useAuth } from "@/features/auth/AuthProvider";
import { discoverApi, type ApiBrandThread, type ApiBrandUpdate, type ApiReviews, type ApiShopperLook } from "@/features/discover/api";
import { workspaceApi } from "@/features/workspace/api";
import { errorMessage } from "@/lib/api/client";
import { colors, fonts, radius } from "@/theme";

// The phone version of the web's brands/StoreCommunity.tsx: polls, updates, Ask the brand, reviews and shopper looks.

const ago = (iso: string) => {
  const d = Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
};
const toLogin = () => router.push("/login");

/** A poll: tap to vote, see the shares once you have. */
export function PollCard({ update, accent = colors.accent }: { update: ApiBrandUpdate; accent?: string }) {
  const { token } = useAuth();
  const [poll, setPoll] = useState(update.poll!);
  const voted = poll.myVote != null;
  const vote = async (i: number) => {
    if (!token) return toLogin();
    try {
      setPoll({ ...poll, ...(await discoverApi.vote(token, update.id, i)) });
    } catch {
      /* closed or offline: nothing changes */
    }
  };
  return (
    <View style={styles.poll}>
      {poll.options.map((o, i) =>
        voted || poll.open === false ? (
          <View key={o.label} style={styles.option} accessibilityLabel={`${o.label}, ${o.share} percent${poll.myVote === i ? ", your vote" : ""}`}>
            <View style={[styles.optionFill, { width: `${o.share}%`, backgroundColor: `${accent}4d` }]} />
            <AppText variant="sm" style={styles.flex}>
              {o.label}
              {poll.myVote === i ? " ✓" : ""}
            </AppText>
            <AppText variant="sm">{o.share}%</AppText>
          </View>
        ) : (
          <Pressable key={o.label} onPress={() => void vote(i)} accessibilityRole="button" style={[styles.option, styles.optionOpen]}>
            <AppText variant="sm">{o.label}</AppText>
          </Pressable>
        ),
      )}
      <AppText variant="micro" color={colors.subtle}>
        {poll.total} {poll.total === 1 ? "vote" : "votes"}
        {poll.open === false ? " · closed" : ""}
      </AppText>
    </View>
  );
}

/** The brand's latest updates and polls. Hidden when there are none. */
export function StoreUpdates({ slug, accent }: { slug: string; accent: string }) {
  const { token } = useAuth();
  const [items, setItems] = useState<ApiBrandUpdate[]>([]);
  useEffect(() => {
    let live = true;
    discoverApi.brandUpdates(slug, token).then((u) => live && setItems(u));
    return () => {
      live = false;
    };
  }, [slug, token]);
  if (items.length === 0) return null;
  return (
    <View>
      <AppText variant="title" style={styles.titleGap}>
        From the brand
      </AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
        {items.map((u) => (
          <View key={u.id} style={styles.updateCard}>
            <AppText variant="sm">{u.body}</AppText>
            {u.poll ? <PollCard update={u} accent={accent} /> : null}
            <AppText variant="micro" color={colors.subtle}>
              {ago(u.publishedAt)}
            </AppText>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/** "Ask the brand": the shopper's open conversation with this brand, and a box to write. */
export function AskBrand({ slug, brand, productId, label = "Ask the brand", startOpen = false }: { slug: string; brand: string; productId?: string; label?: string; startOpen?: boolean }) {
  const { token } = useAuth();
  // startOpen: arrived from a "brand replied" notification (?inbox=1), so show the conversation straight away.
  const [open, setOpen] = useState(startOpen && Boolean(token));
  const [thread, setThread] = useState<ApiBrandThread | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Each time the sheet opens, pick up the shopper's open conversation with this brand, if any.
  useEffect(() => {
    if (!open || !token) return;
    let live = true;
    discoverApi
      .myBrandThreads(token)
      .then((all) => all.find((t) => t.brand.slug === slug && t.status === "OPEN"))
      .then((mine) => (mine ? discoverApi.brandThread(token, mine.id) : null))
      .then((t) => live && t && setThread(t))
      .catch(() => undefined /* start fresh */);
    return () => {
      live = false;
    };
  }, [open, token, slug]);

  const openIt = () => {
    if (!token) return toLogin();
    setOpen(true);
  };
  const send = async () => {
    if (!token || !text.trim()) return;
    setBusy(true);
    setError("");
    try {
      setThread(thread ? await discoverApi.replyBrandThread(token, thread.id, text.trim()) : await discoverApi.askBrand(token, slug, text.trim(), productId));
      setText("");
    } catch (e) {
      setError(errorMessage(e, "Couldn't send. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button size="sm" variant="glass" icon={MessageCircle} onPress={openIt}>
        {label}
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={`Ask ${brand}`}
        footer={
          <View style={styles.composer}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Write your question"
              placeholderTextColor={colors.muted}
              multiline
              maxLength={2000}
              accessibilityLabel="Your question"
              style={styles.input}
            />
            <Pressable onPress={() => void send()} disabled={busy || !text.trim()} accessibilityRole="button" accessibilityLabel="Send" style={[styles.send, (busy || !text.trim()) && styles.dim]}>
              <Send size={16} color="#fff" />
            </Pressable>
          </View>
        }
      >
        {thread && thread.messages.length > 0 ? (
          <View style={styles.messages}>
            {thread.messages.map((m) => (
              <View key={m.id} style={[styles.bubble, m.fromBrand ? styles.fromBrand : styles.fromMe]}>
                {m.fromBrand ? (
                  <AppText variant="micro" color={colors.accentBright}>
                    {brand.toUpperCase()}
                  </AppText>
                ) : null}
                <AppText variant="sm">{m.body}</AppText>
              </View>
            ))}
          </View>
        ) : (
          <AppText variant="sm" color={colors.subtle}>
            Sizes, fabric, delivery, anything. {brand} replies here and you&apos;ll get a notification.
          </AppText>
        )}
        {error ? (
          <AppText variant="xs" color="#fca5a5">
            {error}
          </AppText>
        ) : null}
      </Sheet>
    </>
  );
}

function Stars({ n, size = 13 }: { n: number; size?: number }) {
  return (
    <View style={styles.row} accessibilityLabel={`${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} color={i <= Math.round(n) ? "#f6c453" : "rgba(255,255,255,0.2)"} fill={i <= Math.round(n) ? "#f6c453" : "transparent"} />
      ))}
    </View>
  );
}

/** Reviews and rating for a piece, and a way to write one for shoppers who tried it on. */
export function PieceReviews({ productId }: { productId: string }) {
  const { token } = useAuth();
  const [data, setData] = useState<ApiReviews | null>(null);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    discoverApi
      .pieceReviews(productId, token)
      .then((r) => live && setData(r))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [productId, token]);
  if (!data) return null;
  const save = async () => {
    if (!token || !rating) return;
    setError("");
    try {
      setData(await discoverApi.reviewPiece(token, productId, rating, body));
      setWriting(false);
    } catch (e) {
      setError(errorMessage(e, "Couldn't save the review."));
    }
  };
  return (
    <View style={styles.reviews}>
      <View style={styles.between}>
        {data.average != null ? (
          <View style={styles.row}>
            <Stars n={data.average} />
            <AppText variant="sm">
              {data.average} · {data.count} {data.count === 1 ? "review" : "reviews"}
            </AppText>
          </View>
        ) : (
          <AppText variant="sm" color={colors.subtle}>
            No reviews yet
          </AppText>
        )}
        {data.canReview && !writing ? (
          <Pressable onPress={() => setWriting(true)} hitSlop={8}>
            <AppText variant="xs" color={colors.accentBright}>
              {data.mine ? "Edit your review" : "Write a review"}
            </AppText>
          </Pressable>
        ) : null}
      </View>
      {writing && (
        <View style={styles.gap}>
          <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Your rating">
            {[1, 2, 3, 4, 5].map((i) => (
              <Pressable key={i} onPress={() => setRating(i)} accessibilityRole="radio" accessibilityState={{ checked: rating === i }} accessibilityLabel={`${i} stars`} hitSlop={4}>
                <Star size={26} color={i <= rating ? "#f6c453" : "rgba(255,255,255,0.25)"} fill={i <= rating ? "#f6c453" : "transparent"} />
              </Pressable>
            ))}
          </View>
          <TextInput
            value={body}
            onChangeText={setBody}
            multiline
            maxLength={1500}
            placeholder="Fit, fabric, how it looked on you (optional)"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Your review"
            style={[styles.input, styles.reviewInput]}
          />
          {error ? (
            <AppText variant="xs" color="#fca5a5">
              {error}
            </AppText>
          ) : null}
          <View style={[styles.row, styles.end]}>
            <Button size="sm" variant="ghost" onPress={() => setWriting(false)}>
              Cancel
            </Button>
            <Button size="sm" disabled={!rating} onPress={() => void save()}>
              Post review
            </Button>
          </View>
        </View>
      )}
      {data.items.map((r) => (
        <View key={r.id} style={styles.gapSm}>
          <View style={styles.row}>
            <Stars n={r.rating} />
            <AppText variant="xs" color={colors.subtle}>
              {r.by}
            </AppText>
          </View>
          {r.body ? (
            <AppText variant="sm" color={colors.subtle}>
              {r.body}
            </AppText>
          ) : null}
          {r.brandReply ? (
            <View style={styles.reply}>
              <AppText variant="xs">Brand: {r.brandReply}</AppText>
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** "Styled by shoppers": approved looks, and sending one of your own saved looks to the brand. */
export function ShopperLooks({ slug, brand }: { slug: string; brand: string }) {
  const { token } = useAuth();
  const [items, setItems] = useState<ApiShopperLook[]>([]);
  const [picking, setPicking] = useState(false);
  const [looks, setLooks] = useState<{ id: string; name: string; image: string }[] | null>(null);
  const [chosen, setChosen] = useState("");
  const [caption, setCaption] = useState("");
  const [showName, setShowName] = useState(true);
  const [sent, setSent] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let live = true;
    discoverApi.shopperLooks(slug).then((r) => live && setItems(r));
    return () => {
      live = false;
    };
  }, [slug]);

  const openPicker = async () => {
    if (!token) return toLogin();
    setPicking(true);
    setSent(null);
    try {
      setLooks((await workspaceApi.listLooks(token)).map((l) => ({ id: l.id, name: l.name, image: l.image })));
    } catch {
      setLooks([]);
    }
  };
  const send = async () => {
    if (!token || !chosen) return;
    try {
      await discoverApi.sendLook(token, slug, chosen, caption, showName);
      setSent({ ok: true, text: `Sent to ${brand}. It shows here if they feature it.` });
      setChosen("");
      setCaption("");
    } catch (e) {
      setSent({ ok: false, text: errorMessage(e, "Couldn't send it.") });
    }
  };

  return (
    <View style={styles.gap}>
      <View style={styles.between}>
        <AppText variant="title">Styled by shoppers</AppText>
        <Pressable onPress={() => void openPicker()} hitSlop={8} style={styles.row} accessibilityRole="button">
          <Camera size={15} color={colors.accentBright} />
          <AppText variant="sm" color={colors.accentBright}>
            Share your look
          </AppText>
        </Pressable>
      </View>
      {items.length === 0 ? (
        <AppText variant="sm" color={colors.subtle}>
          Tried {brand} on? Share your look and it may be featured here.
        </AppText>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
          {items.map((l) => (
            <View key={l.id} style={styles.look}>
              <View style={styles.lookImage}>
                <Photo src={l.imageUrl} alt={l.caption ?? `Look by ${l.by}`} style={StyleSheet.absoluteFill} />
              </View>
              <AppText variant="xs" numberOfLines={1}>
                {l.by}
              </AppText>
              {l.caption ? (
                <AppText variant="micro" color={colors.subtle} numberOfLines={1}>
                  {l.caption}
                </AppText>
              ) : null}
            </View>
          ))}
        </ScrollView>
      )}

      <Sheet
        open={picking}
        onClose={() => setPicking(false)}
        title={`Share a look with ${brand}`}
        footer={
          looks && looks.length > 0 ? (
            <Button fullWidth disabled={!chosen} onPress={() => void send()}>
              {`Send to ${brand}`}
            </Button>
          ) : undefined
        }
      >
        {looks === null ? (
          <AppText variant="sm" color={colors.subtle}>
            Loading your saved looks…
          </AppText>
        ) : looks.length === 0 ? (
          <AppText variant="sm" color={colors.subtle}>
            Save a look in Drape first, then you can share it here.
          </AppText>
        ) : (
          <>
            <View style={styles.grid}>
              {looks.map((l) => (
                <Pressable key={l.id} onPress={() => setChosen(l.id)} accessibilityRole="button" accessibilityState={{ selected: chosen === l.id }} accessibilityLabel={l.name} style={[styles.pick, chosen === l.id && styles.picked]}>
                  <Photo src={l.image} alt={l.name} style={StyleSheet.absoluteFill} />
                </Pressable>
              ))}
            </View>
            <TextInput value={caption} onChangeText={setCaption} maxLength={200} placeholder="Add a caption (optional)" placeholderTextColor={colors.muted} accessibilityLabel="Caption" style={styles.input} />
            <Checkbox checked={showName} onChange={setShowName} label="Show my username with it" />
            <AppText variant="micro" color={colors.subtle}>
              {brand} sees only this look. It appears on their store only if they feature it.
            </AppText>
            {sent ? (
              <AppText variant="xs" color={sent.ok ? "#6ee7b7" : "#fca5a5"}>
                {sent.text}
              </AppText>
            ) : null}
          </>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  end: { justifyContent: "flex-end" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  gap: { gap: 12 },
  gapSm: { gap: 4 },
  dim: { opacity: 0.5 },
  rail: { gap: 12, paddingRight: 4 },
  titleGap: { marginBottom: 12 },
  poll: { gap: 8, marginTop: 4 },
  option: { flexDirection: "row", alignItems: "center", overflow: "hidden", borderRadius: radius.md, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", paddingHorizontal: 12, paddingVertical: 8 },
  optionOpen: { borderColor: "rgba(255,255,255,0.18)" },
  optionFill: { position: "absolute", left: 0, top: 0, bottom: 0 },
  updateCard: { width: 280, gap: 10, borderRadius: radius.card, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", backgroundColor: "#0e0f26", padding: 14 },
  messages: { gap: 8 },
  bubble: { maxWidth: "85%", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  fromBrand: { alignSelf: "flex-start", backgroundColor: "rgba(255,255,255,0.06)" },
  fromMe: { alignSelf: "flex-end", backgroundColor: colors.accent },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: radius.md, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", backgroundColor: "rgba(255,255,255,0.04)", paddingHorizontal: 14, paddingVertical: 10, color: colors.ink, fontFamily: fonts.regular, fontSize: 14 },
  reviewInput: { flex: 0, minHeight: 72, textAlignVertical: "top" },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent },
  reviews: { gap: 12, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.08)", paddingTop: 14 },
  reply: { borderRadius: 8, backgroundColor: "rgba(255,255,255,0.04)", paddingHorizontal: 10, paddingVertical: 6 },
  look: { width: 140, gap: 4 },
  lookImage: { aspectRatio: 3 / 4, borderRadius: radius.card, overflow: "hidden", backgroundColor: "#0b0c22" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pick: { width: "31%", aspectRatio: 3 / 4, borderRadius: radius.md, overflow: "hidden", borderWidth: 2, borderColor: "transparent" },
  picked: { borderColor: colors.accentBright },
});
