import { createApp } from "./app";
import { env } from "./config/env";
import { startFollowUpReminderJob } from "./jobs/followUpReminders";
import { startLeadRecyclingJob } from "./jobs/leadRecycling";
import { prisma } from "./lib/prisma";

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`Thanjai Property CRM API running on http://localhost:${env.port}`);
  console.log(`API docs available at http://localhost:${env.port}/api/docs`);
  startFollowUpReminderJob();
  startLeadRecyclingJob();
});

let shuttingDown = false;

function shutdown(reason: string, exitCode: number) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.error(`[shutdown] ${reason}`);

  const forceExit = setTimeout(() => {
    console.error("[shutdown] Timed out waiting for open connections");
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  server.close(async () => {
    try {
      await prisma.$disconnect();
    } catch (error) {
      console.error("[shutdown] Failed to disconnect from the database", error);
      exitCode = 1;
    } finally {
      clearTimeout(forceExit);
      process.exit(exitCode);
    }
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM received", 0));
process.on("SIGINT", () => shutdown("SIGINT received", 0));
process.on("uncaughtException", (error) => {
  console.error("[fatal] Uncaught exception", error);
  shutdown("Uncaught exception", 1);
});
process.on("unhandledRejection", (reason) => {
  console.error("[fatal] Unhandled promise rejection", reason);
  shutdown("Unhandled promise rejection", 1);
});
