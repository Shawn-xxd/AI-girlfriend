import { useLocalSearchParams } from 'expo-router';
import DiscoverScreen from '../../src/discover/DiscoverScreen';
import BrowseDiscoverScreen from '../../src/discover/BrowseDiscoverScreen';

/** Review the preserved swipe page with ?layout=swipe. The experiment stays on its own branch. */
export default function DiscoverPage() {
  const { layout } = useLocalSearchParams<{ layout?: string }>();
  return layout === 'swipe' ? <DiscoverScreen /> : <BrowseDiscoverScreen />;
}
