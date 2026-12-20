import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Briefcase, Check, ChevronDown, Coffee, Gem, Heart, Layers, MapPin, Moon, PartyPopper, Pencil, Plane, Plus, Shirt, Sparkles, Wine, type LucideIcon } from "lucide-react-native";
import { useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { GlassCard } from "@/components/ui/GlassCard";
import { Notice } from "@/components/ui/Notice";
import { Photo } from "@/components/ui/Photo";
import { Pressable } from "@/components/ui/Pressable";
import { useAuth } from "@/features/auth/AuthProvider";
import { workspaceApi, type OccasionPlan, type PlannedOutfit, type WardrobeItem } from "@/features/workspace/api";
import { openExternal } from "@/lib/links";
import { colors, fonts, radius } from "@/theme";

// Same planner as the web's Planner tab (User-Panel/src/features/wardrobe/OccasionPlannerView.tsx):
// pick the occasion, answer two or three quick questions, get complete looks you can drape.

const OCCASIONS: { id: string; label: string; hint: string; icon: LucideIcon; tint: string }[] = [
  { id: "wedding", label: "Wedding", hint: "Haldi to reception", icon: Gem, tint: "rgba(246,196,83,0.28)" },
  { id: "festive", label: "Festive", hint: "Diwali, Eid, Navratri", icon: PartyPopper, tint: "rgba(255,122,89,0.28)" },
  { id: "gala", label: "Cocktail & Gala", hint: "Black tie, evening", icon: Wine, tint: "rgba(214,31,255,0.24)" },
  { id: "party", label: "Night out", hint: "Clubs, concerts", icon: Moon, tint: "rgba(102,69,235,0.34)" },
  { id: "corporate", label: "Work", hint: "Office, interviews", icon: Briefcase, tint: "rgba(31,197,219,0.24)" },
  { id: "date", label: "Date night", hint: "Dinner, drinks", icon: Heart, tint: "rgba(255,79,139,0.28)" },
  { id: "vacation", label: "Vacation", hint: "Beach, city, hills", icon: Plane, tint: "rgba(47,181,168,0.28)" },
  { id: "casual", label: "Casual", hint: "Brunch, weekend", icon: Coffee, tint: "rgba(196,177,250,0.24)" },
];
const WEDDING_EVENTS = ["Haldi", "Mehendi", "Sangeet", "Phere / Wedding", "Reception", "Cocktail"];
const WEDDING_ROLES = ["Bride / Groom", "Immediate Family", "Close Friend", "Guest"];
const WEDDING_DURATIONS = ["1 Day", "2 Days", "3 Days", "4+ Days"];
const FESTIVE_TYPES = ["Diwali", "Eid", "Navratri", "Pooja", "Celebration"];
const SOURCING = [
  { id: "wardrobe_only", label: "My wardrobe", hint: "Only pieces you already own.", plan: "Wardrobe only (Style 100% from your closet)" },
  { id: "mix_match", label: "Mix & match", hint: "Your pieces, plus a few smart buys to finish each look.", plan: "Smart Mix & Match (Match wardrobe with key additions)" },
  { id: "new_purchase", label: "Shop new", hint: "Fresh looks from brands, built around your style.", plan: "Curate New (Fresh brand recommendations)" },
] as const;

const shopLinks = (q: string) => [
  { label: "Myntra", href: `https://www.myntra.com/${encodeURIComponent(q.trim().replace(/\s+/g, "-"))}` },
  { label: "Nykaa Fashion", href: `https://www.nykaafashion.com/catalogsearch/result/?q=${encodeURIComponent(q)}` },
  { label: "Amazon", href: `https://www.amazon.in/s?k=${encodeURIComponent(q)}` },
];

/** One labelled question of the details card. */
function Row({ label, children, first }: { label: string; children: ReactNode; first?: boolean }) {
  return (
    <View style={[styles.qRow, !first && styles.qDivider]}>
      <AppText variant="xs" weight="medium" color={colors.muted}>
        {label}
      </AppText>
      <View style={styles.wrap}>{children}</View>
    </View>
  );
}

export function OccasionPlanner({ items }: { items: WardrobeItem[] }) {
  const { token } = useAuth();
  const [occasion, setOccasion] = useState("wedding");
  const [duration, setDuration] = useState("3 Days");
  const [events, setEvents] = useState<string[]>(["Sangeet", "Phere / Wedding", "Reception"]);
  const [role, setRole] = useState("Close Friend");
  const [festival, setFestival] = useState("Diwali");
  const [sourcing, setSourcing] = useState<string>("mix_match");
  const [moreOpen, setMoreOpen] = useState(false);
  const [location, setLocation] = useState("");
  const [budget, setBudget] = useState("");
  const [dressCode, setDressCode] = useState("");
  const [plan, setPlan] = useState<OccasionPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(true);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const occ = OCCASIONS.find((o) => o.id === occasion) ?? OCCASIONS[0];
  const source = SOURCING.find((s) => s.id === sourcing) ?? SOURCING[1];
  const emptyWardrobe = items.length === 0;

  const toggleEvent = (evt: string) => setEvents((prev) => (prev.includes(evt) ? (prev.length > 1 ? prev.filter((e) => e !== evt) : prev) : [...prev, evt]));

  /** The plan in one line, so it is clear what will be asked for. */
  const summary = [
    occasion === "wedding" ? `${duration.replace(" Days", "-day").replace(" Day", "-day")} wedding` : occasion === "festive" ? festival : occ.label,
    occasion === "wedding" ? `${events.length} ${events.length === 1 ? "ceremony" : "ceremonies"}` : null,
    occasion === "wedding" ? role : null,
    source.label,
    location.trim() || null,
    budget ? `₹${Number(budget).toLocaleString("en-IN")}` : null,
  ].filter(Boolean) as string[];

  const run = async () => {
    if (!token || loading) return;
    setLoading(true);
    setError("");
    setPlan(null);
    setEditing(false);
    const parts: string[] = [`Occasion: ${occ.label}`];
    if (occasion === "wedding") parts.push(`Duration: ${duration}`, `Ceremonies: ${events.join(", ")}`, `Role: ${role}`);
    else if (occasion === "festive") parts.push(`Festive Occasion: ${festival}`);
    parts.push(`Sourcing: ${source.plan}`);
    try {
      setPlan(
        await workspaceApi.planOccasion(token, {
          eventType: occ.label,
          dressCode: dressCode.trim() || undefined,
          location: location.trim() || undefined,
          budget: budget ? Math.round(Number(budget)) : undefined,
          notes: parts.join(" | "),
        })
      );
    } catch {
      setError("We couldn't plan your looks just now. Check your connection and try again.");
      setEditing(true);
    } finally {
      setLoading(false);
    }
  };

  const outfits: PlannedOutfit[] = plan?.outfits?.outfits ?? [];
  const steps = ["Pick the occasion", sourcing === "new_purchase" ? "We put looks together for you" : "We style looks from your wardrobe", "Drape any look on yourself"];

  return (
    <View style={styles.col}>
      {/* What this page does, in three steps. */}
      <View style={styles.steps}>
        {steps.map((t, i) => (
          <View key={t} style={styles.stepItem}>
            <View style={styles.keycap}>
              <AppText variant="micro" color="#c9bcff">
                {i + 1}
              </AppText>
            </View>
            <AppText variant="xs" color={colors.subtle} style={styles.flex}>
              {t}
            </AppText>
          </View>
        ))}
      </View>

      {editing ? (
        <>
          <AppText variant="sm" weight="medium">
            What are you dressing for?
          </AppText>
          <View style={styles.tiles} accessibilityRole="radiogroup">
            {OCCASIONS.map((o) => {
              const active = occasion === o.id;
              const Icon = o.icon;
              return (
                <Pressable key={o.id} onPress={() => setOccasion(o.id)} accessibilityRole="radio" accessibilityState={{ checked: active }} style={[styles.tile, active ? styles.tileOn : styles.tileOff]}>
                  <LinearGradient colors={[o.tint, "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                  <View style={styles.tileTop}>
                    <Icon size={20} color={active ? colors.ink : colors.subtle} strokeWidth={1.75} />
                    {active && (
                      <View style={styles.tick}>
                        <Check size={11} color={colors.chipOnText} strokeWidth={3} />
                      </View>
                    )}
                  </View>
                  <View>
                    <AppText variant="sm" weight="medium">
                      {o.label}
                    </AppText>
                    <AppText variant="micro" color={colors.muted} numberOfLines={1}>
                      {o.hint}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <GlassCard padding={16}>
            {occasion === "wedding" && (
              <>
                <Row label="How many days" first>
                  {WEDDING_DURATIONS.map((d) => (
                    <Chip key={d} size="sm" label={d} selected={duration === d} onPress={() => setDuration(d)} />
                  ))}
                </Row>
                <Row label="Ceremonies to style">
                  {WEDDING_EVENTS.map((evt) => {
                    const on = events.includes(evt);
                    return <Chip key={evt} size="sm" label={evt} selected={on} icon={on ? Check : Plus} onPress={() => toggleEvent(evt)} />;
                  })}
                </Row>
                <Row label="You are">
                  {WEDDING_ROLES.map((r) => (
                    <Chip key={r} size="sm" label={r} selected={role === r} onPress={() => setRole(r)} />
                  ))}
                </Row>
              </>
            )}
            {occasion === "festive" && (
              <Row label="Which festival" first>
                {FESTIVE_TYPES.map((f) => (
                  <Chip key={f} size="sm" label={f} selected={festival === f} onPress={() => setFestival(f)} />
                ))}
              </Row>
            )}
            <Row label="Style me from" first={occasion !== "wedding" && occasion !== "festive"}>
              {SOURCING.map((s) => (
                <Chip key={s.id} size="sm" label={s.label} selected={sourcing === s.id} onPress={() => setSourcing(s.id)} />
              ))}
              <AppText variant="xs" color={colors.muted} style={styles.full}>
                {source.hint}
              </AppText>
            </Row>

            <View style={styles.qDivider}>
              <Pressable onPress={() => setMoreOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: moreOpen }} style={styles.more}>
                <ChevronDown size={16} color={colors.accentBright} style={moreOpen ? styles.flip : undefined} />
                <AppText variant="xs" weight="medium" color={colors.accentBright}>
                  {moreOpen ? "Fewer details" : "Add city, budget or dress code (optional)"}
                </AppText>
              </Pressable>
              {moreOpen && (
                <View style={styles.fields}>
                  <View style={styles.input}>
                    <MapPin size={16} color={colors.muted} />
                    <TextInput value={location} onChangeText={setLocation} maxLength={80} placeholder="City" placeholderTextColor={colors.muted} style={styles.inputText} accessibilityLabel="City" />
                  </View>
                  <View style={styles.input}>
                    <AppText variant="sm" color={colors.muted}>
                      ₹
                    </AppText>
                    <TextInput value={budget} onChangeText={(v) => setBudget(v.replace(/[^0-9]/g, ""))} keyboardType="number-pad" placeholder="Budget" placeholderTextColor={colors.muted} style={styles.inputText} accessibilityLabel="Budget in rupees" />
                  </View>
                  <View style={styles.input}>
                    <TextInput value={dressCode} onChangeText={setDressCode} maxLength={120} placeholder="Dress code, e.g. Pastel" placeholderTextColor={colors.muted} style={styles.inputText} accessibilityLabel="Dress code" />
                  </View>
                </View>
              )}
            </View>
          </GlassCard>

          {emptyWardrobe && sourcing !== "new_purchase" && (
            <Pressable onPress={() => router.navigate("/wardrobe")} style={styles.warn} accessibilityRole="link">
              <AppText variant="sm" color={colors.inkSoft}>
                Your wardrobe is empty, so the looks will be suggestions to buy.{" "}
                <AppText variant="sm" weight="medium" color="#f6c453">
                  Add your clothes →
                </AppText>
              </AppText>
            </Pressable>
          )}

          {error ? <Notice tone="error">{error}</Notice> : null}

          <GlassCard padding={14}>
            <AppText variant="sm" color={colors.subtle}>
              <AppText variant="sm" color={colors.muted}>
                Planning:{" "}
              </AppText>
              {summary.join(" · ")}
              {!emptyWardrobe && sourcing !== "new_purchase" ? (
                <AppText variant="sm" color={colors.muted}>
                  {" "}
                  · from {items.length} of your pieces
                </AppText>
              ) : null}
            </AppText>
            <Button size="lg" fullWidth icon={Sparkles} onPress={run} disabled={!token} style={styles.go}>
              Plan my outfits
            </Button>
          </GlassCard>
        </>
      ) : (
        <View style={styles.collapsed}>
          <View style={styles.keycapLg}>
            <occ.icon size={16} color="#c9bcff" strokeWidth={1.75} />
          </View>
          <AppText variant="sm" numberOfLines={2} style={styles.flex}>
            {summary.join(" · ")}
          </AppText>
          <Pressable onPress={() => setEditing(true)} disabled={loading} accessibilityRole="button" style={[styles.change, loading && styles.dim]}>
            <Pencil size={13} color={colors.ink} />
            <AppText variant="xs" weight="medium">
              Change
            </AppText>
          </Pressable>
        </View>
      )}

      {/* Results */}
      {loading && (
        <View style={styles.loadingRow}>
          <ActivityIndicator color={colors.accentBright} size="small" />
          <AppText variant="sm" color={colors.subtle} style={styles.flex}>
            Styling your {occ.label.toLowerCase()} looks… this takes about half a minute.
          </AppText>
        </View>
      )}

      {!loading && plan && (
        <View style={styles.resultsHead}>
          <AppText variant="title" weight="medium">
            {outfits.length > 0 ? `${outfits.length} ${outfits.length === 1 ? "look" : "looks"} for you` : "Your plan"}
          </AppText>
          <Pressable onPress={run} hitSlop={8} accessibilityRole="button">
            <AppText variant="xs" weight="medium" color={colors.accentBright}>
              Try different looks
            </AppText>
          </Pressable>
        </View>
      )}

      {!loading && plan && outfits.length === 0 && (
        <GlassCard>
          <AppText variant="sm" color={colors.subtle}>
            {plan.raw}
          </AppText>
        </GlassCard>
      )}

      {!loading && plan?.styleGuide && plan.styleGuide.length > 0 && (
        <View style={styles.wrap}>
          <AppText variant="xs" color={colors.muted}>
            Style rules applied
          </AppText>
          {plan.styleGuide.map((rule) => (
            <View key={rule} style={styles.rule}>
              <AppText variant="micro" color={colors.subtle}>
                {rule}
              </AppText>
            </View>
          ))}
        </View>
      )}

      {!loading &&
        outfits.map((outfit, idx) => {
          const pieces = (outfit.itemIds ?? []).map((id) => byId.get(id)).filter((p): p is WardrobeItem => Boolean(p));
          const missing =
            typeof outfit.missing === "string"
              ? outfit.missing
                ? [{ item: outfit.missing.replace(/^Missing:\s*/i, ""), searchQuery: outfit.missing.replace(/^Missing:\s*/i, "") }]
                : []
              : outfit.missing ?? [];
          return (
            <GlassCard key={idx}>
              <View style={styles.outfitHead}>
                <View style={styles.num}>
                  <AppText variant="micro">{idx + 1}</AppText>
                </View>
                <AppText variant="body" weight="medium" numberOfLines={1} style={styles.flex}>
                  {outfit.name || `Look ${idx + 1}`}
                </AppText>
                {outfit.confidence != null && (
                  <View style={styles.match}>
                    <AppText variant="micro" weight="medium" color="#f6c453">
                      {Math.round(outfit.confidence)}% match
                    </AppText>
                  </View>
                )}
              </View>
              {pieces.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pieces}>
                  {pieces.map((p) => (
                    <View key={p.id} style={styles.pieceCol}>
                      <View style={styles.piece}>
                        <Photo src={p.image} alt={p.name} fit="contain" style={StyleSheet.absoluteFill} />
                      </View>
                      <AppText variant="micro" color={colors.subtle} numberOfLines={1}>
                        {p.name}
                      </AppText>
                    </View>
                  ))}
                </ScrollView>
              ) : (
                <View style={[styles.row, styles.gapTop]}>
                  <Layers size={15} color={colors.muted} />
                  <AppText variant="xs" color={colors.muted}>
                    Built from pieces to buy
                  </AppText>
                </View>
              )}
              {outfit.why ? (
                <AppText variant="sm" color={colors.subtle} style={styles.gapTop}>
                  {outfit.why}
                </AppText>
              ) : null}
              {missing.length > 0 && (
                <View style={styles.missing}>
                  <AppText variant="xs" weight="medium" color="#f6c453">
                    To complete the look
                  </AppText>
                  {missing.map((m, mIdx) => (
                    <View key={mIdx} style={styles.missingRow}>
                      <AppText variant="sm">{m.item}</AppText>
                      <View style={styles.wrap}>
                        {shopLinks(m.searchQuery || m.item).map((sl) => (
                          <Chip key={sl.label} size="sm" label={sl.label} onPress={() => openExternal(sl.href)} />
                        ))}
                      </View>
                    </View>
                  ))}
                </View>
              )}
              {pieces[0] && (
                <Button fullWidth icon={Shirt} style={styles.gapTop} onPress={() => router.navigate({ pathname: "/drape", params: { item: pieces[0].id } })}>
                  Drape this look
                </Button>
              )}
            </GlassCard>
          );
        })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  full: { width: "100%" },
  dim: { opacity: 0.5 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  col: { gap: 14 },
  wrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  steps: { gap: 6 },
  stepItem: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.lineSoft, backgroundColor: "rgba(255,255,255,0.02)", paddingHorizontal: 10, paddingVertical: 7 },
  keycap: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(201,188,255,0.3)", backgroundColor: "rgba(102,69,235,0.15)" },
  keycapLg: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(201,188,255,0.3)", backgroundColor: "rgba(102,69,235,0.15)" },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { width: "48%", flexGrow: 1, minHeight: 92, justifyContent: "space-between", borderRadius: radius.card, borderWidth: 1, padding: 12, overflow: "hidden", backgroundColor: colors.surface },
  tileOn: { borderColor: "rgba(127,98,246,0.75)", backgroundColor: "rgba(102,69,235,0.15)" },
  tileOff: { borderColor: colors.line },
  tileTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  tick: { width: 20, height: 20, borderRadius: 10, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  qRow: { gap: 10, paddingVertical: 12 },
  qDivider: { borderTopWidth: 1, borderTopColor: colors.lineSoft },
  more: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 12 },
  flip: { transform: [{ rotate: "180deg" }] },
  fields: { gap: 10, paddingBottom: 4 },
  input: { height: 46, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", backgroundColor: "rgba(255,255,255,0.04)", paddingHorizontal: 16 },
  inputText: { flex: 1, color: colors.ink, fontFamily: fonts.regular, fontSize: 16 },
  warn: { borderRadius: radius.card, borderWidth: 1, borderColor: "rgba(246,196,83,0.25)", backgroundColor: "rgba(246,196,83,0.06)", padding: 12 },
  go: { marginTop: 12 },
  collapsed: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: radius.panel, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 10, paddingLeft: 12 },
  change: { height: 36, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.lineStrong, paddingHorizontal: 12 },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  resultsHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 4 },
  rule: { borderRadius: radius.pill, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", backgroundColor: "rgba(255,255,255,0.04)", paddingHorizontal: 10, paddingVertical: 4 },
  outfitHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center" },
  match: { borderRadius: radius.pill, borderWidth: 1, borderColor: "rgba(246,196,83,0.3)", backgroundColor: "rgba(246,196,83,0.15)", paddingHorizontal: 10, paddingVertical: 4 },
  pieces: { gap: 12, marginTop: 14 },
  pieceCol: { width: 96, gap: 6 },
  piece: { aspectRatio: 3 / 4, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", backgroundColor: "#13122e" },
  gapTop: { marginTop: 14 },
  missing: { marginTop: 14, gap: 10, borderRadius: radius.card, borderWidth: 1, borderColor: "rgba(246,196,83,0.2)", backgroundColor: "rgba(246,196,83,0.06)", padding: 14 },
  missingRow: { gap: 6 },
});
