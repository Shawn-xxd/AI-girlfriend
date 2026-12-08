import { Linking } from 'react-native';
export type ProductLink = 'privacy' | 'terms' | 'support';
// Stable published page IDs keep the links valid when Notion page titles change.
const legalPages = {
  privacy:
    'https://whip-kettledrum-c1e.notion.site/430670c3194481f9a1a1fad953981052',
  terms:
    'https://whip-kettledrum-c1e.notion.site/430670c3194481c68e83f3403ddd9731',
};
export async function openProductLink(kind: ProductLink) {
  const urls = {
    privacy: process.env.EXPO_PUBLIC_PRIVACY_URL || legalPages.privacy,
    terms: process.env.EXPO_PUBLIC_TERMS_URL || legalPages.terms,
    support: process.env.EXPO_PUBLIC_SUPPORT_URL,
  };
  const configured = urls[kind];
  if (!configured)
    throw new Error('This page is not available yet. Please try again later.');
  const url = new URL(configured);
  if (url.protocol !== 'https:' || url.username || url.password)
    throw new Error('This page is not available yet. Please try again later.');
  await Linking.openURL(url.toString());
}
