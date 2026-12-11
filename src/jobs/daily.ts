import { sendPaymentReminders } from "@/modules/finance";
import { runMonthlyMaintenance } from "@/modules/maintenance";
import { emailDeliveryOn, pruneSentEmails, pruneSentWhatsapp, sendPendingEmails, sendPendingWhatsapp, whatsappDeliveryOn } from "@/modules/notifications";
import { sendTaskDeadlineNotices } from "@/modules/tasks";

// The work done on a schedule (docs/ARCHITECTURE.md, background work). It runs
// inside the application: shortly after start, then every hour. Every job is
// safe to repeat and safe to run from several copies at once, so no external
// scheduler and no leader election are needed.

const HOUR = 3_600_000;
const MINUTE = 60_000;
const FIRST_RUN_AFTER = 30_000;

type Env = Partial<Record<"NODE_ENV" | "DAILY_JOBS" | "NEXT_PHASE", string>>;

// On in production, off elsewhere; DAILY_JOBS=on|off overrides. Never during the build.
export function dailyJobsEnabled(env: Env = process.env): boolean {
  if (env.NEXT_PHASE === "phase-production-build") return false;
  if (env.DAILY_JOBS === "on" || env.DAILY_JOBS === "off") return env.DAILY_JOBS === "on";
  return env.NODE_ENV === "production";
}

export async function runDailyJobs() {
  return {
    taskDeadlines: await sendTaskDeadlineNotices(),
    paymentReminders: await sendPaymentReminders(),
    // The contracts of projects now in maintenance, and this month's visits.
    monthlyMaintenance: await runMonthlyMaintenance(),
  };
}

type Timer = ReturnType<typeof setInterval>;
const state = globalThis as typeof globalThis & { __dailyJobsTimer?: Timer; __mailTimer?: Timer; __whatsappTimer?: Timer };

export function startDailyJobs(): boolean {
  if (!dailyJobsEnabled() || state.__dailyJobsTimer) return false;
  // A failure is reported and the next hour tries again: the server keeps serving.
  const run = () =>
    void runDailyJobs()
      .then(() => Promise.all([pruneSentEmails(), pruneSentWhatsapp()]))
      .catch((error) => console.error("[jobs] the daily jobs failed", error));
  state.__dailyJobsTimer = setInterval(run, HOUR);
  state.__dailyJobsTimer.unref();
  setTimeout(run, FIRST_RUN_AFTER).unref();
  // Emails waiting in the queue leave every minute (only with a mail server configured).
  if (emailDeliveryOn()) {
    const mail = () => void sendPendingEmails().catch((error) => console.error("[jobs] sending emails failed", error));
    state.__mailTimer = setInterval(mail, MINUTE);
    state.__mailTimer.unref();
  }
  // WhatsApp messages likewise (only with the WhatsApp service configured).
  if (whatsappDeliveryOn()) {
    const send = () => void sendPendingWhatsapp().catch((error) => console.error("[jobs] sending WhatsApp messages failed", error));
    state.__whatsappTimer = setInterval(send, MINUTE);
    state.__whatsappTimer.unref();
  }
  return true;
}
