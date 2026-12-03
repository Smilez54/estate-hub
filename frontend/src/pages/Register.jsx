import { motion } from "framer-motion";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import Logo from "../components/Logo";
import Stepper from "../components/Stepper";
import { fadeUp, stagger } from "../motion";
import { passwordStrength } from "../password";

const FIELDS = [
  ["first_name", "First name", "text", "given-name", true],
  ["last_name", "Last name", "text", "family-name", false],
  ["username", "Username", "text", "username", true],
  ["email", "Email", "email", "email", true],
];

const COPY = {
  seeker: { title: "Create your account", sub: "Save your search and message agents directly.", steps: ["Account", "Preferences", "Browse"] },
  agent: { title: "Create your agent account", sub: "Next, you'll apply for verification.", steps: ["Account", "Application", "Verification", "List properties"] },
  default: { title: "Create an account", sub: "It takes less than a minute.", steps: null },
};

/** Only allow redirects within this site. */
const safeNext = (value) => (value && value.startsWith("/") && !value.startsWith("//") ? value : "/");

export default function Register() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const copy = COPY[params.get("role")] || COPY.default;
  const next = safeNext(params.get("next"));

  const [form, setForm] = useState({ first_name: "", last_name: "", username: "", email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const strength = passwordStrength(form.password);

  const submit = async (event) => {
    event.preventDefault();
    if (strength.score < 2) return setError("Choose a stronger password: 8+ characters, mixed case and a number.");
    setBusy(true);
    setError("");
    try {
      await api.register(form);
      await login(form.username, form.password);
      navigate(next);
    } catch (err) {
      setError(err.status === 429 ? "Too many attempts. Please wait a minute and try again." : err.message);
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      {copy.steps && <Stepper steps={copy.steps} current={0} />}
      <motion.form className="auth stack" onSubmit={submit} variants={stagger(0.05)} initial="initial" animate="animate">
        <motion.div variants={fadeUp}>
          <Logo size={36} />
        </motion.div>
        <motion.div variants={fadeUp}>
          <h1>{copy.title}</h1>
          <p className="muted">{copy.sub}</p>
        </motion.div>

        <div className="form-grid form-grid--2">
          {FIELDS.map(([name, label, type, autoComplete, required]) => (
            <motion.label key={name} variants={fadeUp}>
              {label}
              <input
                name={name}
                type={type}
                autoComplete={autoComplete}
                required={required}
                value={form[name]}
                onChange={(e) => setForm({ ...form, [name]: e.target.value })}
              />
            </motion.label>
          ))}
        </div>

        <motion.label variants={fadeUp}>
          Password
          <span className="password-input">
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              aria-describedby="password-strength"
            />
            <button type="button" className="link-button" onClick={() => setShowPassword((s) => !s)}>
              {showPassword ? "Hide" : "Show"}
            </button>
          </span>
          <span className="meter" id="password-strength" aria-live="polite">
            <span className="meter__track">
              <motion.span
                className={`meter__fill meter__fill--${strength.score}`}
                animate={{ width: `${strength.score * 25}%` }}
                transition={{ duration: 0.3 }}
              />
            </span>
            <span className="meter__label">{strength.label}</span>
          </span>
        </motion.label>

        {error && <p className="error">{error}</p>}
        <motion.button type="submit" disabled={busy} variants={fadeUp} whileTap={{ scale: 0.98 }}>
          {busy ? "Creating account…" : "Create account"}
        </motion.button>
        <motion.p className="muted small center" variants={fadeUp}>
          Already registered? <Link to={`/login?next=${encodeURIComponent(next)}`}>Log in</Link>
        </motion.p>
      </motion.form>
    </div>
  );
}
