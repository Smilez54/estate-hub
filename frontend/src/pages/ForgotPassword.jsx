import { motion } from "framer-motion";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import Logo from "../components/Logo";
import { fadeUp, stagger } from "../motion";
import useTitle from "../useTitle";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState({ busy: false, sent: false, error: "" });
  useTitle("Reset your password");

  const submit = async (event) => {
    event.preventDefault();
    setState({ busy: true, sent: false, error: "" });
    try {
      await api.requestPasswordReset(email);
      setState({ busy: false, sent: true, error: "" });
    } catch (err) {
      setState({ busy: false, sent: false, error: err.status === 429 ? "Too many requests. Try again later." : err.message });
    }
  };

  return (
    <div className="auth-page">
      <motion.form className="auth stack" onSubmit={submit} variants={stagger(0.06)} initial="initial" animate="animate">
        <motion.div variants={fadeUp}>
          <Logo size={36} />
        </motion.div>
        <motion.div variants={fadeUp}>
          <h1>Forgot your password?</h1>
          <p className="muted">Enter your email and we'll send you a link to choose a new one.</p>
        </motion.div>
        {state.sent ? (
          <motion.p className="notice notice--ok" variants={fadeUp}>
            If that email has an account, a reset link is on its way. It works once and expires in 3 hours.
            <br />
            <span className="small">Running locally? The email is printed in the backend terminal.</span>
          </motion.p>
        ) : (
          <>
            <motion.label variants={fadeUp}>
              Email
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </motion.label>
            {state.error && <p className="error">{state.error}</p>}
            <motion.button type="submit" variants={fadeUp} disabled={state.busy}>
              {state.busy ? "Sending…" : "Send reset link"}
            </motion.button>
          </>
        )}
        <motion.p className="muted small center" variants={fadeUp}>
          <Link to="/login">Back to log in</Link>
        </motion.p>
      </motion.form>
    </div>
  );
}
