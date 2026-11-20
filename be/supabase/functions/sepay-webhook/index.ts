import "@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";

const PAYMENT_CONFIG_TABLE = "payment_config";
const TRANSFER_TYPE_IN = "in";
const TRANSFER_TYPE_OUT = "out";
const DEFAULT_ORDER_PREFIX = "SDPRO";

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

/**
 * Strictly parses finite numbers, returning null for null/undefined/blank strings
 * (avoids Number(null) === 0 and Number("") === 0 pitfalls).
 */
const asNumber = (value: number | string | null | undefined): number | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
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
 * Extracts all candidate ShotDropVN order codes from SePay's `code`, `content`,
 * and `description`. Uses the exact 6-char unambiguous suffix alphabet
 * (`[A-HJ-NP-Z2-9]{6}`) so trailing bank reference IDs (e.g. `FT24...`) are
 * never greedily swallowed, and generates `SDPROxxxxxx`, `SEVQR SDPROxxxxxx`,
 * and `SEVQRSDPROxxxxxx` variants for atomic DB lookup.
 */
const extractOrderCodeCandidates = (
  payload: SePayPayload,
  orderPrefix: string,
): string[] => {
  const prefix = (orderPrefix || DEFAULT_ORDER_PREFIX).trim().toUpperCase();
  const escaped = escapeRegex(prefix);
  const tokenRe = new RegExp(
    `(?:^|[^A-Z0-9]|SEVQR)(${escaped})[\\s-]*([A-HJ-NP-Z2-9]{6})`,
    "gi",
  );

  const candidates = new Set<string>();
  const sources = [
    payload.code ?? "",
    payload.content ?? "",
    payload.description ?? "",
  ];

  for (const raw of sources) {
    if (!raw) continue;
    for (const match of raw.matchAll(tokenRe)) {
      const pfx = match[1]?.toUpperCase();
      const sfx = match[2]?.toUpperCase();
      if (!pfx || !sfx) continue;
      const base = `${pfx}${sfx}`;
      candidates.add(base);
      candidates.add(`SEVQR ${base}`);
      candidates.add(`SEVQR${base}`);
    }
  }

  return Array.from(candidates);
};

Deno.serve(async (req) => {
  if (req.method === "GET") {
    return json({
      ok: true,
      service: "shotdropvn-sepay-webhook",
    });
  }

  if (req.method !== "POST") {
    return json({ success: false, message: "Method not allowed" }, 405);
  }

  const expectedApiKey = Deno.env.get("SEPAY_WEBHOOK_API_KEY")?.trim();
  const authorization = req.headers.get("authorization") ?? "";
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
    transferAmount < 0 ||
    (transferType === TRANSFER_TYPE_IN && transferAmount <= 0) ||
    (transferType !== TRANSFER_TYPE_IN && transferType !== TRANSFER_TYPE_OUT)
  ) {
    return json(
      { success: false, message: "Missing or invalid required transaction fields" },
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

  // Load configured order prefix (fail with 500 on transient DB error so SePay retries)
  const { data: cfg, error: cfgError } = await supabase
    .from(PAYMENT_CONFIG_TABLE)
    .select("order_prefix")
    .eq("id", 1)
    .maybeSingle();

  if (cfgError) {
    console.error("Could not load payment_config", cfgError);
    return json({ success: false, message: "Payment config unavailable" }, 500);
  }

  const orderPrefix = cfg?.order_prefix || DEFAULT_ORDER_PREFIX;
  const candidateCodes =
    transferType === TRANSFER_TYPE_IN
      ? extractOrderCodeCandidates(payload, orderPrefix)
      : [];

  // Process transaction, order claim, and Pro subscription extension atomically in Postgres
  const { data: result, error: rpcError } = await supabase.rpc(
    "process_sepay_webhook",
    {
      p_sepay_transaction_id: transactionId,
      p_gateway: payload.gateway ?? null,
      p_transaction_date: payload.transactionDate ?? null,
      p_account_number: payload.accountNumber ?? null,
      p_sub_account: payload.subAccount ?? null,
      p_payment_code: payload.code?.trim() || null,
      p_content: payload.content ?? null,
      p_transfer_type: transferType,
      p_description: payload.description ?? null,
      p_transfer_amount: transferAmount,
      p_accumulated: asNumber(payload.accumulated),
      p_reference_code: payload.referenceCode ?? null,
      p_raw_payload: payload,
      p_candidate_codes: candidateCodes,
    },
  );

  if (rpcError) {
    console.error("Atomic process_sepay_webhook failed", rpcError);
    // Non-2xx instructs SePay to retry automatically; transaction rolled back cleanly
    return json({ success: false, message: "Could not process webhook" }, 500);
  }

  // SePay considers HTTP 200 + { success: true } a successful delivery
  return json(
    (result && typeof result === "object"
      ? result
      : { success: true, transactionId }) as Record<string, unknown>,
    200,
  );
});
