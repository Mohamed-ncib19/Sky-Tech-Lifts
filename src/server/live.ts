import { Client } from "pg";
import type { prisma, Tx } from "@/server/db";

// Live updates (docs/DECISIONS.md D-017). Every saved change is announced on a
// PostgreSQL channel from inside its own transaction, so the announcement
// leaves the database if and only if the change was committed, and it reaches
// every running copy of the application. Open screens hold one streaming
// connection (/api/live) and re-read their data when something is announced.
//
// An announcement never carries business data: "something of this kind
// changed", or "these people have a new notification with this title".

export const LIVE_CHANNEL = "app_live";

export type LiveEvent =
  // A record of this kind was created or changed. Screens re-read what they show.
  | { type: "changed"; entity: string }
  // These users received a notification.
  | { type: "notified"; userIds: string[]; title: string; linkPath: string | null };

// PostgreSQL limits a payload to 8000 bytes; recipients are sent in groups.
const RECIPIENTS_PER_EVENT = 100;

export async function publishLive(db: Tx | typeof prisma, event: LiveEvent): Promise<void> {
  const events: LiveEvent[] = [];
  if (event.type === "notified") {
    for (let i = 0; i < event.userIds.length; i += RECIPIENTS_PER_EVENT) {
      events.push({ ...event, userIds: event.userIds.slice(i, i + RECIPIENTS_PER_EVENT) });
    }
  } else {
    events.push(event);
  }
  for (const item of events) {
    await db.$executeRaw`SELECT pg_notify(${LIVE_CHANNEL}, ${JSON.stringify(item)})`;
  }
}

type Listener = (event: LiveEvent) => void;

// One listening connection per process, shared by every open stream. Kept on
// globalThis so a development reload does not open a second one.
type Hub = { listeners: Set<Listener>; client: Client | null; connecting: Promise<void> | null; stopped: boolean };
const globalForLive = globalThis as unknown as { liveHub?: Hub };
const hub: Hub = (globalForLive.liveHub ??= { listeners: new Set(), client: null, connecting: null, stopped: false });

const RECONNECT_MS = 2000;

function connect(): Promise<void> {
  if (hub.client) return Promise.resolve();
  hub.connecting ??= (async () => {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    const client = new Client({ connectionString });
    const lost = () => {
      if (hub.client !== client) return;
      hub.client = null;
      // Announcements made while disconnected are missed; screens also re-read
      // when their own connection comes back, which covers the gap.
      if (!hub.stopped && hub.listeners.size > 0) setTimeout(() => void connect().catch(() => {}), RECONNECT_MS);
    };
    client.on("error", lost);
    client.on("end", lost);
    client.on("notification", (message) => {
      if (message.channel !== LIVE_CHANNEL || !message.payload) return;
      let event: LiveEvent;
      try {
        event = JSON.parse(message.payload) as LiveEvent;
      } catch {
        return;
      }
      for (const listener of hub.listeners) {
        try {
          listener(event);
        } catch {
          // One broken stream never stops the others.
        }
      }
    });
    await client.connect();
    await client.query(`LISTEN ${LIVE_CHANNEL}`);
    hub.client = client;
  })().finally(() => {
    hub.connecting = null;
  });
  return hub.connecting;
}

// Starts delivering announcements to `listener`. Resolves once the process is
// listening; the returned function stops the delivery.
export async function subscribeLive(listener: Listener): Promise<() => void> {
  hub.stopped = false;
  hub.listeners.add(listener);
  try {
    await connect();
  } catch (error) {
    hub.listeners.delete(listener);
    throw error;
  }
  return () => {
    hub.listeners.delete(listener);
  };
}

// Closes the listening connection (tests, shutdown).
export async function stopLive(): Promise<void> {
  hub.stopped = true;
  hub.listeners.clear();
  const client = hub.client;
  hub.client = null;
  if (client) await client.end().catch(() => {});
}
