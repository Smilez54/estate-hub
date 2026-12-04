import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { HomeIcon, GridIcon } from "../components/Icons";
import Logo from "../components/Logo";
import { ease, fadeUp, markWelcomed, stagger } from "../motion";

// Backdrop behind the overlay: a real stock photo served by the API once seed_demo has downloaded
// it (or your own image via VITE_WELCOME_IMAGE). Until it loads, an animated skyline is drawn.
const WELCOME_IMAGE = import.meta.env.VITE_WELCOME_IMAGE || "/api/stock-photos/house-glass.jpg";

function usePhotoLoaded(src) {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setLoaded(true);
    img.src = src;
  }, [src]);
  return loaded;
}

const PATHS = [
  {
    id: "seeker",
    title: "I'm looking for a home",
    text: "Save what you want, then get listings matched to your city and budget.",
    cta: "Find a home",
    icon: HomeIcon,
    to: "/onboarding/seeker",
  },
  {
    id: "agent",
    title: "I'm an agent",
    text: "Apply once, get verified, then list properties and manage buyer inquiries.",
    cta: "List properties",
    icon: AgentIcon,
    to: "/onboarding/agent",
  },
  {
    id: "browse",
    title: "Just browsing",
    text: "Look around first. No account needed until you want to contact an agent.",
    cta: "Explore listings",
    icon: GridIcon,
    to: "/",
  },
];

function AgentIcon(props) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0M15.5 14.5 17 16l3-3" />
    </svg>
  );
}

/** Decorative skyline that rises in behind the welcome text. */
function Skyline() {
  const buildings = [
    [0, 60, 90], [70, 40, 140], [120, 70, 110], [200, 50, 190], [260, 80, 120], [350, 45, 230],
    [405, 70, 150], [485, 55, 260], [550, 90, 140], [650, 50, 200], [710, 75, 120], [795, 60, 170],
    [865, 85, 130], [960, 45, 220], [1015, 80, 150], [1105, 60, 110], [1175, 70, 180],
  ];
  return (
    <svg className="skyline" viewBox="0 0 1250 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {buildings.map(([x, w, h], i) => (
        <motion.rect
          key={x}
          x={x}
          width={w}
          height={h}
          y={300 - h}
          rx="3"
          initial={{ scaleY: 0 }}
          animate={{ scaleY: 1 }}
          transition={{ duration: 0.9, delay: 0.2 + (i % 6) * 0.08, ease }}
          style={{ originY: 1 }}
        />
      ))}
    </svg>
  );
}

export default function Welcome() {
  const [step, setStep] = useState("splash");
  const navigate = useNavigate();
  const { user } = useAuth();
  const photo = usePhotoLoaded(WELCOME_IMAGE);

  // Let people skip straight to choosing with Enter or Space.
  useEffect(() => {
    if (step !== "splash") return undefined;
    const onKey = (e) => (e.key === "Enter" || e.key === " ") && setStep("choose");
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  const choose = (path) => {
    markWelcomed();
    navigate(path.to);
  };

  return (
    <div
      className="welcome"
      style={photo ? { "--welcome-image": `url(${WELCOME_IMAGE})` } : undefined}
    >
      <div className="welcome__bg" aria-hidden="true">
        <span className="blob blob--a" />
        <span className="blob blob--b" />
        <span className="blob blob--c" />
      </div>
      {!photo && <Skyline />}
      <div className="welcome__overlay" aria-hidden="true" />

      <AnimatePresence mode="popLayout">
        {step === "splash" ? (
          <motion.section
            key="splash"
            className="welcome__content"
            variants={stagger(0.15, 0.9)}
            initial="initial"
            animate="animate"
            exit={{ opacity: 0, y: -30, transition: { duration: 0.35 } }}
          >
            <motion.div variants={fadeUp}>
              <Logo size={72} animated light showText={false} />
            </motion.div>
            <motion.p className="welcome__eyebrow" variants={fadeUp}>
              EstateHub · United States
            </motion.p>
            <motion.h1 variants={fadeUp}>
              Welcome home.
              <br />
              <span>Find, list and close faster.</span>
            </motion.h1>
            <motion.p className="welcome__lead" variants={fadeUp}>
              Verified agents, real listings and one place to talk to them.
            </motion.p>
            <motion.div variants={fadeUp}>
              <motion.button
                type="button"
                className="welcome__cta"
                onClick={() => setStep("choose")}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.97 }}
              >
                Get started
              </motion.button>
            </motion.div>
          </motion.section>
        ) : (
          <motion.section
            key="choose"
            className="welcome__content welcome__content--wide"
            variants={stagger(0.1, 0.1)}
            initial="initial"
            animate="animate"
          >
            <motion.div variants={fadeUp}>
              <Logo size={40} light />
            </motion.div>
            <motion.h2 variants={fadeUp}>How do you want to use EstateHub?</motion.h2>
            <motion.p className="welcome__lead" variants={fadeUp}>
              {user ? `Signed in as ${user.first_name || user.username}. ` : ""}
              You can change this later.
            </motion.p>

            <div className="paths">
              {PATHS.map((path) => (
                <motion.button
                  key={path.id}
                  type="button"
                  className={`path-card path-card--${path.id}`}
                  variants={fadeUp}
                  whileHover={{ y: -6 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => choose(path)}
                >
                  <span className="path-card__icon">
                    <path.icon width={24} height={24} />
                  </span>
                  <span className="path-card__title">{path.title}</span>
                  <span className="path-card__text">{path.text}</span>
                  <span className="path-card__cta">{path.cta} →</span>
                </motion.button>
              ))}
            </div>

            <motion.button
              type="button"
              className="link-button welcome__back"
              variants={fadeUp}
              onClick={() => setStep("splash")}
            >
              ← Back
            </motion.button>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
