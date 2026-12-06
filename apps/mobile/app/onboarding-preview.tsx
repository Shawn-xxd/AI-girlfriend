import Constants from 'expo-constants';
import { Redirect } from 'expo-router';
import { OnboardingPreview } from '../src/onboarding/OnboardingPreview';

export default function OnboardingPreviewRoute() {
  if (Constants.expoConfig?.extra?.appVariant !== 'preview')
    return <Redirect href="/(tabs)/me" />;
  return <OnboardingPreview />;
}
