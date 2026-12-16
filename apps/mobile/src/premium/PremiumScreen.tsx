import { economyPolicy } from '@companion/shared';
import { useRef, useState } from 'react';
import Constants from 'expo-constants';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import background from '../../assets/images/me-background.webp';
import { DiscoverIcon } from '../discover/Icons';
import { SettingsSheet } from '../settings/SettingsSheet';
import { openProductLink, type ProductLink } from '../settings/links';
import { useMobileViewer, useWallet } from '../api/queries';
import { mobileApi } from '../api/client';
import {
  membershipSdkAvailable,
  purchaseMembership,
  restoreMembership,
} from '../billing/client';
import { useMembershipCatalog } from '../billing/use-membership-catalog';

const presentationPlans = [
  {
    id: 'yearly',
    name: 'Yearly',
    price: '$49.99',
    period: '/ year',
    equivalent: '$4.17 / month',
    badge: 'SAVE 68%',
    diamonds: `${economyPolicy.annualDiamonds.toLocaleString('en-US')} diamonds / year`,
  },
  {
    id: 'monthly',
    name: 'Monthly',
    price: '$12.99',
    period: '/ month',
    equivalent: null,
    badge: null,
    diamonds: `${economyPolicy.monthlyDiamonds.toLocaleString('en-US')} diamonds / month`,
  },
] as const;

export function PremiumScreen() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  const diamonds = section === 'diamonds';
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const usableHeight = height - insets.top - insets.bottom;
  const compact = usableHeight < 700 || width < 360;
  const [footerHeight, setFooterHeight] = useState(122 + insets.bottom);
  // Keep the face clear; compact screens scroll the content above the fixed action.
  const photoSpace = Math.max(
    Math.min(Math.min(width, 500) * 0.62, 280),
    height - insets.top - footerHeight - (compact ? 306 : 340),
  );
  const { userId } = useMobileViewer({ refreshOnMount: false });
  const wallet = useWallet(userId);
  const catalog = useMembershipCatalog(userId);
  const plans = presentationPlans.map((plan) => {
    const product = catalog.data?.[plan.id].product;
    return {
      ...plan,
      price: product?.priceString ?? plan.price,
      equivalent: product
        ? plan.id === 'yearly' && product.pricePerMonthString
          ? `${product.pricePerMonthString} / month`
          : null
        : plan.equivalent,
      badge: catalog.data
        ? plan.id === 'yearly'
          ? catalog.data.saving
          : null
        : plan.badge,
    };
  });
  const [selected, setSelected] = useState<'yearly' | 'monthly'>('yearly');
  const activePlan = plans.find((plan) => plan.id === selected)!;
  const [notice, setNotice] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const paymentLock = useRef(false);
  const sandboxPurchaseEnabled =
    Constants.expoConfig?.extra?.appVariant === 'billing-sandbox' &&
    process.env.EXPO_PUBLIC_MEMBERSHIP_PURCHASE_ENABLED === '1' &&
    membershipSdkAvailable;
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  async function restore() {
    if (paymentLock.current) return;
    const title = 'Restore purchases';
    if (
      !userId ||
      !membershipSdkAvailable ||
      process.env.EXPO_PUBLIC_MEMBERSHIP_RESTORE_ENABLED !== '1'
    ) {
      setNotice({
        title,
        message: 'Restoring purchases is not available in this build yet.',
      });
      return;
    }
    paymentLock.current = true;
    setRestoring(true);
    try {
      // Verify the backend is reachable before a restore can transfer ownership.
      await mobileApi.membershipStatus(userId);
      const customer = await restoreMembership(userId);
      const status = await mobileApi.membershipStatus(userId);
      setNotice({
        title,
        message: status.active
          ? 'Your Apple membership is active on this account.'
          : customer.entitlements.active.premium
            ? 'Apple found a membership. Please try again shortly while we verify it.'
            : 'No active Tempta membership was found for this Apple account.',
      });
    } catch {
      setNotice({
        title,
        message: 'We could not confirm your membership. Please try again.',
      });
    } finally {
      paymentLock.current = false;
      setRestoring(false);
    }
  }
  async function purchase() {
    if (
      !sandboxPurchaseEnabled ||
      !catalog.data ||
      !userId ||
      paymentLock.current
    )
      return;
    paymentLock.current = true;
    setPurchasing(true);
    const title = 'Tempta Premium';
    let completed = false;
    try {
      const preflight = await mobileApi.membershipStatus(userId);
      if (!preflight.sandboxPurchasesReady) {
        setNotice({
          title,
          message: 'Apple sandbox purchases are unavailable right now.',
        });
        return;
      }
      if (preflight.active) {
        setNotice({
          title,
          message: 'Your Apple membership is already active.',
        });
        return;
      }
      const result = await purchaseMembership(userId, selected);
      if (result === 'cancelled') return;
      if (result === 'pending') {
        setNotice({
          title,
          message: 'Apple is still processing your purchase.',
        });
        return;
      }
      completed = true;
      const status = await mobileApi.membershipStatus(userId);
      void wallet.refetch();
      setNotice({
        title,
        message: status.active
          ? 'Your membership is active. Your diamonds may take a moment to appear.'
          : 'Apple confirmed the purchase. We are still verifying your membership.',
      });
    } catch {
      setNotice({
        title,
        message: completed
          ? 'Apple confirmed the purchase. We are still verifying your membership.'
          : 'We could not confirm a purchase. Check your Apple subscriptions before trying again.',
      });
    } finally {
      paymentLock.current = false;
      setPurchasing(false);
    }
  }
  async function link(kind: ProductLink) {
    try {
      await openProductLink(kind);
    } catch {
      setNotice({
        title: kind === 'privacy' ? 'Privacy Policy' : 'Terms of Use',
        message: 'This page is not available yet. Please try again later.',
      });
    }
  }
  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/me');
  }
  const features = [
    { icon: 'chat', text: 'More conversations' },
    { icon: 'person', text: 'All characters' },
    { icon: 'diamond', text: activePlan.diamonds },
    { icon: 'photo', text: 'Private photos · use diamonds' },
  ] as const;
  return (
    <SafeAreaView edges={['left', 'right']} style={s.screen}>
      <ScrollView
        style={s.scroller}
        contentContainerStyle={s.content}
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
      >
        <View
          pointerEvents="none"
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[s.hero, { height: insets.top + photoSpace }]}
        >
          <Image
            source={background}
            contentFit="cover"
            contentPosition="top center"
            cachePolicy="memory-disk"
            style={[
              s.portrait,
              {
                height: Math.min(width, 500) * (16 / 9),
                top: -Math.min(width, 500) * 0.18,
              },
            ]}
          />
          <LinearGradient
            colors={[
              '#000000b3',
              '#000000b3',
              '#00000000',
              '#00000000',
              '#000',
            ]}
            locations={[0, 0.08, 0.24, 0.64, 1]}
            style={StyleSheet.absoluteFill}
          />
        </View>
        <View style={s.body}>
          <Text
            accessibilityRole="header"
            style={[s.title, compact && s.titleCompact]}
          >
            {diamonds ? 'DIAMONDS' : 'PREMIUM'}
          </Text>
          {diamonds ? (
            <>
              <View style={s.balance}>
                <DiscoverIcon name="diamond" size={28} color="#ffb326" />
                <Text style={s.balanceNumber}>
                  {wallet.data?.availableDiamonds ?? '—'}
                </Text>
                <Text style={s.balanceLabel}>diamonds</Text>
              </View>
              {wallet.isError && (
                <Pressable
                  onPress={() => void wallet.refetch()}
                  accessibilityRole="button"
                  style={s.retry}
                >
                  <Text style={s.note}>Balance unavailable · Retry</Text>
                </Pressable>
              )}
              <Text style={s.description}>Diamond packs coming soon</Text>
              <Pressable
                onPress={() => router.setParams({ section: 'premium' })}
                accessibilityRole="button"
                style={s.explore}
              >
                <Text style={s.exploreText}>Explore Premium</Text>
                <DiscoverIcon name="crown" color="#ffb326" />
              </Pressable>
            </>
          ) : (
            <>
              <View
                style={[s.benefits, compact && s.benefitsCompact]}
                accessibilityLiveRegion="polite"
              >
                {features.map((benefit) => (
                  <View key={benefit.icon} style={s.benefit}>
                    <DiscoverIcon
                      name={benefit.icon}
                      size={compact ? 20 : 22}
                      color="#ffbf3a"
                    />
                    <View style={s.benefitCopy}>
                      <Text
                        style={[s.benefitText, compact && s.benefitTextCompact]}
                      >
                        {benefit.text}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel="Membership plan"
                style={s.plans}
              >
                {plans.map((plan) => (
                  <Pressable
                    key={plan.id}
                    accessibilityRole="radio"
                    accessibilityLabel={`${plan.name}, ${plan.price} ${plan.period}, ${plan.diamonds}`}
                    accessibilityState={{ checked: selected === plan.id }}
                    aria-checked={selected === plan.id}
                    onPress={() => setSelected(plan.id)}
                    style={[
                      s.plan,
                      compact && s.planCompact,
                      selected === plan.id && s.planSelected,
                    ]}
                  >
                    <View style={s.planIdentity}>
                      <View style={s.planHeading}>
                        <View
                          style={[
                            s.radio,
                            selected === plan.id && s.radioSelected,
                          ]}
                        >
                          {selected === plan.id && <View style={s.radioDot} />}
                        </View>
                        <Text style={s.planName}>{plan.name}</Text>
                      </View>
                      {!!plan.badge && (
                        <View style={[s.badge, s.planBadge]}>
                          <Text style={s.badgeText}>{plan.badge}</Text>
                        </View>
                      )}
                    </View>
                    <View style={s.planPrice}>
                      <View style={s.priceLine}>
                        <Text style={[s.price, compact && s.priceCompact]}>
                          {plan.price}
                        </Text>
                        <Text style={s.period}>{plan.period}</Text>
                      </View>
                      {!!plan.equivalent && (
                        <Text style={s.equivalent}>{plan.equivalent}</Text>
                      )}
                    </View>
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </View>
      </ScrollView>
      <View
        onLayout={({ nativeEvent: { layout } }) =>
          setFooterHeight(layout.height)
        }
        style={[s.purchaseArea, { paddingBottom: Math.max(insets.bottom, 8) }]}
      >
        {!diamonds && (
          <>
            <Pressable
              accessibilityRole="button"
              disabled={
                !sandboxPurchaseEnabled ||
                !catalog.data ||
                purchasing ||
                restoring
              }
              accessibilityState={{
                disabled:
                  !sandboxPurchaseEnabled ||
                  !catalog.data ||
                  purchasing ||
                  restoring,
                busy: purchasing,
              }}
              onPress={() => void purchase()}
              style={s.continue}
            >
              <Text style={s.continueText}>
                {!sandboxPurchaseEnabled
                  ? 'COMING SOON'
                  : purchasing
                    ? 'PROCESSING…'
                    : catalog.data
                      ? 'CONTINUE'
                      : 'UNAVAILABLE'}
              </Text>
            </Pressable>
            <Text style={s.renewal}>Auto-renews. Cancel anytime.</Text>
          </>
        )}
        <View style={s.footer}>
          <Pressable
            accessibilityRole="link"
            onPress={() => void link('privacy')}
            style={s.footerButton}
          >
            <Text style={s.footerText}>Privacy</Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            onPress={() => void link('terms')}
            style={s.footerButton}
          >
            <Text style={s.footerText}>Terms</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={restoring || purchasing}
            accessibilityState={{
              busy: restoring,
              disabled: restoring || purchasing,
            }}
            onPress={() => void restore()}
            style={s.footerButton}
          >
            <Text style={s.footerText}>
              {restoring ? 'Restoring…' : 'Restore'}
            </Text>
          </Pressable>
        </View>
      </View>
      <Pressable
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel="Close purchase page"
        style={[s.close, { top: insets.top + 8 }]}
      >
        <DiscoverIcon name="close" size={27} />
      </Pressable>
      <SettingsSheet
        title={notice?.title ?? ''}
        visible={!!notice}
        onClose={() => setNotice(null)}
      >
        <Text style={s.description}>{notice?.message}</Text>
      </SettingsSheet>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  screen: {
    flex: 1,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    backgroundColor: '#000',
  },
  scroller: { flex: 1 },
  content: { flexGrow: 1, paddingBottom: 8 },
  hero: { overflow: 'hidden', backgroundColor: '#000' },
  portrait: { position: 'absolute', left: 0, right: 0 },
  body: { paddingHorizontal: 20, backgroundColor: '#000' },
  title: {
    color: '#fff',
    fontSize: 36,
    lineHeight: 44,
    fontWeight: '900',
    marginBottom: 10,
  },
  titleCompact: { fontSize: 32, lineHeight: 38, marginBottom: 8 },
  benefits: {
    gap: 8,
  },
  benefitsCompact: { gap: 6 },
  benefit: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  benefitCopy: { flex: 1 },
  benefitText: {
    color: '#fff',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
  },
  benefitTextCompact: { fontSize: 14, lineHeight: 20 },
  plans: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 8,
    marginTop: 14,
  },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 10,
    minHeight: 58,
    borderWidth: 1.5,
    borderColor: '#ffffff33',
    borderRadius: 14,
    backgroundColor: '#141318cc',
  },
  planCompact: { padding: 10, minHeight: 54 },
  planIdentity: { flexShrink: 1 },
  planPrice: { flex: 1, alignItems: 'flex-end' },
  planSelected: { borderColor: '#ffbf3a', backgroundColor: '#2b251acc' },
  planHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  planName: { color: '#fff', fontWeight: '800', fontSize: 16, flexShrink: 1 },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#a8a1aa',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: '#ffbf3a' },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#ffbf3a',
  },
  planBadge: { marginTop: 4, marginLeft: 26, alignSelf: 'flex-start' },
  badge: {
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
    backgroundColor: '#ffbf3a',
  },
  badgeText: { color: '#301600', fontSize: 10, fontWeight: '900' },
  priceLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: 3,
    justifyContent: 'flex-end',
  },
  price: { color: '#fff', fontSize: 20, lineHeight: 26, fontWeight: '800' },
  priceCompact: { fontSize: 18, lineHeight: 24 },
  period: { color: '#fff', fontSize: 12 },
  equivalent: { color: '#bcb5bf', fontSize: 11, lineHeight: 16, marginTop: 2 },
  purchaseArea: {
    paddingHorizontal: 20,
    paddingTop: 8,
    backgroundColor: '#000',
  },
  continue: {
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: '#8f6a27',
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueText: { color: '#e7dac4', fontSize: 18, fontWeight: '900' },
  renewal: {
    color: '#bcb4be',
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
    marginTop: 6,
  },
  footer: { flexDirection: 'row', justifyContent: 'space-around' },
  footerButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  footerText: {
    color: '#c3bcc6',
    textDecorationLine: 'underline',
    fontSize: 12,
  },
  close: {
    position: 'absolute',
    zIndex: 10,
    left: 12,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#14131866',
    alignItems: 'center',
    justifyContent: 'center',
  },
  balance: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 16,
  },
  balanceNumber: { color: '#fff', fontSize: 32, fontWeight: '800' },
  balanceLabel: { color: '#b8b0ba', fontSize: 14 },
  description: {
    color: '#c9c1cb',
    fontSize: 16,
    lineHeight: 24,
    paddingVertical: 16,
  },
  explore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 22,
  },
  exploreText: { color: '#ffbf3a', fontSize: 16, fontWeight: '700' },
  retry: { minHeight: 44, justifyContent: 'center' },
  note: { fontSize: 14, color: '#bcb4bf', lineHeight: 20 },
});
