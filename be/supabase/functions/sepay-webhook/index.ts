import "@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SEPAY_TRANSACTIONS_TABLE = "sepay_transactions";
const ORDERS_TABLE = "pro_payment_orders";
const SUBSCRIPTIONS_TABLE = "subscriptions";
const PAYMENT_CONFIG_TABLE = "payment_config";

const TRANSFER_TYPE_IN = "in";
const TRANSFER_TYPE_OUT = "out";
const DEFAULT_ORDER_PREFIX = "SDPRO";
const DEFAULT_PRO_DURATION_DAYS = 30;
const PRO_MAX_ACTIVE_SESSIONS = 20;

type SePayPayload = {
  id: number | string;
  gateway?: string | null;
  transactionDate?: string | null;
  accountNumber?: string | null;
  subAccount?: string | null;
  code?: string | null;
  content?: string | null;
  transferType?: typeof TRANSFER_TYPE_IN | typeof TRANSFER_TYPE_OUT | string | null;
  description?: string | null;
  transferAmount?: number | string | null;
  accumulated?: number | string | null;
  referenceCode?: string | null;
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

const asNumber = (value: number | string | null | undefined) => {
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
};

const timingSafeEqual = (a: string, b: string): boolean => {
  const aBytes = new TextEncoder().encode(a);
  const bBytes = new TextEncoder().encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
};

const escapeRegex = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Extracts a ShotDropVN order code (e.g. SDPRO8K4M2P) from SePay's `code`,
 * `content`, or `description` fields. Handles optional spaces/hyphens inserted
 * by some Vietnamese bank apps (e.g. "SDPRO 8K4M2P" -> "SDPRO8K4M2P").
 */
const extractOrderCode = (
  payload: SePayPayload,
  orderPrefix: string,
): string | null => {
  const prefix = (orderPrefix || DEFAULT_ORDER_PREFIX).trim().toUpperCase();
  const escaped = escapeRegex(prefix);
  const directRe = new RegExp(`\\b(${escaped}[A-Z0-9]{6,10})\\b`, "i");
  const spacedRe = new RegExp(`(${escaped})[\\s-]*([A-Z0-9]{6,10})`, "i");

  const sources = [
    payload.code ?? "",
    payload.content ?? "",
    payload.description ?? "",
  ];

  for (const raw of sources) {
    if (!raw) continue;
    const direct = raw.match(directRe);
    if (direct?.[1]) return direct[1].toUpperCase();

    const spaced = raw.match(spacedRe);
    if (spaced?.[1] && spaced?.[2]) {
      return `${spaced[1]}${spaced[2]}`.toUpperCase();
    }
  }
  return null;
};

Deno.serve(async (req) => {
  // Minimal health check (never leaks secrets or transactions)
  if (req.method === "GET") {
    return json({
      ok: true,
      service: "shotdropvn-sepay-webhook",
    });
  }

  if (req.method !== "POST") {
    return json({ success: false, message: "Method not allowed" }, 405);
  }

  // Configure in Supabase Secrets:
  // supabase secrets set SEPAY_WEBHOOK_API_KEY=<the API key configured in SePay>
  const expectedApiKey = Deno.env.get("SEPAY_WEBHOOK_API_KEY")?.trim();
  const authorization = req.headers.get("authorization") ?? "";
  // SePay sends `Authorization: Apikey <key>` (case-insensitive auth scheme)
  const suppliedApiKey = authorization.match(/^apikey\s+(.+)$/i)?.[1]?.trim();
  if (
    !expectedApiKey ||
    !suppliedApiKey ||
    !timingSafeEqual(suppliedApiKey, expectedApiKey)
  ) {
    console.warn("Rejected SePay webhook: invalid or missing API key");
    return json({ success: false, message: "Unauthorized" }, 401);
  }

  let payload: SePayPayload;
  try {
    payload = await req.json();
  } catch {
    return json({ success: false, message: "Invalid JSON payload" }, 400);
  }

  const transactionId = String(payload.id ?? "").trim();
  const transferAmount = asNumber(payload.transferAmount);
  const transferType = payload.transferType;

  if (
    !transactionId ||
    transferAmount === null ||
    (transferType !== TRANSFER_TYPE_IN && transferType !== TRANSFER_TYPE_OUT)
  ) {
    return json(
      { success: false, message: "Missing required transaction fields" },
      400,
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Missing Supabase service-role configuration");
    return json({ success: false, message: "Server configuration error" }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Atomic idempotent insert into sepay_transactions
  const { error: insertError } = await supabase
    .from(SEPAY_TRANSACTIONS_TABLE)
    .insert({
      sepay_transaction_id: transactionId,
      gateway: payload.gateway ?? null,
      transaction_date: payload.transactionDate ?? null,
      account_number: payload.accountNumber ?? null,
      sub_account: payload.subAccount ?? null,
      payment_code: payload.code?.trim() || null,
      content: payload.content ?? null,
      transfer_type: transferType,
      description: payload.description ?? null,
      transfer_amount: transferAmount,
      accumulated: asNumber(payload.accumulated),
      reference_code: payload.referenceCode ?? null,
      raw_payload: payload,
      processed: false,
    });

  if (insertError) {
    if (insertError.code === "23505") {
      return json({ success: true, transactionId, duplicate: true });
    }
    console.error("Could not persist SePay transaction", insertError);
    return json({ success: false, message: "Could not save transaction" }, 500);
  }

  if (transferType !== TRANSFER_TYPE_IN) {
    return json({
      success: true,
      transactionId,
      upgraded: false,
      reason: "not_incoming",
    });
  }

  // 2. Load payment config (order prefix + pro duration days)
  const { data: cfg } = await supabase
    .from(PAYMENT_CONFIG_TABLE)
    .select("order_prefix, pro_duration_days, account_number")
    .eq("id", 1)
    .maybeSingle();

  const orderPrefix = cfg?.order_prefix || DEFAULT_ORDER_PREFIX;
  const durationDays = Number(cfg?.pro_duration_days) || DEFAULT_PRO_DURATION_DAYS;

  const orderCode = extractOrderCode(payload, orderPrefix);
  if (!orderCode) {
    return json({
      success: true,
      transactionId,
      upgraded: false,
      reason: "no_matching_order_code",
    });
  }

  // 3. Look up matching pending/expired order (matches both `SDPROxxxxxx` and `SEVQR SDPROxxxxxx`)
  const { data: order, error: orderLookupError } = await supabase
    .from(ORDERS_TABLE)
    .select("*")
    .in("order_code", [orderCode, `SEVQR ${orderCode}`, `SEVQR${orderCode}`])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (orderLookupError) {
    console.error("Could not look up payment order", orderLookupError);
    return json({ success: false, message: "Order lookup failed" }, 500);
  }

  if (!order) {
    return json({
      success: true,
      transactionId,
      orderCode,
      upgraded: false,
      reason: "order_not_found",
    });
  }

  if (order.status === "paid") {
    return json({
      success: true,
      transactionId,
      orderCode,
      upgraded: false,
      reason: "order_already_paid",
    });
  }

  if (order.status === "cancelled") {
    return json({
      success: true,
      transactionId,
      orderCode,
      upgraded: false,
      reason: "order_cancelled",
    });
  }

  // Verify receiving account matches (accepts main account or subAccount VA)
  const expectedAcc = String(order.account_number || "").replace(/\s+/g, "");
  const receivedAcc = String(payload.accountNumber || "").replace(/\s+/g, "");
  const receivedSubAcc = String(payload.subAccount || "").replace(/\s+/g, "");
  if (
    expectedAcc &&
    receivedAcc &&
    receivedAcc !== expectedAcc &&
    receivedSubAcc !== expectedAcc
  ) {
    console.warn("SePay account mismatch", { expectedAcc, receivedAcc, receivedSubAcc });
    return json({
      success: true,
      transactionId,
      orderCode,
      upgraded: false,
      reason: "account_mismatch",
    });
  }

  // Verify paid amount covers the order amount (100,000 VND/month)
  const expectedAmount = Number(order.amount_vnd) || 100000;
  if (transferAmount < expectedAmount) {
    console.warn("SePay underpayment ignored", {
      orderCode,
      expectedAmount,
      transferAmount,
    });
    return json({
      success: true,
      transactionId,
      orderCode,
      upgraded: false,
      reason: "insufficient_amount",
      expectedAmount,
      transferAmount,
    });
  }

  // 4. Atomically claim and mark the order as paid
  const nowIso = new Date().toISOString();
  const { data: claimedOrder, error: claimError } = await supabase
    .from(ORDERS_TABLE)
    .update({
      status: "paid",
      sepay_transaction_id: transactionId,
      paid_amount: Math.round(transferAmount),
      paid_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", order.id)
    .in("status", ["pending", "expired"])
    .select("*")
    .maybeSingle();

  if (claimError) {
    console.error("Failed to mark order paid", claimError);
    return json({ success: false, message: "Could not update order" }, 500);
  }

  if (!claimedOrder) {
    return json({
      success: true,
      transactionId,
      orderCode,
      upgraded: false,
      reason: "order_already_claimed",
    });
  }

  // 5. Upgrade or extend user's Pro subscription
  const { data: existingSub } = await supabase
    .from(SUBSCRIPTIONS_TABLE)
    .select("plan, status, expires_at")
    .eq("user_id", claimedOrder.user_id)
    .maybeSingle();

  const nowMs = Date.now();
  const existingExpMs = existingSub?.expires_at
    ? new Date(existingSub.expires_at).getTime()
    : 0;
  const baseMs =
    existingSub?.plan === "pro" &&
    existingSub?.status === "active" &&
    Number.isFinite(existingExpMs) &&
    existingExpMs > nowMs
      ? existingExpMs
      : nowMs;

  const addedDays = (Number(claimedOrder.months) || 1) * durationDays;
  const newExpiresIso = new Date(
    baseMs + addedDays * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { error: subUpsertError } = await supabase
    .from(SUBSCRIPTIONS_TABLE)
    .upsert(
      {
        user_id: claimedOrder.user_id,
        plan: "pro",
        status: "active",
        max_active_sessions: PRO_MAX_ACTIVE_SESSIONS,
        max_photos_per_session: null,
        allow_desktop_sync: true,
        allow_watermark_off: true,
        expires_at: newExpiresIso,
        updated_at: nowIso,
      },
      { onConflict: "user_id" },
    );

  if (subUpsertError) {
    console.error("Failed to upgrade subscription to Pro", subUpsertError);
    // Revert order back to pending so SePay retry can recover cleanly
    await supabase
      .from(ORDERS_TABLE)
      .update({
        status: "pending",
        sepay_transaction_id: null,
        paid_amount: null,
        paid_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", claimedOrder.id);
    return json({ success: false, message: "Could not activate Pro plan" }, 500);
  }

  // 6. Link audit row to the matched order and user
  await supabase
    .from(SEPAY_TRANSACTIONS_TABLE)
    .update({
      matched_order_id: claimedOrder.id,
      matched_user_id: claimedOrder.user_id,
      processed: true,
    })
    .eq("sepay_transaction_id", transactionId);

  // SePay considers HTTP 200 + { success: true } a successful delivery.
  return json({
    success: true,
    transactionId,
    orderCode,
    userId: claimedOrder.user_id,
    upgraded: true,
    plan: "pro",
    expiresAt: newExpiresIso,
  });
});
