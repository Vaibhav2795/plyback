import { LiveStrip } from '@/features/live/LiveStrip';
import { SiteFooter } from '@/features/shell/SiteFooter';
import { FeatureList } from './FeatureList';
import { Hero } from './Hero';
import styles from './Home.module.css';

export function HomeScreen(props: { error?: string; opening?: boolean }) {
  return (
    <section>
      <div className={styles.land}>
        <Hero {...props} />
        {/* Not while a shared review is opening: that screen is about one game. */}
        {!props.opening && <LiveStrip />}
        <FeatureList />
        <SiteFooter />
      </div>
    </section>
  );
}
