// CoachMarkPointer.tsx — one step of the guided first-scan tour: a bouncing
// pointing-hand + wide tooltip card, anchored to a REAL control via a
// `position: "relative"` parent (ScannerScreen places this as an
// absolutely-positioned sibling right next to the shutter/Next/Analyze/
// range/share elements, never a standalone overlay screen).
// pointerEvents="box-none" on every wrapping view means the empty space
// this occupies never swallows a tap meant for the real control underneath
// - only the "Got it"/"Skip tour" text itself is tappable.
//
// TWO-PART SPLIT (fixes the 45px-wide, one-word-per-line tooltip bug): the
// hand MUST stay tight against the real control (so it never covers it,
// just sits beside/above it), but the tooltip card MUST be a fixed, wide
// (screen width - 32, capped at 340) card - and a card that wide, if
// centered on a narrow 74px control (the shutter) or a control sitting off
// to one side of the screen (the "Next ->" button), would either overflow
// in a lopsided way or stay comically narrow if simply inlined where the
// hand lives (an absolutely-positioned child centers on, and is initially
// width-constrained by, whatever box it's rendered inside). `part="hand"`
// and `part="card"` let the caller render each piece inside a DIFFERENT
// `position: "relative"` ancestor - the hand inside the control's own tiny
// box, the card inside a wider ancestor (e.g. the whole camera-controls row)
// that is actually centered on the screen. `part="both"` (default) keeps
// the original single-box behavior for controls that are already
// screen-centered or full-width (Analyze Now, the sold-range card, the
// Share button) where no such split is needed.
//
// SKIP-IN-CARD (2026-12-07, real-device tour fix): "Skip tour" used to be
// its own floating pill BELOW the card, a second absolutely-positioned box
// with its own place to drift off-screen or over real controls (this is
// exactly what happened on the results screen - see ScannerScreen's own
// results-step comment). It now lives INSIDE the bubble, under the text,
// right next to "Got it" - one box, so it can never separate from the card
// and overlap something else, and it's always reachable wherever the card
// itself ends up.
import React, { useEffect, useRef } from "react";
import { Animated, Dimensions, Easing, Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { C } from "../lib/theme";

const { width: SCREEN_W } = Dimensions.get("window");
// Explicit width so the card can never shrink-wrap to its parent's box -
// screen width minus 32px of side margin, capped at 340 on wider phones.
const CARD_W = Math.min(SCREEN_W - 32, 340);

interface Props {
  // Omit entirely for part="hand" (no text is rendered there).
  text?: string;
  // "above": card/hand sit above the target, hand points down at it (use
  // when the target is near the bottom of the screen, nothing below it).
  // "below": card/hand sit below the target, hand points up at it.
  placement: "above" | "below";
  onSkip: () => void;
  // Omit for a step that advances on its own once the user acts on the
  // real control (e.g. the shutter, Next, Analyze Now) rather than via its
  // own button.
  onDismiss?: () => void;
  dismissLabel?: string;
  // "both" (default): hand + card together, same box - fine for a control
  // that's already screen-centered or full-width.
  // "hand"/"card": render only that piece, so the caller can anchor the
  // card to a wider/better-centered ancestor than the control itself - see
  // this file's header comment.
  part?: "both" | "hand" | "card";
  // Extra px pushing the card further from the target beyond the default
  // 8px - needed when the card is anchored to a row-level ancestor that
  // also contains a separately-anchored "hand" instance, so the wide card
  // clears the hand instead of sitting behind it.
  anchorOffset?: number;
}

export default function CoachMarkPointer({ text = "", placement, onSkip, onDismiss, dismissLabel = "Got it", part = "both", anchorOffset = 8 }: Props) {
  const bounce = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (part === "card") return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounce, { toValue: 1, duration: 550, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(bounce, { toValue: 0, duration: 550, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [bounce, part]);

  const translateY = bounce.interpolate({
    inputRange: [0, 1],
    outputRange: placement === "above" ? [0, 8] : [0, -8],
  });

  const hand = part !== "card" ? (
    <Animated.Text key="hand" style={[s.hand, { transform: [{ translateY }] }]} pointerEvents="none">
      {placement === "above" ? "👇" : "☝️"}
    </Animated.Text>
  ) : null;

  const card = part !== "hand" ? (
    <View key="card" style={s.cardBlock}>
      <View style={s.bubble}>
        <Text style={s.bubbleText}>{text}</Text>
        <View style={s.actionRow}>
          {onDismiss ? (
            <TouchableOpacity onPress={onDismiss} style={s.actionBtn} activeOpacity={0.85}>
              <Text style={s.gotItText}>{dismissLabel}</Text>
            </TouchableOpacity>
          ) : <View />}
          <TouchableOpacity onPress={onSkip} style={s.skipBtn} activeOpacity={0.7}>
            <Text style={s.skipText}>Skip tour</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  ) : null;

  const anchorStyle = placement === "above" ? { bottom: "100%" as const, marginBottom: anchorOffset } : { top: "100%" as const, marginTop: anchorOffset };

  return (
    <View pointerEvents="box-none" style={[s.wrap, anchorStyle]}>
      {placement === "below" ? hand : card}
      {placement === "below" ? card : hand}
    </View>
  );
}

const s = StyleSheet.create({
  wrap:     { position: "absolute", left: 0, right: 0, alignItems: "center", zIndex: 50 },
  hand:     { fontSize: 30, textAlign: "center" },
  cardBlock:{ alignItems: "center" },
  // Explicit width, never content-driven - this is the fix for the tooltip
  // collapsing to ~45px and wrapping one word-fragment per line when its
  // parent box (e.g. the 74px shutter) is narrower than the text.
  bubble:   { width: CARD_W, backgroundColor: C.green, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13, alignItems: "flex-start" },
  bubbleText: { color: C.greenDark, fontSize: 16, fontWeight: "800", textAlign: "left" },
  // Got it / Skip tour sit side by side, both inside the bubble - see the
  // SKIP-IN-CARD comment at the top of this file.
  actionRow:  { marginTop: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", width: "100%" },
  actionBtn:  { paddingVertical: 2 },
  gotItText:  { color: C.greenDark, fontSize: 13.5, fontWeight: "900", textDecorationLine: "underline" },
  skipBtn:    { paddingVertical: 2 },
  skipText:   { color: C.greenDark, fontSize: 12.5, fontWeight: "700", textDecorationLine: "underline", opacity: 0.8 },
});
