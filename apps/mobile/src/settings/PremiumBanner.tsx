import { Pressable, StyleSheet, Text, View } from 'react-native';

/** Membership entry over the page's shared photographic background. */
export function PremiumBanner({ onPress }: { onPress(): void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Join Tempta Premium"
      style={({ pressed }) => [s.banner, pressed && s.pressed]}
    >
      <Text
        style={s.title}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
      >
        PREMIUM
      </Text>
      <View style={s.action}>
        <Text style={s.actionText}>JOIN</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  banner: {
    minHeight: 64,
    marginHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  title: {
    flexShrink: 1,
    color: '#fff',
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '900',
  },
  action: {
    minWidth: 100,
    minHeight: 44,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 24,
    backgroundColor: '#ffb326',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { color: '#20150b', fontSize: 18, fontWeight: '900' },
  pressed: { opacity: 0.8 },
});
