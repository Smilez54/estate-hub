import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { formatPrice } from "../format";
import { fadeUp, stagger } from "../motion";
import { CloseIcon } from "./Icons";
import ListingCard from "./ListingCard";

/* ---------- Share ---------- */

export function ShareButton({ title }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url }); // phones open the native share sheet
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* user closed the share sheet */
    }
  };
  return (
    <button type="button" className="action-button" onClick={share}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13" />
      </svg>
      <span aria-live="polite">{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}

/* ---------- Report ---------- */

const REASONS = [
  ["scam", "Looks like a scam"],
  ["wrong_info", "Wrong price or details"],
  ["unavailable", "No longer available"],
  ["duplicate", "Duplicate listing"],
  ["other", "Something else"],
];

export function ReportButton({ listingId }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("scam");
  const [details, setDetails] = useState("");
  const [state, setState] = useState({ busy: false, error: "", done: false });

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const start = () => (user ? setOpen(true) : navigate(`/login?next=${encodeURIComponent(location.pathname)}`));

  const submit = async (event) => {
    event.preventDefault();
    setState({ busy: true, error: "", done: false });
    try {
      await api.reportListing(listingId, { reason, details });
      setState({ busy: false, error: "", done: true });
    } catch (err) {
      setState({ busy: false, error: err.status === 429 ? "You've sent several reports recently. Please try later." : err.message, done: false });
    }
  };

  return (
    <>
      <button type="button" className="action-button action-button--quiet" onClick={start}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
        </svg>
        <span>Report</span>
      </button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
              <motion.div
                className="modal"
                role="dialog"
                aria-modal="true"
                aria-label="Report this listing"
                initial={{ opacity: 0, y: 30, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20 }}
                onClick={(e) => e.stopPropagation()}
              >
                <header className="modal__head">
                  <h2>Report this listing</h2>
                  <button type="button" className="sheet__close" onClick={() => setOpen(false)} aria-label="Close">
                    <CloseIcon />
                  </button>
                </header>
                {state.done ? (
                  <div className="stack">
                    <p className="notice notice--ok">Thanks. Our team will review this listing. Never pay anyone before viewing a property in person.</p>
                    <button type="button" onClick={() => setOpen(false)}>
                      Close
                    </button>
                  </div>
                ) : (
                  <form className="stack" onSubmit={submit}>
                    <fieldset className="reason-list">
                      <legend className="visually-hidden">Reason</legend>
                      {REASONS.map(([value, label]) => (
                        <label key={value} className={`reason ${reason === value ? "is-checked" : ""}`}>
                          <input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} />
                          {label}
                        </label>
                      ))}
                    </fieldset>
                    <label>
                      Details (optional)
                      <textarea rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="What happened?" />
                    </label>
                    {state.error && <p className="error">{state.error}</p>}
                    <button type="submit" disabled={state.busy}>
                      {state.busy ? "Sending…" : "Send report"}
                    </button>
                  </form>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

/* ---------- Amenities ---------- */

export function Amenities({ items }) {
  if (!items?.length) return null;
  return (
    <section className="section">
      <h2>Amenities</h2>
      <motion.ul className="amenities" variants={stagger(0.04)} initial="initial" whileInView="animate" viewport={{ once: true }}>
        {items.map((a) => (
          <motion.li key={a.slug} variants={fadeUp}>
            <span className="amenities__tick" aria-hidden="true">✓</span>
            {a.name}
          </motion.li>
        ))}
      </motion.ul>
    </section>
  );
}

/* ---------- Cost calculator ---------- */

const money = (n) => formatPrice(Math.round(n));

function Slider({ label, value, onChange, min, max, step, suffix }) {
  return (
    <label className="calc__field">
      <span>
        {label} <strong>{value}{suffix}</strong>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

/** Mortgage estimate for sales; move-in cost for rentals (typical US terms, all adjustable). */
export function CostCalculator({ price, purpose }) {
  const [deposit, setDeposit] = useState(20);
  const [rate, setRate] = useState(6.8);
  const [years, setYears] = useState(30);
  const [securityMonths, setSecurityMonths] = useState(1);
  const [brokerMonths, setBrokerMonths] = useState(0);
  const amount = Number(price) || 0;

  if (purpose === "rent") {
    const security = amount * securityMonths;
    const broker = amount * brokerMonths;
    return (
      <section className="section">
        <h2>Move-in cost</h2>
        <div className="calc">
          <div className="calc__inputs">
            <Slider label="Security deposit (refundable)" value={securityMonths} onChange={setSecurityMonths} min={0} max={3} step={0.5} suffix=" mo" />
            <Slider label="Broker / leasing fee" value={brokerMonths} onChange={setBrokerMonths} min={0} max={2} step={0.5} suffix=" mo" />
          </div>
          <div className="calc__result">
            <span className="muted small">Estimated to pay before moving in</span>
            <motion.strong key={security + broker} initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }}>
              {money(amount + security + broker)}
            </motion.strong>
            <span className="muted small">
              First month {money(amount)} + deposit {money(security)} + fees {money(broker)}
            </span>
          </div>
        </div>
        <p className="muted small">Fees vary by landlord and agent. Ask before you pay, and never pay before a viewing.</p>
      </section>
    );
  }

  const loan = amount * (1 - deposit / 100);
  const monthlyRate = rate / 100 / 12;
  const months = years * 12;
  const monthly = monthlyRate ? (loan * monthlyRate) / (1 - (1 + monthlyRate) ** -months) : loan / months;

  return (
    <section className="section">
      <h2>Mortgage estimate</h2>
      <div className="calc">
        <div className="calc__inputs">
          <Slider label="Down payment" value={deposit} onChange={setDeposit} min={0} max={90} step={5} suffix="%" />
          <Slider label="Interest rate" value={rate} onChange={setRate} min={1} max={15} step={0.1} suffix="%" />
          <Slider label="Term" value={years} onChange={setYears} min={5} max={30} step={5} suffix=" yrs" />
        </div>
        <div className="calc__result">
          <span className="muted small">Estimated monthly payment</span>
          <motion.strong key={Math.round(monthly)} initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }}>
            {money(monthly)}
          </motion.strong>
          <span className="muted small">
            Down payment {money(amount - loan)} · Loan {money(loan)}
          </span>
        </div>
      </div>
      <p className="muted small">An estimate only, before taxes and insurance. Your lender will confirm real terms.</p>
    </section>
  );
}

/* ---------- Similar homes ---------- */

export function SimilarListings({ listingId }) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    setItems(null);
    api.similar(listingId).then(setItems).catch(() => setItems([]));
  }, [listingId]);

  if (!items?.length) return null;
  return (
    <section className="similar">
      <h2>Similar homes</h2>
      <motion.div className="grid" variants={stagger(0.06)} initial="initial" whileInView="animate" viewport={{ once: true }}>
        {items.map((listing) => (
          <motion.div key={listing.id} variants={fadeUp} className="grid__item">
            <ListingCard listing={listing} />
          </motion.div>
        ))}
      </motion.div>
      <p className="center">
        <Link to="/">See all listings →</Link>
      </p>
    </section>
  );
}
