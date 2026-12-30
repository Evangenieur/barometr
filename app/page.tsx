import dynamic from 'next/dynamic';
import { LoadingScreen } from '@/components/ui/LoadingScreen';

const MapApp = dynamic(() => import('@/components/map/MapApp'), {
  ssr: false,
  loading: () => <LoadingScreen />,
});

export default function Home() {
  return <MapApp />;
}
