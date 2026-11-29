import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type FlatListProps,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Portrait } from '../onboarding/Portrait';
import { DiamondButton } from '../components/DiamondButton';
import { DiscoverIcon } from './Icons';
import { adjacentCharacter, browseIndex } from './browse-model';
import type { DiscoverCharacter } from './model';
import { browseStyles as s } from './browse-styles';

function Cover({ character }: { character: DiscoverCharacter }) {
  if (character.coverUrl)
    return (
      <Image
        source={{ uri: character.coverUrl }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
        recyclingKey={`${character.id}:${character.coverUrl}`}
        accessibilityLabel={`${character.name} cover`}
      />
    );
  if (character.portraitIndex !== undefined)
    return (
      <Portrait
        index={character.portraitIndex}
        style={StyleSheet.absoluteFill}
      />
    );
  return (
    <View style={s.placeholder}>
      <DiscoverIcon name="person" size={52} color="#70616b" />
    </View>
  );
}
export function CharacterBrowser({
  items,
  selectedId,
  onSelect,
  onOpen,
  chattingIds,
  loading = false,
  unavailable = false,
  failureMessage,
  supportText,
  onRetry,
  balance,
  onDiamonds,
  onPremium,
}: {
  items: readonly DiscoverCharacter[];
  selectedId: string | null;
  onSelect(id: string): void;
  onOpen(character: DiscoverCharacter): void;
  chattingIds: ReadonlySet<string>;
  loading?: boolean;
  unavailable?: boolean;
  failureMessage?: string;
  supportText?: string;
  onRetry(): void;
  balance?: number;
  onDiamonds(): void;
  onPremium(): void;
}) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'cards' | 'all'>('cards');
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const list = useRef<FlatList<DiscoverCharacter>>(null);
  const scrollTarget = useRef<string | null>(null);
  const select = useRef(onSelect);
  select.current = onSelect;
  const source = useRef(items);
  source.current = items;
  const viewable = useRef<
    NonNullable<FlatListProps<DiscoverCharacter>['onViewableItemsChanged']>
  >(({ viewableItems }) => {
    const index = viewableItems.find((item) => item.isViewable)?.index;
    const visible = index == null ? undefined : source.current[index];
    if (
      !visible ||
      (scrollTarget.current && scrollTarget.current !== visible.id)
    )
      return;
    scrollTarget.current = null;
    select.current(visible.id);
  }).current;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 70 }).current;
  const index = browseIndex(items, selectedId);
  const current = items[index];
  const previous = adjacentCharacter(items, selectedId, -1),
    next = adjacentCharacter(items, selectedId, 1);
  useEffect(() => {
    const urls = [current?.coverUrl, previous?.coverUrl, next?.coverUrl].filter(
      (url): url is string => !!url,
    );
    if (urls.length)
      void Image.prefetch([...new Set(urls)], {
        cachePolicy: 'memory-disk',
      }).catch(() => undefined);
  }, [current?.coverUrl, previous?.coverUrl, next?.coverUrl]);
  const headerTop = Math.max(insets.top, 14) + 8;
  const contentTop = headerTop + 104;
  const compact = viewport.height < 610;
  function move(direction: -1 | 1) {
    const target = adjacentCharacter(items, selectedId, direction);
    if (!target || items.length < 2) return;
    const targetIndex = browseIndex(items, target.id);
    scrollTarget.current = target.id;
    onSelect(target.id);
    list.current?.scrollToIndex({ index: targetIndex, animated: false });
  }
  return (
    <SafeAreaView edges={['left', 'right']} style={s.screen}>
      <View
        style={s.body}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setViewport((old) =>
            old.width === width && old.height === height
              ? old
              : { width, height },
          );
        }}
      >
        {loading ? (
          <View style={s.state}>
            <ActivityIndicator
              color="#ff351c"
              accessibilityLabel="Loading characters"
            />
          </View>
        ) : unavailable ? (
          <View style={s.state}>
            <DiscoverIcon name="info" color="#978c93" size={32} />
            <Text style={s.stateTitle}>Unable to load characters.</Text>
            <Text style={s.stateText}>{failureMessage}</Text>
            {!!supportText && (
              <Text style={s.stateText}>Support: {supportText}</Text>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={onRetry}
              style={s.retry}
            >
              <Text style={s.primaryText}>Try again</Text>
            </Pressable>
          </View>
        ) : !items.length ? (
          <View style={s.state}>
            <DiscoverIcon name="heart" color="#8c7d85" size={32} />
            <Text style={s.stateTitle}>No characters yet.</Text>
          </View>
        ) : (
          viewport.width > 0 &&
          (mode === 'cards' ? (
            <FlatList
              key={`cards:${viewport.width}:${items.map((item) => item.id).join(',')}`}
              ref={list}
              data={items}
              keyExtractor={(item) => item.id}
              horizontal
              pagingEnabled
              initialScrollIndex={index}
              getItemLayout={(_, i) => ({
                length: viewport.width,
                offset: viewport.width * i,
                index: i,
              })}
              showsHorizontalScrollIndicator={false}
              onViewableItemsChanged={viewable}
              viewabilityConfig={viewabilityConfig}
              onScrollBeginDrag={() => {
                scrollTarget.current = null;
              }}
              initialNumToRender={2}
              maxToRenderPerBatch={2}
              windowSize={3}
              renderItem={({ item }) => (
                <View
                  style={[
                    s.card,
                    { width: viewport.width, height: viewport.height },
                  ]}
                >
                  <Cover character={item} />
                  <LinearGradient
                    pointerEvents="none"
                    colors={[
                      '#00000072',
                      '#00000000',
                      '#00000025',
                      '#000000eb',
                      '#000',
                    ]}
                    locations={[0, 0.28, 0.5, 0.8, 1]}
                    style={StyleSheet.absoluteFill}
                  />
                  <View style={[s.cardContent, { paddingTop: contentTop }]}>
                    <ScrollView
                      style={s.copyScroll}
                      contentContainerStyle={s.copy}
                      showsVerticalScrollIndicator={false}
                    >
                      {chattingIds.has(item.id) && (
                        <Text style={s.chatBadge}>In your chats</Text>
                      )}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`About ${item.name}`}
                        onPress={() => onOpen(item)}
                      >
                        <Text
                          accessibilityRole="header"
                          style={[s.name, compact && s.nameCompact]}
                          numberOfLines={2}
                        >
                          {item.name}
                        </Text>
                        {!!item.archetype && (
                          <Text style={s.role} numberOfLines={2}>
                            {item.archetype}
                          </Text>
                        )}
                      </Pressable>
                      {!!item.bio && (
                        <Text style={s.bio} numberOfLines={compact ? 2 : 3}>
                          {item.bio}
                        </Text>
                      )}
                      <View style={s.tags}>
                        {[...new Set(item.tags)].slice(0, 3).map((tag) => (
                          <View key={tag} style={s.tag}>
                            <Text style={s.tagText} numberOfLines={1}>
                              #{tag.replace(/^#+/, '')}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </ScrollView>
                    <View style={s.controls}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Previous character"
                        disabled={items.length < 2}
                        onPress={() => move(-1)}
                        style={({ pressed }) => [
                          s.arrow,
                          pressed && s.pressed,
                          items.length < 2 && s.disabled,
                        ]}
                      >
                        <DiscoverIcon name="back" size={23} />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`View ${item.name} profile`}
                        onPress={() => onOpen(item)}
                        style={({ pressed }) => [
                          s.profile,
                          pressed && s.pressed,
                        ]}
                      >
                        <Text style={s.primaryText}>VIEW PROFILE</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Next character"
                        disabled={items.length < 2}
                        onPress={() => move(1)}
                        style={({ pressed }) => [
                          s.arrow,
                          pressed && s.pressed,
                          items.length < 2 && s.disabled,
                        ]}
                      >
                        <View style={s.flip}>
                          <DiscoverIcon name="back" size={23} />
                        </View>
                      </Pressable>
                    </View>
                  </View>
                </View>
              )}
            />
          ) : (
            <FlatList
              key={`grid:${viewport.width}`}
              data={items}
              numColumns={2}
              keyExtractor={(item) => item.id}
              contentContainerStyle={[s.grid, { paddingTop: contentTop }]}
              columnWrapperStyle={s.gridRow}
              initialNumToRender={6}
              maxToRenderPerBatch={6}
              windowSize={5}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`View ${item.name} profile${chattingIds.has(item.id) ? ', in your chats' : ''}`}
                  onPress={() => {
                    onSelect(item.id);
                    onOpen(item);
                  }}
                  style={({ pressed }) => [
                    s.gridCard,
                    { width: Math.max(0, (viewport.width - 44) / 2) },
                    pressed && s.pressed,
                  ]}
                >
                  <View style={s.gridCover}>
                    <Cover character={item} />
                    {chattingIds.has(item.id) && (
                      <View style={s.gridBadge}>
                        <DiscoverIcon name="chat" size={14} />
                        <Text style={s.gridBadgeText}>Chatting</Text>
                      </View>
                    )}
                  </View>
                  <Text style={s.gridName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {!!item.archetype && (
                    <Text style={s.gridRole} numberOfLines={2}>
                      {item.archetype}
                    </Text>
                  )}
                </Pressable>
              )}
            />
          ))
        )}
        {mode === 'all' && (
          <View
            pointerEvents="none"
            style={[s.gridHeaderBackdrop, { height: contentTop - 8 }]}
          />
        )}
        <View pointerEvents="box-none" style={[s.header, { top: headerTop }]}>
          <View style={s.headerRow}>
            <Text accessibilityRole="header" style={s.title}>
              Discover
            </Text>
            <View style={s.headerActions}>
              <DiamondButton balance={balance} onPress={onDiamonds} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="View Premium"
                onPress={onPremium}
                style={({ pressed }) => [s.premium, pressed && s.pressed]}
              >
                <DiscoverIcon name="crown" color="#ffd54c" size={25} filled />
              </Pressable>
            </View>
          </View>
          {!loading && !unavailable && items.length > 0 && (
            <View style={s.toolbar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  mode === 'cards'
                    ? 'View all characters'
                    : 'Return to character cards'
                }
                onPress={() => {
                  scrollTarget.current = null;
                  setMode(mode === 'cards' ? 'all' : 'cards');
                }}
                style={({ pressed }) => [s.modeButton, pressed && s.pressed]}
              >
                <DiscoverIcon
                  name={mode === 'cards' ? 'cards' : 'back'}
                  size={18}
                />
                <Text style={s.modeText}>
                  {mode === 'cards' ? 'View all' : 'Cards'}
                </Text>
              </Pressable>
              <Text accessibilityLiveRegion="polite" style={s.count}>
                {mode === 'cards'
                  ? `${index + 1} / ${items.length}`
                  : `${items.length} characters`}
              </Text>
            </View>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}
