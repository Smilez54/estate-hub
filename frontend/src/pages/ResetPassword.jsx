import { motion } from "framer-motion";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import Logo from "../components/Logo";
import { fadeUp, stagger } from "../motion";
import { passwordStrength } from "../password";
import useTitle from "../useTitle";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [state, setState] = useState({ busy: false, error: "" });
  const strength = passwordStrength(password);
  useTitle("Choose a new password");

  const submit = async (event) => {
    event.preventDefault();
    if (strength.score < 2) return setState({ busy: false, error: "Choose a stronger password." });
    setState({ busy: true, error: "" });
    try {
      await api.confirmPasswordReset({ uid: params.get("uid"), token: params.get("token"), password });
      navigate("/login?reset=1");
    } catch (err) {
      setState({ busy: false, error: err.message });
    }
  };

  if (!params.get("uid") || !params.get("token")) {
    return (
      <div className="auth-page">
        <div className="auth stack">
          <h1>Link incomplete</h1>
          <p className="muted">Open the link from your email again, or ask for a new one.</p>
          <Link className="button" to="/forgot-password">
            Get a new link
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <motion.form className="auth stack" onSubmit={submit} variants={stagger(0.06)} initial="initial" animate="animate">
        <motion.div variants={fadeUp}>
          <Logo size={36} />
        </motion.div>
        <motion.h1 variants={fadeUp}>Choose a new password</motion.h1>
        <motion.label variants={fadeUp}>
          New password
          <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <span className="meter" aria-live="polite">
            <span className="meter__track">
              <motion.span className={`meter__fill meter__fill--${strength.score}`} animate={{ width: `${strength.score * 25}%` }} />
            </span>
            <span className="meter__label">{strength.label}</span>
          </span>
        </motion.label>
        {state.error && <p className="error">{state.error}</p>}
        <motion.button type="submit" variants={fadeUp} disabled={state.busy}>
          {state.busy ? "Saving…" : "Save new password"}
        </motion.button>
      </motion.form>
    </div>
  );
}
