import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { CharacterAvatar } from '../components/CharacterAvatar';

/** Reuse the live Discover artwork and its focus-aware native image cache. */
export function PremiumBanner({
  coverUrl,
  onPress,
}: {
  coverUrl?: string;
  onPress(): void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Explore Tempta Premium"
      style={({ pressed }) => [s.banner, pressed && s.pressed]}
    >
      <View
        style={s.portrait}
        pointerEvents="none"
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {coverUrl && <CharacterAvatar uri={coverUrl} focus={0} />}
      </View>
      <LinearGradient
        pointerEvents="none"
        colors={['#14131800', '#14131800', '#141318a6', '#141318', '#141318']}
        locations={[0, 0.24, 0.5, 0.72, 1]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        pointerEvents="none"
        colors={['#141318', '#14131800', '#14131800', '#141318']}
        locations={[0, 0.12, 0.68, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={s.copy}>
        <Text
          style={s.title}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          PREMIUM
        </Text>
        <View style={s.action}>
          <Text style={s.actionText}>Explore</Text>
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  banner: {
    height: 200,
    marginTop: 8,
    overflow: 'hidden',
    backgroundColor: '#141318',
  },
  portrait: { position: 'absolute', left: 0, top: 0, bottom: 0, width: '76%' },
  copy: {
    flex: 1,
    marginLeft: '43%',
    paddingLeft: 10,
    paddingRight: 18,
    paddingVertical: 22,
    justifyContent: 'center',
    gap: 16,
  },
  title: { color: '#fff', fontSize: 32, lineHeight: 38, fontWeight: '900' },
  action: {
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#ffb326',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { color: '#291400', fontSize: 16, fontWeight: '800' },
  pressed: { opacity: 0.8 },
});
