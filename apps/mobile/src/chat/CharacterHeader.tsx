import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Character, CharacterProgress } from '@companion/shared';
import { DiscoverIcon } from '../discover/Icons';
import { DiamondButton } from '../components/DiamondButton';
import { CharacterAvatar } from '../components/CharacterAvatar';
import { Portrait } from '../onboarding/Portrait';
import { chatStyles as s } from './styles';
import { levelProgress } from './level-progress';
import { LevelProgressRing } from './LevelProgressRing';
export type DisplayCharacter = Character & { portraitIndex?: number };
export function CharacterHeader({
  character,
  preview = false,
  onBack,
  onCharacter,
  onDiamonds,
  onAction,
  action = 'gallery',
  previewLevel,
  level = previewLevel,
  progress,
  balance,
}: {
  character?: DisplayCharacter;
  preview?: boolean;
  onBack: () => void;
  onCharacter?: () => void;
  onDiamonds?: () => void;
  onAction?: () => void;
  action?: 'gallery' | 'chat';
  previewLevel?: number;
  level?: number;
  progress?: CharacterProgress;
  balance?: number;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = width < 360 || height < 700;
  const name = character?.name ?? 'AI companion';
  const displayedLevel = progress?.level ?? level;
  const growth = levelProgress(progress);
  return (
    <View
      style={[
        s.header,
        { paddingTop: Math.max(insets.top, compact ? 16 : 32) + 10 },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          action === 'gallery' ? 'Back to Discover' : 'Back to chat'
        }
        onPress={onBack}
        style={s.back}
        hitSlop={{ left: 4, right: 4 }}
      >
        <DiscoverIcon name="back" color="#ff0050" size={28} strokeWidth={2.2} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`About ${name}${growth.label ? `. ${growth.label}` : ''}`}
        disabled={!onCharacter}
        onPress={onCharacter}
      >
        <View style={[local.avatarRing, compact && local.avatarRingCompact]}>
          <View style={[s.avatar, compact && s.avatarCompact]}>
            {character?.coverUrl ? (
              <CharacterAvatar
                uri={character.coverUrl}
                focus={character.avatarFocusY}
                label={`${name} avatar`}
              />
            ) : character?.portraitIndex !== undefined ? (
              <Portrait
                index={character.portraitIndex}
                style={StyleSheet.absoluteFill}
              />
            ) : (
              <DiscoverIcon name="person" size={27} color="#b7a5a2" />
            )}
          </View>
          <LevelProgressRing
            fraction={growth.fraction}
            size={compact ? 58 : 72}
          />
        </View>
        {displayedLevel !== undefined && (
          <View
            accessibilityLabel={`${preview ? 'Preview level' : 'Level'} ${displayedLevel}`}
            style={local.level}
          >
            <Text style={local.levelText}>{displayedLevel}</Text>
          </View>
        )}
      </Pressable>
      <View style={s.headerTitle}>
        <Text accessibilityRole="header" numberOfLines={1} style={s.title}>
          {name}
        </Text>
        {character?.archetype && (
          <View style={s.archetype}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={s.archetypeText}
            >
              {character.archetype}
            </Text>
          </View>
        )}
      </View>
      {onDiamonds && (
        <DiamondButton
          onPress={onDiamonds}
          balance={preview ? undefined : balance}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          action === 'gallery' ? 'Open gallery' : 'Return to chat'
        }
        disabled={!onAction}
        onPress={onAction}
        style={s.photoTouch}
      >
        <View style={s.photoIcon}>
          <DiscoverIcon
            name={action === 'gallery' ? 'photo' : 'chat'}
            size={20}
            filled={action === 'chat'}
          />
        </View>
      </Pressable>
    </View>
  );
}
const local = StyleSheet.create({
  avatarRing: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRingCompact: { width: 58, height: 58 },
  level: {
    position: 'absolute',
    zIndex: 1,
    bottom: -5,
    alignSelf: 'center',
    minWidth: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: '#ff2c0b',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  levelText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
