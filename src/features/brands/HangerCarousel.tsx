import { LinearGradient } from "expo-linear-gradient";
import { ChevronLeft, ChevronRight, Shirt } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, StyleSheet, View, type AccessibilityActionEvent, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";
import Svg, { Path } from "react-native-svg";
import { AppText } from "@/components/ui/AppText";
import { IconButton } from "@/components/ui/IconButton";
import { Photo } from "@/components/ui/Photo";
import { Pressable } from "@/components/ui/Pressable";
import { colors, radius } from "@/theme";

type Piece = { id: string; title: string; images: string[] };

/** How far a neighbour sits from the centre, in widths of the centre card: about half of it shows. */
const NEAR = 0.55;
const FAR = 0.33;
/** The card is this share of the rail's width (at most MAX_CARD wide). */
const CARD = 0.58;
const MAX_CARD = 300;
/** Room above the cards for the rail and the hangers. */
const HOOK_SPACE = 36;
/** The hanger's hook, above the card's top edge: everything hangs, scales and tilts from here. */
const PIVOT_Y = -26;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Follows the phone's Reduce Motion setting. */
function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => live && setReduce(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/**
 * The store's showcase as garments on a rail (the web's HangerCarousel): the piece in front hangs
 * full size and in focus, the ones either side hang half-hidden behind it. Swipe or use the arrows
 * to move along; tap a side piece to bring it forward; tap the front one to open it.
 */
export function HangerCarousel({ items, index, onIndex, onOpen, label }: { items: Piece[]; index: number; onIndex: (i: number) => void; onOpen: (i: number) => void; label: string }) {
  const n = items.length;
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const cardW = Math.min(width * CARD, MAX_CARD);
  const cardH = (cardW * 4) / 3;
  const step = cardW * NEAR;

  const [position] = useState(() => new Animated.Value(index));
  const [swing] = useState(() => new Animated.Value(0));
  // The piece in front, kept in a ref too so a swipe always starts from where the rail is.
  const current = useRef(index);

  const go = useCallback(
    (target: number) => {
      const t = clamp(target, 0, n - 1);
      const changed = t !== current.current;
      current.current = t;
      Animated.spring(position, { toValue: t, useNativeDriver: true, friction: 9, tension: 70 }).start();
      if (changed && !reduce) {
        // The piece that arrives in front swings on its hanger, then settles.
        swing.setValue(1);
        Animated.spring(swing, { toValue: 0, useNativeDriver: true, friction: 2.6, tension: 38 }).start();
      }
      if (changed) onIndex(t);
    },
    [n, onIndex, position, reduce, swing]
  );

  // The parent can change the index too (e.g. a fresh store): follow it.
  useEffect(() => {
    if (index !== current.current) {
      current.current = index;
      Animated.spring(position, { toValue: index, useNativeDriver: true, friction: 9, tension: 70 }).start();
    }
  }, [index, position]);

  // Swipes use the responder props directly (no PanResponder), so the handlers below are plain
  // event handlers. Only sideways drags are claimed, so the page still scrolls up and down.
  const touch = useRef<{ x: number; y: number; lastX: number; lastT: number; vx: number } | null>(null);
  const onTouchStart = (e: GestureResponderEvent) => {
    const { pageX, pageY, timestamp } = e.nativeEvent;
    touch.current = { x: pageX, y: pageY, lastX: pageX, lastT: timestamp, vx: 0 };
  };
  const claim = (e: GestureResponderEvent) => {
    const t = touch.current;
    if (!t) return false;
    const dx = e.nativeEvent.pageX - t.x;
    const dy = e.nativeEvent.pageY - t.y;
    return Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2;
  };
  const onMove = (e: GestureResponderEvent) => {
    const t = touch.current;
    if (!t) return;
    const { pageX, timestamp } = e.nativeEvent;
    if (timestamp > t.lastT) t.vx = (pageX - t.lastX) / (timestamp - t.lastT);
    t.lastX = pageX;
    t.lastT = timestamp;
    position.setValue(clamp(current.current - (pageX - t.x) / (step || 1), -0.4, n - 0.6));
  };
  const onRelease = (e: GestureResponderEvent) => {
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    const dx = e.nativeEvent.pageX - t.x;
    const s = step || 1;
    const dir = dx !== 0 ? Math.sign(dx) : Math.sign(t.vx);
    // A short flick is enough to move one piece.
    const flick = Math.abs(dx) > s * 0.25 || Math.abs(t.vx) > 0.45;
    go(current.current + (flick ? -dir * Math.max(1, Math.round(Math.abs(dx) / s)) : 0));
  };

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === "increment") go(index + 1);
    else if (e.nativeEvent.actionName === "decrement") go(index - 1);
    else if (e.nativeEvent.actionName === "activate") onOpen(index);
  };

  const x1 = cardW * NEAR;
  const x2 = cardW * (NEAR + FAR);
  const swingRotate = swing.interpolate({ inputRange: [-1, 1], outputRange: ["-4deg", "4deg"] });

  return (
    <View>
      <View
        onLayout={onLayout}
        style={[styles.rail, { height: HOOK_SPACE + cardH + 10 }]}
        onTouchStart={onTouchStart}
        onMoveShouldSetResponderCapture={claim}
        onResponderTerminationRequest={() => false}
        onResponderMove={onMove}
        onResponderRelease={onRelease}
        onResponderTerminate={() => go(current.current)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: n ? `${index + 1} of ${n}, ${items[index]?.title ?? ""}` : "" }}
        accessibilityHint="Swipe up or down to move along. Double tap to open."
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }, { name: "activate" }]}
        onAccessibilityAction={onAction}
      >
        <LinearGradient colors={["transparent", "rgba(255,255,255,0.45)", "rgba(255,255,255,0.72)", "rgba(255,255,255,0.45)", "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.bar} pointerEvents="none" />
        {cardW > 0 &&
          items.map((p, i) => {
            const d = Math.abs(i - index);
            if (d > 2) return null;
            const inputRange = [i - 2, i - 1, i, i + 1, i + 2];
            const front = i === index;
            return (
              <Animated.View
                key={p.id}
                pointerEvents="box-none"
                style={[
                  styles.card,
                  front && styles.frontShadow,
                  {
                    width: cardW,
                    height: cardH,
                    left: (width - cardW) / 2,
                    zIndex: 10 - d,
                    opacity: position.interpolate({ inputRange: [i - 2.2, i - 1.2, i, i + 1.2, i + 2.2], outputRange: [0, 1, 1, 1, 0], extrapolate: "clamp" }),
                    transform: [
                      { translateX: position.interpolate({ inputRange, outputRange: [x2, x1, 0, -x1, -x2], extrapolate: "clamp" }) },
                      { scale: position.interpolate({ inputRange, outputRange: [0.66, 0.8, 1, 0.8, 0.66], extrapolate: "clamp" }) },
                      // Pushed along the rail, a hanging garment tilts out from its hook.
                      { rotate: position.interpolate({ inputRange, outputRange: ["-3.5deg", "-3.5deg", "0deg", "3.5deg", "3.5deg"], extrapolate: "clamp" }) },
                    ],
                  },
                ]}
              >
                <Animated.View style={[styles.fill, front && { transform: [{ rotate: swingRotate }] }]}>
                  <Hanger />
                  <Pressable
                    onPress={() => (front ? onOpen(i) : go(i))}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={[styles.photo, front && styles.photoFront]}
                  >
                    {p.images[0] ? <Photo src={p.images[0]} alt={p.title} style={StyleSheet.absoluteFill} /> : <Shirt size={28} color={colors.subtle} />}
                    {/* Pieces behind are in shadow. */}
                    <Animated.View
                      pointerEvents="none"
                      style={[styles.shade, { opacity: position.interpolate({ inputRange, outputRange: [0.72, 0.58, 0, 0.58, 0.72], extrapolate: "clamp" }) }]}
                    />
                  </Pressable>
                </Animated.View>
              </Animated.View>
            );
          })}
      </View>

      <View style={styles.controls}>
        <IconButton icon={ChevronLeft} label="Previous piece" onPress={() => go(index - 1)} disabled={index === 0} />
        <AppText variant="xs" color={colors.subtle} style={styles.counter}>
          {index + 1} / {n}
        </AppText>
        <IconButton icon={ChevronRight} label="Next piece" onPress={() => go(index + 1)} disabled={index >= n - 1} />
      </View>
    </View>
  );
}

/** A wire hanger: the hook on the rail and the shoulders the garment hangs from. */
function Hanger() {
  return (
    <View pointerEvents="none" style={styles.hanger}>
      <Svg width={120} height={34} viewBox="0 0 120 34" fill="none">
        <Path d="M60 18 V12.5 a5.5 5.5 0 1 0 -5.5 -5.5" stroke="rgba(236,234,250,0.88)" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
        <Path d="M60 18 L6 32 H114 Z" stroke="rgba(236,234,250,0.88)" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: { overflow: "hidden", borderRadius: 24 },
  bar: { position: "absolute", left: 12, right: 12, top: 9, height: 3, borderRadius: 2 },
  card: { position: "absolute", top: HOOK_SPACE, transformOrigin: ["50%", PIVOT_Y, 0] },
  frontShadow: { shadowColor: "#000", shadowOpacity: 0.6, shadowRadius: 22, shadowOffset: { width: 0, height: 18 }, elevation: 14 },
  fill: { flex: 1, transformOrigin: ["50%", PIVOT_Y, 0] },
  hanger: { position: "absolute", top: -30, left: 0, right: 0, alignItems: "center", zIndex: 2 },
  photo: { flex: 1, borderRadius: radius.card, overflow: "hidden", backgroundColor: "#0b0c22", alignItems: "center", justifyContent: "center" },
  photoFront: { borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.2)" },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: "#04040c" },
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 16, marginTop: 4 },
  counter: { minWidth: 48, textAlign: "center", fontVariant: ["tabular-nums"] },
});
