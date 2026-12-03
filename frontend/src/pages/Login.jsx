import { motion } from "framer-motion";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth";
import Logo from "../components/Logo";
import { fadeUp, stagger } from "../motion";
import useTitle from "../useTitle";

const safeNext = (value) => (value && value.startsWith("/") && !value.startsWith("//") ? value : null);

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [form, setForm] = useState({ username: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const user = await login(form.username, form.password);
      navigate(next || (user?.is_staff ? "/console" : "/inbox"));
    } catch (err) {
      if (err.status === 401) setError("Wrong username or password.");
      else if (err.status === 429) setError("Too many attempts. Please wait a minute and try again.");
      else setError(err.message);
      setBusy(false);
    }
  };

  useTitle("Log in");
  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  return (
    <div className="auth-page">
      <motion.form className="auth stack" onSubmit={submit} variants={stagger(0.06)} initial="initial" animate="animate">
        <motion.div variants={fadeUp}>
          <Logo size={36} />
        </motion.div>
        <motion.div variants={fadeUp}>
          <h1>Welcome back</h1>
          <p className="muted">Log in to message agents and manage your listings.</p>
        </motion.div>
        {params.get("reset") && <p className="notice notice--ok">Password changed. Log in with your new password.</p>}
        <motion.label variants={fadeUp}>
          Username
          <input name="username" required autoComplete="username" value={form.username} onChange={update} />
        </motion.label>
        <motion.label variants={fadeUp}>
          Password
          <span className="password-input">
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={form.password}
              onChange={update}
            />
            <button type="button" className="link-button" onClick={() => setShowPassword((s) => !s)}>
              {showPassword ? "Hide" : "Show"}
            </button>
          </span>
        </motion.label>
        <Link to="/forgot-password" className="small forgot-link">
          Forgot password?
        </Link>
        {error && <p className="error">{error}</p>}
        <motion.button type="submit" disabled={busy} variants={fadeUp} whileTap={{ scale: 0.98 }}>
          {busy ? "Logging in…" : "Log in"}
        </motion.button>
        <motion.p className="muted small center" variants={fadeUp}>
          New here? <Link to="/welcome">Get started</Link>
        </motion.p>
      </motion.form>
    </div>
  );
}
