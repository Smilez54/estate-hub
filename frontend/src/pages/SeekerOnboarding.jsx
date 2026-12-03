import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import Stepper from "../components/Stepper";
import { PROPERTY_TYPES, formatPrice } from "../format";
import { fadeUp, stagger } from "../motion";

const BUDGETS = [10_000_000, 30_000_000, 60_000_000, 100_000_000, 250_000_000];

export default function SeekerOnboarding() {
  const { user, loading, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [city, setCity] = useState(user?.preferred_city || "");
  const [type, setType] = useState(user?.preferred_type || "");
  const [budget, setBudget] = useState(user?.max_budget ? Number(user.max_budget) : null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [facets, setFacets] = useState(null);

  useEffect(() => {
    api.facets().then(setFacets).catch(() => setFacets({ states: [] }));
  }, []);

  if (loading) return <p>Loading…</p>;
  if (!user) return <Navigate to="/register?role=seeker&next=/onboarding/seeker" replace />;

  const finish = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.updateMe({
        preferred_city: city.trim(),
        preferred_type: type,
        max_budget: budget,
        onboarded: true,
      });
      await refreshUser();
      const params = new URLSearchParams();
      if (city.trim()) params.set("city", city.trim());
      if (type) params.set("property_type", type);
      if (budget) params.set("max_price", String(budget));
      navigate(`/?${params}`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="onboarding">
      <Stepper steps={["Account", "Preferences", "Browse"]} current={1} />

      <motion.form
        className="onboarding__card"
        onSubmit={finish}
        variants={stagger(0.07)}
        initial="initial"
        animate="animate"
      >
        <motion.h1 variants={fadeUp}>What are you looking for, {user.first_name || user.username}?</motion.h1>
        <motion.p className="muted" variants={fadeUp}>
          We'll open your search with these filters. You can change them any time.
        </motion.p>

        <motion.label className="field" variants={fadeUp}>
          <span>Which city?</span>
          <select value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">Anywhere</option>
            {facets?.states.map((st) => (
              <optgroup key={st.state} label={st.state}>
                {st.cities.map((c) => (
                  <option key={c.city} value={c.city}>
                    {c.city} ({c.count} {c.count === 1 ? "listing" : "listings"})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </motion.label>

        <motion.fieldset className="chips-field" variants={fadeUp}>
          <legend>Property type</legend>
          <div className="chips">
            <Chip selected={type === ""} onClick={() => setType("")}>
              Any
            </Chip>
            {PROPERTY_TYPES.map(([value, label]) => (
              <Chip key={value} selected={type === value} onClick={() => setType(value)}>
                {label}
              </Chip>
            ))}
          </div>
        </motion.fieldset>

        <motion.fieldset className="chips-field" variants={fadeUp}>
          <legend>Maximum budget</legend>
          <div className="chips">
            <Chip selected={budget === null} onClick={() => setBudget(null)}>
              No limit
            </Chip>
            {BUDGETS.map((value) => (
              <Chip key={value} selected={budget === value} onClick={() => setBudget(value)}>
                Up to {formatPrice(value)}
              </Chip>
            ))}
          </div>
        </motion.fieldset>

        {error && <p className="error">{error}</p>}

        <motion.div className="onboarding__actions" variants={fadeUp}>
          <Link to="/" className="muted">
            Skip for now
          </Link>
          <button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Show my matches"}
          </button>
        </motion.div>
      </motion.form>
    </div>
  );
}

function Chip({ selected, onClick, children }) {
  return (
    <motion.button
      type="button"
      className={`chip ${selected ? "is-selected" : ""}`}
      aria-pressed={selected}
      onClick={onClick}
      whileTap={{ scale: 0.95 }}
      layout
    >
      {children}
    </motion.button>
  );
}
