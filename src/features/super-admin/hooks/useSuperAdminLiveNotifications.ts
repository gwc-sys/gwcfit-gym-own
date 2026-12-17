import { useEffect, useRef } from "react";

const BASE = (import.meta.env?.VITE_API_URL || "/api/v1").replace(/\/$/, "");

export function buildNotificationsWsUrl(apiBase = BASE, loc?: Pick<Location, "protocol" | "host">): string {
  if (/^https?:\/\//i.test(apiBase)) {
    return `${apiBase.replace(/^http/i, "ws")}/notifications/live`;
  }
  const activeLoc = loc ?? (typeof window !== "undefined" ? window.location : { protocol: "http:", host: "localhost" });
  const wsProto = activeLoc.protocol === "https:" ? "wss:" : "ws:";
  const normalizedBase = apiBase.startsWith("/") ? apiBase : `/${apiBase}`;
  return `${wsProto}//${activeLoc.host}${normalizedBase}/notifications/live`;
}

export function useSuperAdminLiveNotifications(token: string, onChanged: () => void): void {
  const callbackRef = useRef(onChanged);
  callbackRef.current = onChanged;

  useEffect(() => {
    if (!token || typeof WebSocket === "undefined") return;

    let socket: WebSocket | null = null;
    let stopped = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let watchdogTimer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;

    const resetWatchdog = () => {
      if (watchdogTimer) clearTimeout(watchdogTimer);
      watchdogTimer = setTimeout(() => {
        socket?.close();
      }, 45_000);
    };

    const scheduleReconnect = () => {
      if (stopped) return;
      if (retryTimer) clearTimeout(retryTimer);
      const delay = Math.min(30_000, 1_500 * 2 ** Math.min(attempts++, 4));
      retryTimer = setTimeout(connect, delay);
    };

    const connect = () => {
      if (stopped) return;
      try {
        // Keep bearer tokens strictly out of URLs; authenticate via first JSON frame.
        socket = new WebSocket(buildNotificationsWsUrl());
      } catch {
        scheduleReconnect();
        return;
      }
      resetWatchdog();
      socket.onopen = () => {
        if (stopped) {
          socket?.close();
          return;
        }
        socket?.send(JSON.stringify({ access_token: token }));
      };
      socket.onmessage = (event) => {
        if (stopped) return;
        resetWatchdog();
        try {
          const payload = JSON.parse(String(event.data));
          if (payload?.type === "ready") {
            attempts = 0;
          } else if (payload?.type === "notifications_changed") {
            attempts = 0;
            callbackRef.current();
          }
        } catch {
          // Ignore malformed frames
        }
      };
      socket.onerror = () => {
        socket?.close();
      };
      socket.onclose = () => {
        if (watchdogTimer) clearTimeout(watchdogTimer);
        if (!stopped) scheduleReconnect();
      };
    };

    connect();

    return () => {
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (watchdogTimer) clearTimeout(watchdogTimer);
      socket?.close();
    };
  }, [token]);
}
