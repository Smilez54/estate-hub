import { motion } from "framer-motion";

/** Small progress indicator for onboarding: steps before `current` show as done. */
export default function Stepper({ steps, current }) {
  return (
    <ol className="stepper" aria-label="Progress">
      {steps.map((label, i) => {
        const state = i < current ? "done" : i === current ? "active" : "todo";
        return (
          <li key={label} className={`stepper__step is-${state}`} aria-current={state === "active" ? "step" : undefined}>
            <motion.span
              className="stepper__dot"
              initial={false}
              animate={{ scale: state === "active" ? 1.1 : 1 }}
            >
              {state === "done" ? "✓" : i + 1}
            </motion.span>
            <span className="stepper__label">{label}</span>
            {i < steps.length - 1 && (
              <span className="stepper__bar">
                <motion.span
                  className="stepper__fill"
                  initial={false}
                  animate={{ scaleX: i < current ? 1 : 0 }}
                  transition={{ duration: 0.5 }}
                />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
