import { useEvent } from "expo";
import { router } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { BadgeCheck, Clapperboard, Play, Shirt, Sparkles, Store, Volume2, VolumeX } from "lucide-react-native";
import { memo, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { AppText } from "@/components/ui/AppText";
import { Photo } from "@/components/ui/Photo";
import { Pressable } from "@/components/ui/Pressable";
import { BrandLogo } from "@/features/brands/BrandVisuals";
import { drapeParams } from "@/features/discover/model";
import { assetUrl } from "@/lib/api/config";
import { timeAgo } from "@/lib/format";
import { colors, GUTTER, radius } from "@/theme";
import type { ApiFeedMedia } from "./api";

// The phone version of the web Feed's MediaPost (User-Panel/src/features/feed/MediaPost.tsx).

const KIND_LABEL: Record<ApiFeedMedia["kind"], string> = { reel: "Reel", clip: "Motion clip", shoot: "Model shoot" };
const rupees = (n: number) => (n > 0 ? `₹${n.toLocaleString("en-IN")}` : "Price at store");
const aspect = (ratio: string) => (ratio === "16:9" ? 16 / 9 : ratio === "1:1" ? 1 : 4 / 5);
const openBrand = (slug: string) => router.push({ pathname: "/brand/[slug]", params: { slug } });

/** Plays muted while it is the post on screen (`active`), pauses when scrolled away. Tap to pause. */
function FeedVideo({ src, title, active }: { src: string; title: string; active: boolean }) {
  const player = useVideoPlayer(assetUrl(src), (p) => {
    p.loop = true;
    p.muted = true;
  });
  const [userPaused, setUserPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });

  useEffect(() => {
    if (active && !userPaused) player.play();
    else player.pause();
  }, [active, userPaused, player]);

  const toggleMute = () => {
    const next = !muted;
    // expo-video's player is a native object; setting `muted` on it is the documented way to toggle sound.
    // eslint-disable-next-line react-hooks/immutability
    player.muted = next;
    setMuted(next);
  };

  return (
    <>
      <VideoView player={player} contentFit="cover" nativeControls={false} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Pressable onPress={() => setUserPaused(isPlaying)} accessibilityRole="button" accessibilityLabel={isPlaying ? `Pause ${title}` : `Play ${title}`} style={StyleSheet.absoluteFill}>
        {!isPlaying && (
          <View style={styles.playWrap} pointerEvents="none">
            <View style={styles.playBtn}>
              <Play size={22} color="#fff" />
            </View>
          </View>
        )}
      </Pressable>
      <Pressable onPress={toggleMute} accessibilityRole="button" accessibilityLabel={muted ? "Turn sound on" : "Turn sound off"} hitSlop={6} style={styles.mute}>
        {muted ? <VolumeX size={16} color="#fff" /> : <Volume2 size={16} color="#fff" />}
      </Pressable>
    </>
  );
}

/** A reel, motion clip or model shoot from a brand's AI studio, as a feed post. AI media is always labelled. */
function MediaPostImpl({ item, active }: { item: ApiFeedMedia; active: boolean }) {
  const { brand, piece } = item;
  const garment = piece?.image || item.poster || "";
  const label = item.kind === "shoot" && !item.onModel ? "Studio photo" : KIND_LABEL[item.kind];

  return (
    <View style={styles.post}>
      <View style={styles.head}>
        <Pressable onPress={() => openBrand(brand.slug)} accessibilityRole="link" accessibilityLabel={brand.name} style={styles.headLeft}>
          <BrandLogo src={brand.logoUrl} name={brand.name} size={36} />
          <View style={styles.flex}>
            <View style={styles.row}>
              <AppText variant="sm" weight="medium" numberOfLines={1} style={styles.shrink}>
                {brand.name}
              </AppText>
              {brand.isVerified && <BadgeCheck size={15} color={colors.accentBright} accessibilityLabel="Verified" />}
            </View>
            <AppText variant="xs" color={colors.muted}>
              {label} · {timeAgo(item.at)}
            </AppText>
          </View>
        </Pressable>
        <View style={styles.kind}>
          {item.mediaType === "video" ? <Clapperboard size={12} color={colors.subtle} /> : <Sparkles size={12} color={colors.subtle} />}
          <AppText variant="micro" color={colors.subtle}>
            {item.mediaType === "video" ? "Video" : "Photo"}
          </AppText>
        </View>
      </View>

      <View style={[styles.media, { aspectRatio: aspect(item.aspectRatio) }]}>
        {item.mediaType === "video" ? <FeedVideo src={item.url} title={item.title} active={active} /> : <Photo src={item.url} alt={`${label} by ${brand.name}`} style={StyleSheet.absoluteFill} />}
        <View style={styles.aiTag} pointerEvents="none">
          <Sparkles size={11} color="#fff" />
          <AppText variant="micro" color="#fff">
            Made with AI
          </AppText>
        </View>
      </View>

      <View style={styles.body}>
        <AppText variant="sm" color={colors.inkSoft}>
          <AppText variant="sm" weight="medium">
            {brand.slug}{" "}
          </AppText>
          {item.kind === "reel" ? item.title : piece ? piece.title : item.title}
        </AppText>

        {piece ? (
          <View style={styles.piece}>
            {piece.image ? (
              <View style={styles.thumb}>
                <Photo src={piece.image} alt="" style={StyleSheet.absoluteFill} />
              </View>
            ) : null}
            <View style={styles.flex}>
              <AppText variant="sm" numberOfLines={1}>
                {piece.title}
              </AppText>
              <AppText variant="xs" color={colors.subtle}>
                {rupees(piece.price)}
              </AppText>
            </View>
            {garment ? (
              <Pressable onPress={() => router.push(drapeParams(garment, brand.name, piece.title))} accessibilityRole="button" accessibilityLabel={`Try on ${piece.title}`} style={styles.tryOn}>
                <Shirt size={13} color={colors.btnPrimaryText} />
                <AppText variant="xs" weight="medium" color={colors.btnPrimaryText}>
                  Try on
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <Pressable onPress={() => openBrand(brand.slug)} accessibilityRole="link" style={styles.visit}>
            <Store size={13} color={colors.ink} />
            <AppText variant="xs" weight="medium">
              Visit {brand.name}
            </AppText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export const MediaPost = memo(MediaPostImpl);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 5 },
  post: { paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
  head: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: GUTTER, paddingVertical: 10 },
  headLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  kind: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 9, paddingVertical: 3 },
  media: { width: "100%", backgroundColor: "#000", overflow: "hidden" },
  aiTag: { position: "absolute", left: 12, top: 12, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.pill, backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 9, paddingVertical: 4 },
  playWrap: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  playBtn: { width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" },
  mute: { position: "absolute", right: 12, bottom: 12, width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" },
  body: { paddingHorizontal: GUTTER, paddingTop: 12, gap: 12 },
  piece: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.glass, padding: 10 },
  thumb: { width: 44, height: 56, borderRadius: radius.sm, overflow: "hidden", backgroundColor: "#0b0c22" },
  tryOn: { height: 34, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, backgroundColor: colors.accentDeep, paddingHorizontal: 14 },
  visit: { alignSelf: "flex-start", height: 34, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.lineStrong, paddingHorizontal: 14 },
});
