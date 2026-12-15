import { ChevronDown, Ruler } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { AppText } from "@/components/ui/AppText";
import { Pressable } from "@/components/ui/Pressable";
import type { ApiShowcaseProduct, ApiSizeChart } from "@/features/discover/api";
import { colors, radius } from "@/theme";

type StockInfo = Pick<ApiShowcaseProduct, "inStock" | "stockState" | "stockLeft">;

const stateOf = (p: StockInfo) => p.stockState ?? (p.inStock ? "in" : "out");

/** "In stock", "Only 2 left" or "Out of stock right now" (web PieceDetails.StockLine). */
export function StockLine({ piece }: { piece: StockInfo }) {
  const state = stateOf(piece);
  const text = state === "out" ? "Out of stock right now" : state === "low" ? (piece.stockLeft ? `Only ${piece.stockLeft} left` : "Only a few left") : "In stock";
  return (
    <AppText variant="xs" color={state === "in" ? "#6ee7b7" : "#f6c453"}>
      {text}
    </AppText>
  );
}

/** The short badge for a card. Null when stock is healthy. */
export function stockBadge(piece: StockInfo): string | null {
  const state = stateOf(piece);
  if (state === "out") return "Out of stock";
  if (state === "low") return piece.stockLeft ? `Only ${piece.stockLeft} left` : "Few left";
  return null;
}

/** Sizes as chips (sold-out ones struck through) and colours as swatches; plain lists for pieces without variants. */
export function SizeAvailability({ piece }: { piece: Pick<ApiShowcaseProduct, "sizes" | "colors" | "variants"> }) {
  const variants = piece.variants ?? [];
  if (variants.length === 0) {
    return (
      <View style={styles.gap}>
        {piece.sizes.length > 0 && (
          <AppText variant="xs" color={colors.subtle}>
            Sizes: <AppText variant="xs">{piece.sizes.join(" · ")}</AppText>
          </AppText>
        )}
        {piece.colors.length > 0 && (
          <AppText variant="xs" color={colors.subtle}>
            Colours: <AppText variant="xs">{piece.colors.join(" · ")}</AppText>
          </AppText>
        )}
      </View>
    );
  }

  // A size is available when any colour of it is, and "few left" only when every available colour of it is low.
  const sizes = [...new Set(variants.map((v) => v.size).filter(Boolean))].map((size) => {
    const open = variants.filter((v) => v.size === size && v.available);
    return { size, available: open.length > 0, low: open.length > 0 && open.every((v) => v.low) };
  });
  const swatches = [...new Set(variants.map((v) => v.color).filter(Boolean))].map((color) => {
    const rows = variants.filter((v) => v.color === color);
    return { color, hex: rows.find((v) => v.colorHex)?.colorHex, available: rows.some((v) => v.available) };
  });

  return (
    <View style={styles.block}>
      {sizes.length > 0 && (
        <View style={styles.gap}>
          <AppText variant="micro" color={colors.subtle}>
            SIZES
          </AppText>
          <View style={styles.wrap}>
            {sizes.map((s) => (
              <View key={s.size} accessibilityLabel={`${s.size}, ${s.available ? (s.low ? "only a few left" : "available") : "sold out"}`} style={[styles.size, !s.available && styles.off]}>
                <AppText variant="xs" color={s.available ? colors.ink : colors.subtle} style={!s.available ? styles.strike : undefined}>
                  {s.size}
                </AppText>
                {s.low ? <View style={styles.lowDot} /> : null}
              </View>
            ))}
          </View>
        </View>
      )}
      {swatches.length > 0 && (
        <View style={styles.gap}>
          <AppText variant="micro" color={colors.subtle}>
            COLOURS
          </AppText>
          <View style={styles.wrap}>
            {swatches.map((c) => (
              <View key={c.color} style={[styles.swatch, !c.available && styles.off]}>
                {c.hex ? <View style={[styles.dot, { backgroundColor: c.hex }]} /> : null}
                <AppText variant="xs" color={c.available ? colors.ink : colors.subtle} style={!c.available ? styles.strike : undefined}>
                  {c.color}
                </AppText>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

/** Fit notes, and a "Size chart" that opens in place. */
export function SizeChartToggle({ chart, fitNotes }: { chart?: ApiSizeChart; fitNotes?: string }) {
  const [open, setOpen] = useState(false);
  if (!chart && !fitNotes) return null;
  return (
    <View style={styles.gap}>
      {fitNotes ? (
        <AppText variant="xs" color={colors.subtle}>
          Fit: <AppText variant="xs">{fitNotes}</AppText>
        </AppText>
      ) : null}
      {chart ? (
        <>
          <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.toggle} hitSlop={6}>
            <Ruler size={14} color={colors.accentBright} />
            <AppText variant="xs" color={colors.accentBright}>
              Size chart
            </AppText>
            <ChevronDown size={14} color={colors.accentBright} style={open ? styles.flip : undefined} />
          </Pressable>
          {open && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.table}>
              <View>
                <View style={[styles.tr, styles.thead]}>
                  {chart.columns.map((c, i) => (
                    <AppText key={c + i} variant="xs" weight="medium" color={colors.subtle} style={styles.cell}>
                      {c}
                      {i > 0 ? ` (${chart.unit})` : ""}
                    </AppText>
                  ))}
                </View>
                {chart.rows.map((r, i) => (
                  <View key={i} style={[styles.tr, styles.rowLine]}>
                    {r.map((cell, j) => (
                      <AppText key={j} variant="xs" weight={j === 0 ? "medium" : "regular"} style={styles.cell}>
                        {cell || "—"}
                      </AppText>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          )}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  gap: { gap: 6 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  size: { minWidth: 40, alignItems: "center", borderRadius: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", paddingHorizontal: 10, paddingVertical: 5 },
  swatch: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", paddingHorizontal: 10, paddingVertical: 5 },
  off: { borderColor: "rgba(255,255,255,0.08)" },
  strike: { textDecorationLine: "line-through" },
  lowDot: { position: "absolute", top: -3, right: -3, width: 8, height: 8, borderRadius: 4, backgroundColor: "#fcd34d" },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  toggle: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  flip: { transform: [{ rotate: "180deg" }] },
  table: { borderRadius: radius.md, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" },
  tr: { flexDirection: "row" },
  thead: { backgroundColor: "rgba(255,255,255,0.04)" },
  rowLine: { borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.05)" },
  cell: { minWidth: 72, paddingHorizontal: 12, paddingVertical: 8 },
});
