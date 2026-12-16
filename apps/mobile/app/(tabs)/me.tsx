import Constants from 'expo-constants';
import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { canResetTestGuest } from '../../src/auth/preview-reset-core';
import { startAsNewPreviewUser } from '../../src/auth/preview-reset';
import { router } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { DiscoverIcon } from '../../src/discover/Icons';
import { DiamondButton } from '../../src/components/DiamondButton';
import { PremiumBanner } from '../../src/settings/PremiumBanner';
import { CharacterBackdrop } from '../../src/components/CharacterBackdrop';
import {
  PRONOUN_OPTIONS,
  isValidName,
  limitNameInput,
  type Pronouns,
} from '../../src/onboarding/model';
import {
  onboardingStore,
  useOnboardingStore,
} from '../../src/onboarding/store';
import { useMobileViewer, useWallet } from '../../src/api/queries';
import { openProductLink, type ProductLink } from '../../src/settings/links';
import { SettingsSheet } from '../../src/settings/SettingsSheet';
import { deleteCurrentAccount } from '../../src/auth/account-deletion';

export default function MeScreen() {
  const cache = useQueryClient();
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  async function removeAccount() {
    if (deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await deleteCurrentAccount(cache);
    } catch {
      setDeleteBusy(false);
      setDeleteError('Unable to delete account. Please try again.');
    }
  }
  const [resetVisible, setResetVisible] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');
  const resetLock = useRef(false);
  async function startAsNewUser() {
    if (resetLock.current) return;
    resetLock.current = true;
    setResetBusy(true);
    setResetError('');
    try {
      await startAsNewPreviewUser(cache);
    } catch {
      resetLock.current = false;
      setResetBusy(false);
      setResetError('Unable to restart. Please try again.');
    }
  }
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const frameWidth = Math.min(width, 500);
  const draft = useOnboardingStore((state) => state.draft);
  const { userId } = useMobileViewer({ refreshOnMount: false });
  const wallet = useWallet(userId);
  const [editing, setEditing] = useState(false),
    [name, setName] = useState(''),
    [pronouns, setPronouns] = useState<Pronouns | null>(null),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState<{ title: string; message: string } | null>(
      null,
    );
  function edit() {
    setName(draft.name);
    setPronouns(draft.pronouns);
    setError('');
    setEditing(true);
  }
  async function save() {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      if (!onboardingStore.getState().updateProfile({ name, pronouns }))
        throw new Error('Enter a name with 1–40 characters.');
      await onboardingStore.getState().flush();
      if (onboardingStore.getState().storageError)
        throw new Error('Unable to save on this device. Please try again.');
      setEditing(false);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Unable to save. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  }
  async function link(kind: ProductLink) {
    try {
      await openProductLink(kind);
    } catch {
      setNotice({
        title:
          kind === 'privacy'
            ? 'Privacy Policy'
            : kind === 'terms'
              ? 'Terms of Use'
              : 'Help & feedback',
        message: 'This page is not available yet. Please try again later.',
      });
    }
  }
  const premium = () => router.push('/premium');
  return (
    <SafeAreaView edges={['left', 'right']} style={s.screen}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={[s.content, { paddingTop: insets.top }]}
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
      >
        <CharacterBackdrop height={frameWidth * (16 / 9)} />
        <View style={s.header}>
          <Text accessibilityRole="header" style={s.heading}>
            SETTINGS
          </Text>
          <DiamondButton
            balance={wallet.data?.availableDiamonds}
            onPress={() =>
              router.push({
                pathname: '/premium',
                params: { section: 'diamonds' },
              })
            }
          />
          <Pressable
            onPress={premium}
            accessibilityRole="button"
            accessibilityLabel="Explore Premium"
            style={s.crown}
          >
            <DiscoverIcon name="crown" size={28} color="#20150b" filled />
          </Pressable>
        </View>
        {wallet.isError && (
          <Pressable
            onPress={() => void wallet.refetch()}
            accessibilityRole="button"
            style={s.balanceRetry}
          >
            <Text style={s.muted}>Balance unavailable · Retry</Text>
          </Pressable>
        )}
        <View
          pointerEvents="none"
          style={{ height: Math.min(280, frameWidth * 0.72) }}
        />
        <PremiumBanner onPress={premium} />
        <Text style={s.section}>PROFILE</Text>
        <Row
          icon="person"
          title="Name"
          value={draft.name || 'You'}
          onPress={edit}
        />
        <Row
          icon="person"
          title="Pronouns"
          value={
            PRONOUN_OPTIONS.find((x) => x.id === draft.pronouns)?.label ??
            'Not set'
          }
          onPress={edit}
        />
        <Text style={s.section}>OTHER</Text>
        {canResetTestGuest(Constants.expoConfig?.extra?.appVariant) && (
          <Row
            icon="info"
            title="Start as new user"
            onPress={() => {
              setResetError('');
              setResetVisible(true);
            }}
          />
        )}
        <Row
          icon="chat"
          title="Help & feedback"
          onPress={() => void link('support')}
        />
        <Row icon="crown" title="Restore purchases" onPress={premium} />
        <Text style={s.section}>LEGAL</Text>
        <Row
          icon="lock"
          title="Privacy Policy"
          onPress={() => void link('privacy')}
        />
        <Row
          icon="info"
          title="Terms of Use"
          onPress={() => void link('terms')}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete account"
          onPress={() => {
            setDeleteError('');
            setDeleteVisible(true);
          }}
          style={s.deleteAccount}
        >
          <Text style={s.deleteText}>Delete account</Text>
        </Pressable>
      </ScrollView>
      <SettingsSheet
        title="Delete account?"
        visible={deleteVisible}
        busy={deleteBusy}
        onClose={() => setDeleteVisible(false)}
      >
        <Text style={s.notice}>
          Permanently delete your account, chats, memories, progress, unlocked
          photos and remaining diamonds. This cannot be undone.
        </Text>
        <Text style={s.notice}>
          Deleting your account does not cancel an Apple subscription. Manage
          subscriptions in your Apple settings.
        </Text>
        {deleteError && (
          <Text accessibilityRole="alert" style={s.error}>
            {deleteError}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Permanently delete account"
          disabled={deleteBusy}
          onPress={() => void removeAccount()}
          style={[s.save, deleteBusy && s.disabled]}
        >
          {deleteBusy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.saveText}>Delete permanently</Text>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={deleteBusy}
          onPress={() => setDeleteVisible(false)}
          style={s.deleteAccount}
        >
          <Text style={s.cancelText}>Keep my account</Text>
        </Pressable>
      </SettingsSheet>
      {canResetTestGuest(Constants.expoConfig?.extra?.appVariant) && (
        <SettingsSheet
          title="Start as new user?"
          visible={resetVisible}
          busy={resetBusy}
          onClose={() => setResetVisible(false)}
        >
          <Text style={s.notice}>
            Restart onboarding with a new test account. Your current guest
            account cannot be restored in this app.
          </Text>
          {resetError && (
            <Text accessibilityRole="alert" style={s.error}>
              {resetError}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Confirm start as new user"
            disabled={resetBusy}
            onPress={() => void startAsNewUser()}
            style={[s.save, resetBusy && s.disabled]}
          >
            {resetBusy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={s.saveText}>Start over</Text>
            )}
          </Pressable>
        </SettingsSheet>
      )}
      <SettingsSheet
        title="Edit profile"
        visible={editing}
        busy={saving}
        onClose={() => setEditing(false)}
      >
        <Text style={s.label}>Name</Text>
        <TextInput
          accessibilityLabel="Your name"
          value={name}
          onChangeText={(v) => setName(limitNameInput(v))}
          maxLength={80}
          editable={!saving}
          autoCapitalize="words"
          autoCorrect={false}
          style={s.input}
          placeholder="Your name"
          placeholderTextColor="#8d888e"
          returnKeyType="done"
          onSubmitEditing={() => void save()}
        />
        <Text style={s.label}>Pronouns</Text>
        <View style={s.options}>
          {[...PRONOUN_OPTIONS, { id: null, label: 'Not set' }].map(
            (option) => (
              <Pressable
                key={option.id ?? 'none'}
                accessibilityRole="radio"
                accessibilityState={{ checked: pronouns === option.id }}
                disabled={saving}
                onPress={() => setPronouns(option.id)}
                style={[s.option, pronouns === option.id && s.selected]}
              >
                <Text style={s.optionText}>{option.label}</Text>
              </Pressable>
            ),
          )}
        </View>
        {error && (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: saving || !isValidName(name) }}
          disabled={saving || !isValidName(name)}
          onPress={() => void save()}
          style={[s.save, (saving || !isValidName(name)) && s.disabled]}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.saveText}>Save</Text>
          )}
        </Pressable>
      </SettingsSheet>
      <SettingsSheet
        title={notice?.title ?? ''}
        visible={!!notice}
        onClose={() => setNotice(null)}
      >
        <Text style={s.notice}>{notice?.message}</Text>
      </SettingsSheet>
    </SafeAreaView>
  );
}
function Row({
  icon,
  title,
  value,
  onPress,
}: {
  icon: Parameters<typeof DiscoverIcon>[0]['name'];
  title: string;
  value?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${title}: ${value}` : title}
      onPress={onPress}
      style={({ pressed }) => [s.row, pressed && s.pressed]}
    >
      <DiscoverIcon name={icon} size={25} />
      <Text style={s.rowTitle}>{title}</Text>
      {value && (
        <Text numberOfLines={1} style={s.value}>
          {value}
        </Text>
      )}
      <Text style={s.chevron}>›</Text>
    </Pressable>
  );
}
const s = StyleSheet.create({
  deleteAccount: {
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    marginHorizontal: 18,
  },
  deleteText: { color: '#ff6b58', fontSize: 17, fontWeight: '600' },
  cancelText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  screen: {
    flex: 1,
    backgroundColor: '#141318',
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
  },
  scroll: { flex: 1 },
  content: { paddingBottom: 24 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 8,
  },
  heading: { flex: 1, fontSize: 25, fontWeight: '900', color: '#fff' },
  crown: {
    height: 44,
    width: 44,
    borderRadius: 22,
    backgroundColor: '#ffba28',
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {
    color: '#c5c0c8',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 4,
    fontWeight: '700',
    fontSize: 13,
    letterSpacing: 1,
    marginTop: 4,
  },
  row: {
    minHeight: 60,
    marginHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#ffffff26',
  },
  rowTitle: { color: '#fff', fontSize: 17, fontWeight: '600', flex: 1 },
  value: { color: '#aaa5ad', fontSize: 16, maxWidth: '40%' },
  chevron: { fontSize: 28, color: '#99939c' },
  pressed: { opacity: 0.7 },
  balanceRetry: { paddingHorizontal: 18, paddingBottom: 8 },
  muted: { color: '#b6adb4', fontSize: 12 },
  label: { color: '#b9b1bc', fontSize: 14, marginBottom: 10, marginTop: 10 },
  input: {
    backgroundColor: '#29262e',
    color: '#fff',
    fontSize: 18,
    padding: 15,
    borderRadius: 12,
    minHeight: 54,
  },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#5d535f',
  },
  selected: { borderColor: '#ff4a24', backgroundColor: '#572619' },
  optionText: { color: '#fff', fontSize: 15 },
  save: {
    marginTop: 24,
    backgroundColor: '#ff3514',
    minHeight: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveText: { color: '#fff', fontSize: 17, fontWeight: '800' },
  disabled: { opacity: 0.4 },
  error: { color: '#ffb0a3', fontSize: 14, marginTop: 16 },
  notice: { color: '#d6cfd8', fontSize: 16, lineHeight: 25, paddingBottom: 20 },
});
