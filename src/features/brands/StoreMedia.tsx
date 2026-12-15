import { useEvent } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { Pause, Play } from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { Pressable } from "@/components/ui/Pressable";
import type { ApiStoreVideo } from "@/features/discover/api";
import { assetUrl } from "@/lib/api/config";
import { radius } from "@/theme";

/**
 * The brand's looping cover video behind the store hero. Muted, with a pause button, since moving
 * content that runs longer than a few seconds has to be stoppable (web StoreMedia.CoverVideo).
 */
export function CoverVideo({ src }: { src: string }) {
  const player = useVideoPlayer(assetUrl(src), (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });
  return (
    <>
      <VideoView player={player} contentFit="cover" nativeControls={false} style={StyleSheet.absoluteFill} accessible={false} />
      <Pressable
        onPress={() => (isPlaying ? player.pause() : player.play())}
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? "Pause the cover video" : "Play the cover video"}
        style={styles.coverToggle}
        hitSlop={6}
      >
        {isPlaying ? <Pause size={16} color="#fff" /> : <Play size={16} color="#fff" />}
      </Pressable>
    </>
  );
}

const widthFor = (ratio: string) => (ratio === "16:9" ? 300 : ratio === "1:1" ? 220 : 180);
const aspectFor = (ratio: string) => (ratio === "16:9" ? 16 / 9 : ratio === "1:1" ? 1 : 9 / 16);

/** The brand's launch reels and motion clips. Each plays muted on tap; tap again to pause. */
export function VideoRail({ videos }: { videos: ApiStoreVideo[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
      {videos.map((v) => (
        <TapVideo key={v.id} video={v} />
      ))}
    </ScrollView>
  );
}

function TapVideo({ video }: { video: ApiStoreVideo }) {
  // Not playing until tapped, so a rail of reels doesn't download them all at once.
  const player = useVideoPlayer(assetUrl(video.url), (p) => {
    p.loop = true;
    p.muted = true;
  });
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });
  return (
    <Pressable
      onPress={() => (isPlaying ? player.pause() : player.play())}
      accessibilityRole="button"
      accessibilityLabel={isPlaying ? `Pause ${video.title}` : `Play ${video.title}`}
      style={[styles.tile, { width: widthFor(video.aspectRatio), aspectRatio: aspectFor(video.aspectRatio) }]}
    >
      <VideoView player={player} contentFit="cover" nativeControls={false} style={StyleSheet.absoluteFill} pointerEvents="none" />
      {!isPlaying && (
        <View style={styles.playOverlay} pointerEvents="none">
          <View style={styles.playBtn}>
            <Play size={20} color="#fff" />
          </View>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  coverToggle: { position: "absolute", right: 12, bottom: 12, zIndex: 2, width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", backgroundColor: "rgba(0,0,0,0.6)" },
  rail: { gap: 12, paddingRight: 4 },
  tile: { borderRadius: radius.card, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", backgroundColor: "rgba(0,0,0,0.6)" },
  playOverlay: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.2)" },
  playBtn: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.6)" },
});
