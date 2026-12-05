import { motion } from "framer-motion";

/**
 * EstateHub logo: a roof-and-walls mark with a "hub" dot, plus the wordmark.
 * `animated` draws the mark in, for the welcome screen.
 */
export default function Logo({ size = 32, animated = false, light = false, showText = true }) {
  const draw = animated
    ? {
        initial: { pathLength: 0, opacity: 0 },
        animate: { pathLength: 1, opacity: 1 },
      }
    : {};
  const ink = light ? "#ffffff" : "#1f3d5c";

  return (
    <span className={`logo ${light ? "logo--light" : ""}`}>
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <motion.rect
          width="64"
          height="64"
          rx="16"
          fill={light ? "rgba(255,255,255,0.12)" : "#1f3d5c"}
          {...(animated && {
            initial: { scale: 0.6, opacity: 0 },
            animate: { scale: 1, opacity: 1 },
            transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
          })}
          style={{ originX: "50%", originY: "50%" }}
        />
        <motion.path
          d="M14 30 32 15l18 15"
          fill="none"
          stroke={light ? ink : "#fff"}
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          {...draw}
          transition={{ duration: 0.8, delay: 0.3, ease: "easeInOut" }}
        />
        <motion.path
          d="M20 28v19h24V28"
          fill="none"
          stroke={light ? ink : "#fff"}
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          {...draw}
          transition={{ duration: 0.8, delay: 0.7, ease: "easeInOut" }}
        />
        <motion.circle
          cx="32"
          cy="37"
          r="4.5"
          fill="#5eead4"
          {...(animated && {
            initial: { scale: 0 },
            animate: { scale: [0, 1.4, 1] },
            transition: { duration: 0.5, delay: 1.3 },
          })}
          style={{ originX: "50%", originY: "50%" }}
        />
      </svg>
      {showText && (
        <span className="logo__text">
          Estate<strong>Hub</strong>
        </span>
      )}
    </span>
  );
}
