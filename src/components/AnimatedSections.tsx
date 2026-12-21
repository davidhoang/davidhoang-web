import { motion, MotionConfig } from 'motion/react';
import { useReducedMotionPreference as useReducedMotion } from '../hooks/useReducedMotionPreference';
import { useSharedInView } from '../hooks/useSharedInView';

import { motionPresets, revealStagger } from '../utils/motion';

interface PhilosophyItem {
  content: string;
  id?: string;
}

export function AnimatedPhilosophyGrid({ items }: { items: PhilosophyItem[] }) {
  const { ref, isInView } = useSharedInView({ once: true, margin: '-24px' });
  const prefersReducedMotion = useReducedMotion();

  const itemVariants = prefersReducedMotion
    ? { hidden: { opacity: 1, y: 0 }, visible: { opacity: 1, y: 0 } }
    : {
        hidden: { opacity: 0, y: 12 },
        visible: {
          opacity: 1,
          y: 0,
          transition: {
            ...motionPresets.reveal,
          },
        },
      };

  return (
    <MotionConfig reducedMotion="user">
    <motion.div
      ref={ref}
      className="philosophy-grid"
      role="list"
      aria-label="Design philosophy principles"
      initial="hidden"
      animate={isInView ? 'visible' : 'hidden'}
      variants={{
        hidden: {},
        visible: {
          transition: prefersReducedMotion ? undefined : { staggerChildren: revealStagger(items.length) },
        },
      }}
    >
      {items.map((item, index) => (
        <motion.div
          key={index}
          className="philosophy-item"
          role="listitem"
          id={item.id}
          variants={itemVariants}
        >
          <p dangerouslySetInnerHTML={{ __html: item.content }} />
        </motion.div>
      ))}
    </motion.div>
    </MotionConfig>
  );
}
