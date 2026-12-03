import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import Stepper from "../components/Stepper";
import { fadeUp, stagger } from "../motion";
import { useRealtime } from "../realtime";

const STEPS = ["Account", "Application", "Verification", "List properties"];

function ApprovedScreen() {
  return (
    <motion.div className="onboarding__card center" variants={stagger(0.1)} initial="initial" animate="animate">
      <motion.div className="big-check" variants={fadeUp}>
        ✓
      </motion.div>
      <motion.h1 variants={fadeUp}>You're a verified agent</motion.h1>
      <motion.p className="muted" variants={fadeUp}>
        Add your first property and buyers can start contacting you.
      </motion.p>
      <motion.div variants={fadeUp}>
        <Link className="button" to="/agent/listings/new">
          + Add a property
        </Link>
      </motion.div>
    </motion.div>
  );
}

function PendingScreen({ application }) {
  return (
    <motion.div className="onboarding__card" variants={stagger(0.12)} initial="initial" animate="animate">
      <motion.h1 variants={fadeUp}>Application received</motion.h1>
      <motion.p className="muted" variants={fadeUp}>
        Thanks, {application.full_name.split(" ")[0]}. Our team checks your licence number (
        {application.license_number}) before you can publish listings. This protects buyers from fake
        properties.
      </motion.p>
      <motion.ul className="timeline" variants={stagger(0.15, 0.2)}>
        {[
          ["done", "Application submitted"],
          ["active", "Licence check in progress"],
          ["todo", "Approved: start listing"],
        ].map(([state, text]) => (
          <motion.li key={text} className={`is-${state}`} variants={fadeUp}>
            <span className="timeline__dot" />
            {text}
          </motion.li>
        ))}
      </motion.ul>
      <motion.p className="muted small" variants={fadeUp}>
        You can browse and save listings while you wait.
      </motion.p>
      <motion.div variants={fadeUp}>
        <Link className="button" to="/">
          Browse listings
        </Link>
      </motion.div>
    </motion.div>
  );
}

function ApplicationForm({ user, previous, onSubmitted }) {
  const [values, setValues] = useState({
    full_name: previous?.full_name || [user.first_name, user.last_name].filter(Boolean).join(" "),
    agency_name: previous?.agency_name || "",
    license_number: "",
    phone: previous?.phone || user.phone || "",
    city: previous?.city || "",
    about: previous?.about || "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const update = (e) => setValues({ ...values, [e.target.name]: e.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      onSubmitted(await api.applyAsAgent(values));
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <motion.form className="onboarding__card" onSubmit={submit} variants={stagger(0.06)} initial="initial" animate="animate">
      <motion.h1 variants={fadeUp}>Apply as an agent</motion.h1>
      <motion.p className="muted" variants={fadeUp}>
        Every agent is verified before their listings go live. It usually takes one working day.
      </motion.p>
      {previous?.status === "rejected" && (
        <motion.p className="notice notice--warn" variants={fadeUp}>
          Your last application wasn't approved{previous.review_note ? `: ${previous.review_note}` : "."}
        </motion.p>
      )}

      <div className="form-grid">
        {[
          ["full_name", "Full name", "name", true],
          ["agency_name", "Agency (optional)", "organization", false],
          ["license_number", "Licence / registration no.", "off", true],
          ["phone", "Business phone", "tel", true],
          ["city", "City you work in", "address-level2", true],
        ].map(([name, label, autoComplete, required]) => (
          <motion.label key={name} className="field" variants={fadeUp}>
            <span>{label}</span>
            <input
              name={name}
              required={required}
              autoComplete={autoComplete}
              type={name === "phone" ? "tel" : "text"}
              value={values[name]}
              onChange={update}
            />
          </motion.label>
        ))}
      </div>
      <motion.label className="field" variants={fadeUp}>
        <span>About you (optional)</span>
        <textarea name="about" rows={3} maxLength={1000} value={values.about} onChange={update} />
      </motion.label>

      {error && <p className="error">{error}</p>}
      <motion.div className="onboarding__actions" variants={fadeUp}>
        <Link to="/" className="muted">
          Not now
        </Link>
        <button type="submit" disabled={saving}>
          {saving ? "Submitting…" : "Submit for verification"}
        </button>
      </motion.div>
    </motion.form>
  );
}

export default function AgentOnboarding() {
  const { user, loading } = useAuth();
  const [application, setApplication] = useState(undefined); // undefined = still loading

  // Live: when an admin reviews the application, this page moves on by itself.
  useRealtime("application.reviewed", () => {
    api.agentApplication().then(setApplication).catch(() => {});
  });

  useEffect(() => {
    if (!user || user.is_realtor) return;
    api
      .agentApplication()
      .then(setApplication)
      .catch(() => setApplication(null));
  }, [user]);

  if (loading) return <p>Loading…</p>;
  if (!user) return <Navigate to="/register?role=agent&next=/onboarding/agent" replace />;

  if (user.is_realtor) {
    return (
      <div className="onboarding">
        <Stepper steps={STEPS} current={3} />
        <ApprovedScreen />
      </div>
    );
  }
  if (application === undefined) return <p>Loading…</p>;

  const pending = application?.status === "pending";
  return (
    <div className="onboarding">
      <Stepper steps={STEPS} current={pending ? 2 : 1} />
      {pending ? (
        <PendingScreen application={application} />
      ) : (
        <ApplicationForm user={user} previous={application} onSubmitted={setApplication} />
      )}
    </div>
  );
}
