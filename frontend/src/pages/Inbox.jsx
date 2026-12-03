import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useRealtime } from "../realtime";
import useMediaQuery from "../useMediaQuery";
import useTitle from "../useTitle";

const STATUSES = [
  ["new", "New"],
  ["contacted", "Contacted"],
  ["closed", "Closed"],
];

function timeLabel(iso) {
  const date = new Date(iso);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function dayLabel(iso) {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

const initials = (name = "?") =>
  name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

/* ---------- Conversation list ---------- */

function ConversationList({ items, activeId }) {
  if (items.length === 0) {
    return (
      <div className="inbox-empty">
        <p>No conversations yet.</p>
        <p className="muted small">Send an inquiry from any listing page to start one.</p>
        <Link className="button" to="/">
          Browse listings
        </Link>
      </div>
    );
  }
  return (
    <ul className="convo-list">
      <AnimatePresence initial={false}>
        {items.map((c) => {
          const other = c.is_agent ? c.buyer_name : c.agent_name;
          return (
            <motion.li key={c.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <Link to={`/inbox/${c.id}`} className={`convo ${String(c.id) === String(activeId) ? "is-active" : ""} ${c.unread_count ? "is-unread" : ""}`}>
                {c.listing_photo ? (
                  <img className="convo__thumb" src={c.listing_photo} alt="" />
                ) : (
                  <span className="convo__thumb convo__thumb--initials">{initials(other)}</span>
                )}
                <span className="convo__text">
                  <span className="convo__top">
                    <strong>{other}</strong>
                    <span className="convo__time">{timeLabel(c.last_activity || c.created_at)}</span>
                  </span>
                  <span className="convo__listing">{c.listing_title}</span>
                  <span className="convo__preview">{c.last_message}</span>
                </span>
                {c.unread_count > 0 && <span className="count-badge">{c.unread_count}</span>}
              </Link>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}

/* ---------- Thread ---------- */

function Thread({ conversation, onChanged, onBack }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const id = conversation.id;
  const other = conversation.is_agent ? conversation.buyer_name : conversation.agent_name;

  const load = useCallback(() => api.messages(id).then(setMessages).catch((err) => setError(err.message)), [id]);

  const markRead = useCallback(() => {
    api
      .markRead(id)
      .then((r) => r.marked_read && onChanged())
      .catch(() => {});
  }, [id, onChanged]);

  useEffect(() => {
    setMessages(null);
    setError("");
    load();
    markRead();
    inputRef.current?.focus();
  }, [load, markRead]);

  // Keep the newest message in view.
  useLayoutEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  // Live: new replies and read receipts for this thread.
  useRealtime(["message.created", "message.read"], (data, type) => {
    if (String(data.inquiry_id) !== String(id)) return;
    load();
    if (type === "message.created" && data.sender_id !== user.id) markRead();
  });

  const send = async (event) => {
    event?.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    const temp = { id: `temp-${Date.now()}`, body, is_mine: true, created_at: new Date().toISOString(), pending: true };
    setMessages((list) => [...(list || []), temp]); // show instantly
    setDraft("");
    setSending(true);
    setError("");
    try {
      const saved = await api.sendMessage(id, body);
      setMessages((list) => list.map((m) => (m.id === temp.id ? saved : m)));
      onChanged();
    } catch (err) {
      setMessages((list) => list.filter((m) => m.id !== temp.id));
      setDraft(body);
      setError(err.status === 429 ? "You're sending messages too quickly. Wait a moment." : err.message);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const onKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) send(event); // Shift+Enter for a new line
  };

  const changeStatus = async (status) => {
    try {
      await api.updateInquiry(id, status);
      onChanged();
    } catch (err) {
      setError(err.message);
    }
  };

  // The buyer's original inquiry is the first bubble of the thread.
  const opening = {
    id: "opening",
    body: conversation.message,
    is_mine: !conversation.is_agent,
    created_at: conversation.created_at,
    sender_name: conversation.buyer_name,
  };
  const all = messages ? [opening, ...messages] : [opening];
  const lastMine = [...all].reverse().find((m) => m.is_mine);

  return (
    <section className="thread">
      <header className="thread__head">
        {onBack && (
          <button type="button" className="thread__back" onClick={onBack} aria-label="Back to conversations">
            ←
          </button>
        )}
        <span className="thread__avatar">{initials(other)}</span>
        <div className="thread__who">
          <strong>{other}</strong>
          <Link to={`/listings/${conversation.listing}`} className="small">
            {conversation.listing_title}
          </Link>
          {conversation.is_agent && (conversation.phone || conversation.user_email) && (
            <span className="muted small">
              {[conversation.phone, conversation.user_email].filter(Boolean).join(" · ")}
            </span>
          )}
        </div>
        {conversation.is_agent ? (
          <select className="thread__status" value={conversation.status} onChange={(e) => changeStatus(e.target.value)} aria-label="Inquiry status">
            {STATUSES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        ) : (
          <span className={`badge badge--${conversation.status}`}>{conversation.status}</span>
        )}
      </header>

      <div className="thread__body" aria-live="polite">
        {all.map((m, i) => {
          const newDay = i === 0 || dayLabel(all[i - 1].created_at) !== dayLabel(m.created_at);
          return (
            <div key={m.id}>
              {newDay && <p className="thread__day">{dayLabel(m.created_at)}</p>}
              <motion.div
                className={`bubble ${m.is_mine ? "bubble--mine" : "bubble--theirs"} ${m.pending ? "is-pending" : ""}`}
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: m.pending ? 0.6 : 1, y: 0, scale: 1 }}
                transition={{ duration: 0.2 }}
              >
                <p>{m.body}</p>
                <span className="bubble__meta">
                  {timeLabel(m.created_at)}
                  {m === lastMine && m.id !== "opening" && (m.pending ? " · Sending…" : m.read_at ? " · Seen" : " · Sent")}
                </span>
              </motion.div>
            </div>
          );
        })}
        {!messages && !error && <p className="muted small center">Loading conversation…</p>}
        <div ref={bottomRef} />
      </div>

      {conversation.status === "closed" && (
        <p className="thread__closed muted small">This inquiry is marked closed, but you can still send messages.</p>
      )}
      {error && <p className="error small thread__error">{error}</p>}
      <form className="composer" onSubmit={send}>
        <textarea
          ref={inputRef}
          rows={1}
          maxLength={2000}
          placeholder={`Message ${other.split(" ")[0]}…`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Your message"
        />
        <motion.button type="submit" disabled={!draft.trim()} whileTap={{ scale: 0.92 }} aria-label="Send message">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m4 12 16-8-6 16-2-7-8-1Z" />
          </svg>
        </motion.button>
      </form>
    </section>
  );
}

/* ---------- Page ---------- */

export default function Inbox() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isMobile = useMediaQuery("(max-width: 860px)");
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  useTitle("Messages");

  const loadList = useCallback(
    () =>
      api
        .inquiries({ page_size: 100 })
        .then((data) => setItems(data.results))
        .catch((err) => setError(err.message)),
    [],
  );

  useEffect(() => {
    loadList();
  }, [loadList]);

  // Live: new conversations, replies, status changes and read receipts reorder the list.
  useRealtime(["inquiry.created", "inquiry.updated", "message.created", "message.read"], () => loadList());

  const active = items?.find((c) => String(c.id) === String(id));
  const unread = items?.reduce((sum, c) => sum + c.unread_count, 0) || 0;

  if (error) return <p className="error">{error}</p>;

  const list = (
    <aside className="inbox__list">
      <header className="inbox__head">
        <h1>Messages</h1>
        {unread > 0 && <span className="muted small">{unread} unread</span>}
      </header>
      {items ? <ConversationList items={items} activeId={id} /> : <p className="muted small">Loading…</p>}
    </aside>
  );

  const thread = active ? (
    <Thread key={active.id} conversation={active} onChanged={loadList} onBack={isMobile ? () => navigate("/inbox") : null} />
  ) : (
    <div className="thread thread--placeholder">
      {id && items ? <p>That conversation wasn't found.</p> : <p className="muted">Choose a conversation to read and reply.</p>}
    </div>
  );

  if (isMobile) return <div className="inbox inbox--mobile">{id ? thread : list}</div>;
  return (
    <div className="inbox">
      {list}
      {thread}
    </div>
  );
}
