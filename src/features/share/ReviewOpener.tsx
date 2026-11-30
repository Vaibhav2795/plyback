'use client';

// A /r/… link: open the game in Replay through the /replay address that older share links use,
// which also survives a reload. The page itself only exists for its link preview.
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { HomeScreen } from '@/features/home/HomeScreen';

export function ReviewOpener({ address }: { address: string | null }) {
  const router = useRouter();
  useEffect(() => {
    if (address) router.replace(address);
  }, [router, address]);
  return <HomeScreen opening={!!address} error={address ? '' : "That review link isn't complete. Ask for it again."} />;
}
