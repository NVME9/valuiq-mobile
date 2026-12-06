// CoachMarkPointer.tsx — one step of the guided first-scan tour: a bouncing
// pointing-hand + tooltip anchored to a REAL control via a `position:
// "relative"` parent (ScannerScreen places this as an absolutely-positioned
// sibling right next to the shutter/range/share elements, never a
// standalone overlay screen). pointerEvents="box-none" on every wrapping
// view means the empty space this occupies never swallows a tap meant for
// the real control underneath - only the "Got it"/"Skip tour" text itself
// is tappable.
import React, { useEffect, useRef } from "react";
import { Animated, Easing, Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { C } from "../lib/theme";

interface Props {
  text: string;
  // "above": tooltip sits above the target, hand points down at it (use
  // when the target is near the bottom of the screen, nothing below it).
  // "below": tooltip sits below the target, hand points up at it.
  placement: "above" | "below";
  onSkip: () => void;
  // Omit for a step that advances on its own once the user acts on the
  // real control (e.g. the shutter) rather than via its own button.
  onDismiss?: () => void;
  dismissLabel?: string;
}

export default function CoachMarkPointer({ text, placement, onSkip, onDismiss, dismissLabel = "Got it" }: Props) {
  const bounce = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounce, { toValue: 1, duration: 550, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(bounce, { toValue: 0, duration: 550, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [bounce]);

  const translateY = bounce.interpolate({
    inputRange: [0, 1],
    outputRange: placement === "above" ? [0, 8] : [0, -8],
  });

  const hand = (
    <Animated.Text key="hand" style={[s.hand, { transform: [{ translateY }] }]} pointerEvents="none">
      {placement === "above" ? "👇" : "☝️"}
    </Animated.Text>
  );
  const bubble = (
    <View key="bubble" style={s.bubble}>
      <Text style={s.bubbleText}>{text}</Text>
      <View style={s.actionsRow}>
        {onDismiss && (
          <TouchableOpacity onPress={onDismiss} style={s.actionBtn} activeOpacity={0.85}>
            <Text style={s.gotItText}>{dismissLabel}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={onSkip} style={s.actionBtn} activeOpacity={0.7}>
          <Text style={s.skipText}>Skip tour</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View pointerEvents="box-none" style={[s.wrap, placement === "above" ? s.above : s.below]}>
      {placement === "below" ? hand : bubble}
      {placement === "below" ? bubble : hand}
    </View>
  );
}

const s = StyleSheet.create({
  wrap:     { position: "absolute", left: 0, right: 0, alignItems: "center", zIndex: 50 },
  above:    { bottom: "100%", marginBottom: 8 },
  below:    { top: "100%", marginTop: 8 },
  hand:     { fontSize: 30, textAlign: "center" },
  bubble:   { backgroundColor: C.green, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, maxWidth: 240, alignItems: "center" },
  bubbleText: { color: C.greenDark, fontSize: 13.5, fontWeight: "800", textAlign: "center" },
  actionsRow: { flexDirection: "row", gap: 16, marginTop: 8 },
  actionBtn:  { paddingHorizontal: 4, paddingVertical: 4 },
  gotItText:  { color: C.greenDark, fontSize: 12.5, fontWeight: "900", textDecorationLine: "underline" },
  skipText:   { color: C.greenDark, fontSize: 12, fontWeight: "700", opacity: 0.75 },
});
