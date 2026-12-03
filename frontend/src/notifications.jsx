import { AnimatePresence, motion } from "framer-motion";
import { createContext, useCallback, useContext, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import { useRealtime } from "./realtime";

const NotifyContext = createContext(() => {});
let nextId = 1;

/** Stack of toasts in the corner. Call notify({ title, body, to, tone }) from anywhere. */
export function NotificationsProvider({ children }) {
  const [items, setItems] = useState([]);

  const dismiss = useCallback((id) => setItems((list) => list.filter((n) => n.id !== id)), []);
  const notify = useCallback(
    (note) => {
      const id = nextId++;
      setItems((list) => [...list.slice(-3), { id, tone: "info", ...note }]);
      setTimeout(() => dismiss(id), note.duration || 6000);
    },
    [dismiss],
  );

  return (
    <NotifyContext.Provider value={notify}>
      {children}
      <div className="toasts" aria-live="polite">
        <AnimatePresence initial={false}>
          {items.map((n) => (
            <motion.div
              key={n.id}
              layout
              className={`toast-card toast-card--${n.tone}`}
              initial={{ opacity: 0, x: 60, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 60, transition: { duration: 0.2 } }}
            >
              <div className="toast-card__text">
                <strong>{n.title}</strong>
                {n.body && <span>{n.body}</span>}
                {n.to && (
                  <Link to={n.to} onClick={() => dismiss(n.id)}>
                    {n.action || "View"} →
                  </Link>
                )}
              </div>
              <button type="button" className="toast-card__close" onClick={() => dismiss(n.id)} aria-label="Dismiss">
                ✕
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </NotifyContext.Provider>
  );
}

export const useNotify = () => useContext(NotifyContext);

const STATUS_TEXT = { new: "new", contacted: "contacted", closed: "closed" };

/** App-wide live notifications. Rendered once, inside the providers. */
export function LiveNotifications() {
  const notify = useNotify();
  const { user, refreshUser } = useAuth();
  const location = useLocation();

  useRealtime("inquiry.created", (d) => {
    if (!user) return;
    notify({ title: "New inquiry", body: `${d.from} asked about “${d.listing_title}”.`, to: `/inbox/${d.id}`, action: "Reply", tone: "success" });
  });
  useRealtime("message.created", (d) => {
    // Skip my own messages, and the conversation I'm already looking at.
    if (!user || d.sender_id === user.id || location.pathname === `/inbox/${d.inquiry_id}`) return;
    notify({ title: `New message from ${d.sender_name}`, body: d.preview, to: `/inbox/${d.inquiry_id}`, action: "Reply" });
  });
  useRealtime("inquiry.updated", (d) => {
    if (!user) return;
    notify({ title: "Inquiry update", body: `Your inquiry about “${d.listing_title}” is now ${STATUS_TEXT[d.status] || d.status}.`, to: `/inbox/${d.id}` });
  });
  useRealtime("application.submitted", (d) => {
    if (!user?.is_staff) return;
    notify({ title: "New agent application", body: `${d.name} is waiting for review.`, to: "/console/approvals", action: "Review", tone: "warn" });
  });
  useRealtime("application.reviewed", async (d) => {
    if (!user) return;
    if (user.is_staff && d.status) return; // staff did the reviewing; no need to tell them
    await refreshUser();
    if (d.status === "approved") {
      notify({ title: "You're verified! 🎉", body: "Your agent account is approved. You can add properties now.", to: "/agent/listings/new", action: "Add a property", tone: "success", duration: 10000 });
    } else {
      notify({ title: "Application not approved", body: d.note || "Check your details and apply again.", to: "/onboarding/agent", tone: "warn", duration: 10000 });
    }
  });
  useRealtime("report.created", () => {
    if (!user?.is_staff) return;
    notify({ title: "Listing reported", body: "A visitor flagged a listing for review.", to: "/console/reports", action: "Review", tone: "warn" });
  });
  useRealtime("review.changed", (d) => {
    // Tell an agent when someone reviews them.
    if (!d.created || !user?.realtor_id || String(user.realtor_id) !== String(d.realtor_id)) return;
    notify({ title: `New ${d.rating}★ review`, body: `${d.author} reviewed you.`, to: `/agents/${d.realtor_id}#reviews`, action: "Read and reply", tone: d.rating >= 4 ? "success" : "warn" });
  });
  useRealtime("listing.price_dropped", (d) => {
    notify({ title: "Price drop on a saved home", body: `“${d.title}” is now ${d.price_label}.`, to: `/listings/${d.id}`, tone: "success" });
  });

  return null;
}
