import { useLocalSearchParams } from 'expo-router';
import { LiveCharacterDetails } from '../../src/character/LiveCharacterDetails';
export default function CompanionPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LiveCharacterDetails id={id} />;
}
