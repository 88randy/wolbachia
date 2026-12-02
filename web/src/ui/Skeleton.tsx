import { classNames } from "../styles/class-names";
import { useSkeletonVisible } from "./use-skeleton-visible";
import styles from "./ui.module.css";

type Shape = "line" | "value" | "chart" | "circle";

/**
 * The one skeleton (150 ms delay, shimmer off with reduced motion). `className` sizes a
 * placeholder that has no preset shape, e.g. a map or a photo (`h-80 w-full`, `size-24`).
 */
export function Skeleton({ shape, className }: { shape?: Shape; className?: string }) {
  const isVisible = useSkeletonVisible();
  return (
    <span
      aria-hidden="true"
      className={classNames(
        styles.skeleton,
        styles[shape ?? (className ? "" : "line")],
        isVisible && styles.skeletonVisible,
        className,
      )}
    />
  );
}
