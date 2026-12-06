import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import background from '../../assets/images/me-background.webp';

/** One bundled photograph shared by Me and the React startup cover. */
export function CharacterBackdrop({
  height,
  loading = false,
  onLoadEnd,
}: {
  height?: number;
  loading?: boolean;
  onLoadEnd?: () => void;
}) {
  return (
    <View
      pointerEvents="none"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[s.artwork, height === undefined ? s.fill : { height }]}
    >
      <Image
        source={background}
        onLoadEnd={onLoadEnd}
        contentFit="cover"
        contentPosition="top center"
        cachePolicy="memory-disk"
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={
          loading
            ? [
                '#11111240',
                '#11111208',
                '#11111220',
                '#11111280',
                '#111112e0',
                '#111112',
              ]
            : [
                '#141318d9',
                '#14131899',
                '#14131800',
                '#14131800',
                '#141318b8',
                '#141318f5',
                '#141318',
              ]
        }
        locations={
          loading
            ? [0, 0.2, 0.38, 0.6, 0.84, 1]
            : [0, 0.12, 0.22, 0.38, 0.62, 0.85, 1]
        }
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

const s = StyleSheet.create({
  artwork: { position: 'absolute', left: 0, right: 0, top: 0 },
  fill: { bottom: 0 },
});
