const http = require("http");
const { WebSocketServer } = require("ws");
const { app } = require("./app");
const { sequelize } = require("./db");
const { settings } = require("./config");
const { decodeAccessTokenSafe } = require("./security");

const socketsByUser = new Map();

function sendToUser(userId, event, data) {
  const sockets = socketsByUser.get(userId);
  if (!sockets) return;
  const payload = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
  for (const ws of sockets) {
    if (ws.readyState === ws.OPEN) ws.send(payload);
  }
}

async function start() {
  try {
    // Database connect
    await sequelize.authenticate();
    console.log('✅ Database connected successfully');

    // Sync database (development only)
    if (process.env.NODE_ENV === 'development' && process.env.DB_SYNC === 'true') {
      await sequelize.sync({ alter: true });
      console.log('✅ Database synced');
    }

    const server = http.createServer(app);
    const wss = new WebSocketServer({ server, path: "/ws" });

    // ── Auto-cancel expired bookings every 5 minutes ────────────────────
    const { Op } = require("./models");
    const { Booking, Transaction, Notification, CreditHistory } = require("./models");

    async function autoCancelExpiredBookings() {
      try {
        const expired = await Booking.findAll({
          where: { status: "pending", expires_at: { [Op.lt]: new Date() } }
        });
        for (const booking of expired) {
          await booking.update({ status: "cancelled" });

          const txn = await Transaction.findOne({ 
            where: { reference_id: booking.id, type: "booking", status: "success" } 
          });
          if (txn) {
            await txn.update({ reference_id: null });
            await CreditHistory.create({
              user_id: booking.client_id,
              transaction_id: txn.id,
              booking_id: booking.id,
              action: "refunded",
              reason: "Booking expired - provider did not respond in time",
              amount: txn.amount
            });
          }

          await Notification.create({
            user_id: booking.client_id,
            type: "booking_rejected",
            title: "Booking Auto-Cancelled",
            body: "Your booking was automatically cancelled because the provider did not respond in time.",
            link: `/bookings/${booking.id}`,
            extra_data: { booking_id: booking.id }
          });
          console.log(`[auto-cancel] Booking ${booking.id} cancelled`);
        }
        if (expired.length > 0) {
          console.log(`[auto-cancel] Processed ${expired.length} expired bookings`);
        }
      } catch (err) {
        console.error("[auto-cancel] Error:", err.message);
      }
    }

    // Run on staggered schedule so DB is not hammered at startup
    setTimeout(autoCancelExpiredBookings, 5000);
    setInterval(autoCancelExpiredBookings, 5 * 60 * 1000);

    // ── Auto-complete expired in_progress bookings every 5 minutes ───────
    const bookingService = require('./mvc/services/bookingService');
    async function autoCompleteExpiredBookings() {
      try {
        const count = await bookingService.checkExpiredBookings();
        if (count > 0) {
          console.log(`[auto-complete] Processed ${count} in_progress bookings`);
        }
      } catch (err) {
        console.error('[auto-complete] Error:', err.message);
      }
    }
    setTimeout(autoCompleteExpiredBookings, 90000);
    setInterval(autoCompleteExpiredBookings, 5 * 60 * 1000);

    // ── Auto-reconcile recent pending payments (missed Cashfree webhooks) ──
    // Logic lives in paymentService.autoReconcileRecent: checks only the last
    // few days (newest first) so abandoned orders can't block the queue, and uses
    // _processPaymentSuccess so membership renewals actually extend expiry.
    const paymentServiceForReconcile = require("./mvc/services/paymentService");

    async function autoReconcilePendingPayments() {
      try {
        const r = await paymentServiceForReconcile.autoReconcileRecent({ freshBatch: 20, dueBatch: 60 });
        if (r.checked > 0) {
          console.log(
            `[auto-reconcile] checked=${r.checked} success=${r.reconciled} failed=${r.failed} expired=${r.expired} errors=${r.errors}`
          );
        }
      } catch (err) {
        console.error("[auto-reconcile] Error:", err.message);
      }
    }

    if (process.env.DISABLE_AUTO_RECONCILE === 'true' || settings.DEBUG) {
      console.log('[auto-reconcile] Disabled in debug/dev — set DISABLE_AUTO_RECONCILE=false to enable');
    } else {
      setTimeout(autoReconcilePendingPayments, 120000);
      setInterval(autoReconcilePendingPayments, 5 * 60 * 1000);
    }

    // ── Rebook reminders: last N min before end, every interval ────────────
    const rebookDiscountService = require("./mvc/services/rebookDiscountService");
    global.__sendToUser = sendToUser;

    async function sendRebookReminders() {
      try {
        const result = await rebookDiscountService.sendDueReminders();
        if (result?.sent > 0) {
          console.log(`[rebook-reminder] Sent ${result.sent} (checked ${result.checked})`);
        }
      } catch (err) {
        console.error("[rebook-reminder] Error:", err.message);
      }
    }

    setTimeout(sendRebookReminders, 180000);
    setInterval(sendRebookReminders, 2 * 60 * 1000);

    // ── WebSocket Connection ──────────────────────────────────────────────
    wss.on("connection", (ws) => {
      const timer = setTimeout(() => ws.close(4001, "Auth timeout"), 10000);
      let userId = null;

      ws.once("message", (raw) => {
        clearTimeout(timer);
        let auth;
        try {
          auth = JSON.parse(raw.toString());
        } catch {
          ws.close(4002, "Missing token");
          return;
        }
        userId = decodeAccessTokenSafe(auth.token);
        if (!userId) {
          ws.close(4003, "Invalid token");
          return;
        }
        if (!socketsByUser.has(userId)) socketsByUser.set(userId, new Set());
        socketsByUser.get(userId).add(ws);
        ws.send(JSON.stringify({ event: "connected", data: { user_id: userId } }));

        ws.on("message", (msg) => {
          if (msg.toString() === "ping") ws.send("pong");
        });
      });

      ws.on("close", () => {
        if (!userId) return;
        const sockets = socketsByUser.get(userId);
        if (!sockets) return;
        sockets.delete(ws);
        if (!sockets.size) socketsByUser.delete(userId);
      });
    });

    app.locals.sendToUser = sendToUser;

    // Warm home services cache before accepting traffic
    setImmediate(async () => {
      try {
        const serviceController = require('./mvc/controllers/serviceController');
        await serviceController.warmHomeServicesCache();
      } catch (e) {
        console.warn('[warmup] home services:', e.message);
      }
    });

    // Warm admin dashboard stats cache (heavy counts on first load)
    setImmediate(async () => {
      try {
        const adminService = require('./mvc/services/adminService');
        await adminService.getStats();
        console.log('✅ [warmup] Admin dashboard stats cache ready');
      } catch (e) {
        console.warn('[warmup] admin stats:', e.message);
      }
    });

    // ── Start Server ──────────────────────────────────────────────────────
    const PORT = settings.PORT || 5001;
    server.listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
      console.log(`🔗 API: http://localhost:${PORT}/api/v1`);
      console.log(`🔌 WebSocket: ws://localhost:${PORT}/ws`);
      console.log(`🌐 Environment: ${settings.env || 'development'}`);
    });

  } catch (error) {
    console.error("❌ Failed to start server:", error.message);
    process.exit(1);
  }
}

start();

