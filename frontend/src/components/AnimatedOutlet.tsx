import { Suspense, useState } from "react";
import { useLocation, useOutlet } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import Skeleton from "./Skeleton";
import styles from "./AnimatedOutlet.module.css";

/**
 * The routed screen as it was when its wrapper mounted. A live <Outlet /> in
 * the leaving wrapper would already show the next route, so that screen would
 * mount once while the old one fades and again when the fade ends, losing
 * anything opened in between.
 */
function FrozenOutlet() {
  const outlet = useOutlet();
  const [frozen] = useState(outlet);
  return frozen;
}

/**
 * Shown while a screen's code chunk downloads (usually only on the first
 * visit, as the rest are prefetched once the app is idle).
 */
function ScreenLoading() {
  return (
    <div role="status" className={styles.loading}>
      <span className="sr-only">Loading</span>
      <Skeleton width="40%" height={28} />
      <Skeleton height={160} radius={16} />
      <Skeleton height={160} radius={16} />
    </div>
  );
}

/**
 * The Shell's routed screen, cross-faded on navigation: the leaving screen
 * fades out before the next one mounts, once. Each wrapper has its own
 * Suspense boundary, so a screen still loading its code suspends only its own
 * wrapper and never the one fading out.
 */
export default function AnimatedOutlet() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.div key={location.pathname} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
        <Suspense fallback={<ScreenLoading />}>
          <FrozenOutlet />
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
}
