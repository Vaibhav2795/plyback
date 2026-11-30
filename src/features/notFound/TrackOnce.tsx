'use client';

import { useEffect } from 'react';
import { track, type AnalyticsEvent } from '@/lib/analytics';

/** Records an event once when shown (e.g. a review link that led nowhere). */
export function TrackOnce({ event }: { event: AnalyticsEvent }) {
  useEffect(() => track(event), [event]);
  return null;
}
