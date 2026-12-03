import { useEffect, useRef, useState } from "react";
import { tokens } from "./api";

/**
 * One WebSocket per tab, shared by every component.
 * - Reconnects automatically with backoff (so a server restart heals itself).
 * - Authenticates by sending the access token as a message, never in the URL.
 * - Components subscribe to event types with useRealtime("inquiry.created", handler).
 */

const listeners = new Map(); // event type -> Set of handlers
const statusListeners = new Set();
let socket = null;
let status = "offline"; // "connecting" | "live" | "offline"
let retries = 0;
let reconnectTimer = null;
let pingTimer = null;

function socketUrl() {
  if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL;
  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  return `${protocol}://${window.location.host}/ws/events/`;
}

function setStatus(next) {
  status = next;
  statusListeners.forEach((fn) => fn(next));
}

function dispatch(type, data) {
  listeners.get(type)?.forEach((fn) => fn(data));
  listeners.get("*")?.forEach((fn) => fn({ type, data }));
}

export function authenticate() {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "auth", token: tokens.get()?.access || null }));
  }
}

export function startRealtime() {
  if (typeof WebSocket === "undefined") return;
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;

  setStatus("connecting");
  socket = new WebSocket(socketUrl());

  socket.onopen = () => {
    retries = 0;
    setStatus("live");
    authenticate();
    clearInterval(pingTimer);
    // Keep idle connections from being closed by proxies.
    pingTimer = setInterval(() => socket?.readyState === WebSocket.OPEN && socket.send('{"type":"ping"}'), 25000);
  };

  socket.onmessage = (message) => {
    try {
      const { type, data } = JSON.parse(message.data);
      if (type && type !== "pong") dispatch(type, data);
    } catch {
      /* ignore anything that isn't our JSON */
    }
  };

  socket.onclose = () => {
    clearInterval(pingTimer);
    setStatus("offline");
    const delay = Math.min(30000, 1000 * 2 ** retries) + Math.random() * 500;
    retries += 1;
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(startRealtime, delay);
  };

  socket.onerror = () => socket?.close();
}

// Re-authenticate the socket whenever the user logs in, logs out or their token refreshes.
if (typeof window !== "undefined") {
  window.addEventListener("estatehub:auth", authenticate);
  // Reconnect quickly when the tab comes back online.
  window.addEventListener("online", () => {
    retries = 0;
    startRealtime();
  });
}

export function subscribe(type, handler) {
  if (!listeners.has(type)) listeners.set(type, new Set());
  listeners.get(type).add(handler);
  return () => listeners.get(type)?.delete(handler);
}

/** Run `handler(data)` whenever an event of `type` (or any of `types`) arrives. */
export function useRealtime(types, handler) {
  const ref = useRef(handler);
  ref.current = handler;
  const key = Array.isArray(types) ? types.join("|") : types;
  useEffect(() => {
    const unsubscribers = key.split("|").map((type) => subscribe(type, (data) => ref.current(data, type)));
    return () => unsubscribers.forEach((off) => off());
  }, [key]);
}

/** "connecting" | "live" | "offline", for a small status indicator. */
export function useRealtimeStatus() {
  const [value, setValue] = useState(status);
  useEffect(() => {
    statusListeners.add(setValue);
    return () => statusListeners.delete(setValue);
  }, []);
  return value;
}
