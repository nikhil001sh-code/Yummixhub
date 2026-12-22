import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Content-Type": "application/json",
};

interface OrderItem {
  id?: number;
  name: string;
  qty: number;
  price?: number;
}

interface OrderRow {
  id: string;
  customer_name: string;
  phone: string;
  email: string;
  address: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  coupon_code: string | null;
  status: string;
  created_at: string;
  notified_at: string | null;
}

function escapeHtml(input: unknown): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Normalizes Indian & international phone numbers to E.164 format (+91XXXXXXXXXX). */
function normalizePhone(raw: string): string {
  const digitsOnly = String(raw ?? "").replace(/[^\d+]/g, "");
  if (!digitsOnly) return "";
  if (digitsOnly.startsWith("+")) return digitsOnly;
  if (digitsOnly.length === 10) return `+91${digitsOnly}`;
  if (digitsOnly.length === 12 && digitsOnly.startsWith("91")) return `+${digitsOnly}`;
  if (digitsOnly.length === 11 && digitsOnly.startsWith("0")) return `+91${digitsOnly.slice(1)}`;
  return `+${digitsOnly}`;
}

function buildItemsSummaryText(items: OrderItem[]): string {
  if (!Array.isArray(items) || items.length === 0) return "No items listed";
  return items.map((i) => `${i.qty}x ${i.name}`).join(", ");
}

function buildAdminEmailHtml(order: OrderRow): string {
  const itemsRows = (Array.isArray(order.items) ? order.items : [])
    .map((item) => {
      const lineTotal = item.price ? `₹${Number(item.price) * Number(item.qty)}` : "";
      return `
        <tr>
          <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;font-size:14px;color:#1e1e1e;">
            ${escapeHtml(item.qty)} × <strong>${escapeHtml(item.name)}</strong>
          </td>
          <td style="padding:8px 0;border-bottom:1px solid #f1f5f9;font-size:14px;color:#1e1e1e;text-align:right;font-weight:600;">
            ${escapeHtml(lineTotal)}
          </td>
        </tr>`;
    })
    .join("");

  const cleanDigits = normalizePhone(order.phone).replace(/^\+/, "");
  const waLink = cleanDigits ? `https://wa.me/${cleanDigits}` : "";

  return `
  <div style="font-family:Inter,Arial,sans-serif;background:#FFF9F2;padding:24px;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #fed7aa;">
      <div style="background:#C62828;color:#ffffff;padding:20px 24px;">
        <h2 style="margin:0;font-size:20px;">New Order Received — #${escapeHtml(order.id)}</h2>
        <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">Yummix HuB Storefront Alert</p>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 12px;font-size:14px;color:#334155;">
          <strong>Customer:</strong> ${escapeHtml(order.customer_name)}<br/>
          <strong>Phone / WhatsApp:</strong> ${escapeHtml(order.phone)}
          ${waLink ? ` &nbsp;•&nbsp; <a href="${escapeHtml(waLink)}" style="color:#16a34a;font-weight:700;text-decoration:none;">Open WhatsApp</a>` : ""}<br/>
          <strong>Email:</strong> ${escapeHtml(order.email)}<br/>
          <strong>Address:</strong> ${escapeHtml(order.address)}
        </p>

        <table style="width:100%;border-collapse:collapse;margin:16px 0;">
          <thead>
            <tr>
              <th style="text-align:left;font-size:11px;text-transform:uppercase;color:#64748b;padding-bottom:6px;border-bottom:2px solid #e2e8f0;">Item</th>
              <th style="text-align:right;font-size:11px;text-transform:uppercase;color:#64748b;padding-bottom:6px;border-bottom:2px solid #e2e8f0;">Amount</th>
            </tr>
          </thead>
          <tbody>${itemsRows}</tbody>
        </table>

        <div style="background:#FFF9F2;border-radius:12px;padding:14px;font-size:13px;color:#334155;">
          <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
            <span>Subtotal:</span> <strong>₹${escapeHtml(order.subtotal)}</strong>
          </div>
          ${Number(order.discount) > 0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:4px;color:#15803d;"><span>Discount (${escapeHtml(order.coupon_code || "COUPON")}):</span> <strong>-₹${escapeHtml(order.discount)}</strong></div>` : ""}
          <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
            <span>Tax (5%):</span> <strong>₹${escapeHtml(order.tax)}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:16px;color:#C62828;font-weight:800;border-top:1px solid #fed7aa;padding-top:8px;">
            <span>Total Paid:</span> <span>₹${escapeHtml(order.total)}</span>
          </div>
        </div>
      </div>
    </div>
  </div>`;
}

async function sendAdminEmail(order: OrderRow, fallbackAdminEmail: string | null) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const toEmail = Deno.env.get("ADMIN_EMAIL") || fallbackAdminEmail;
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || "Yummix HuB <onboarding@resend.dev>";

  if (!apiKey) {
    return { sent: false, skipped: true, reason: "Missing RESEND_API_KEY secret" };
  }
  if (!toEmail) {
    return { sent: false, skipped: true, reason: "Missing ADMIN_EMAIL secret and no admin email in DB" };
  }

  const itemsText = buildItemsSummaryText(order.items);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [toEmail],
      subject: `🔥 New Order #${order.id} — ₹${order.total} (${order.customer_name})`,
      html: buildAdminEmailHtml(order),
      text: [
        `New Order #${order.id} — Yummix HuB`,
        `Customer: ${order.customer_name}`,
        `Phone: ${order.phone}`,
        `Email: ${order.email}`,
        `Address: ${order.address}`,
        `Items: ${itemsText}`,
        `Total: ₹${order.total}`,
      ].join("\n"),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { sent: false, skipped: false, error: data?.message || `Resend HTTP ${res.status}` };
  }
  return { sent: true, id: data?.id || null };
}

async function sendCustomerMessage(order: OrderRow) {
  const toE164 = normalizePhone(order.phone);
  if (!toE164) {
    return { sent: false, skipped: true, reason: "Customer phone number missing" };
  }

  const itemsText = buildItemsSummaryText(order.items);
  const bodyText = `Hey ${order.customer_name}! Thanks for ordering from Yummix HuB. Order #${order.id} (₹${order.total}) is confirmed and being prepared hot! Items: ${itemsText}.`;

  // Option 1: Meta WhatsApp Business Cloud API
  const waToken = Deno.env.get("WHATSAPP_TOKEN");
  const waPhoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  const waTemplate = Deno.env.get("WHATSAPP_TEMPLATE_NAME");
  if (waToken && waPhoneId) {
    const waTo = toE164.replace(/^\+/, "");
    const payload = waTemplate
      ? {
          messaging_product: "whatsapp",
          to: waTo,
          type: "template",
          template: {
            name: waTemplate,
            language: { code: Deno.env.get("WHATSAPP_TEMPLATE_LANG") || "en" },
            components: [
              {
                type: "body",
                parameters: [
                  { type: "text", text: order.customer_name },
                  { type: "text", text: order.id },
                  { type: "text", text: `₹${order.total}` },
                ],
              },
            ],
          },
        }
      : {
          messaging_product: "whatsapp",
          to: waTo,
          type: "text",
          text: { body: bodyText },
        };

    const res = await fetch(`https://graph.facebook.com/v21.0/${waPhoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${waToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        sent: false,
        provider: "meta_whatsapp",
        error: data?.error?.message || `Meta WhatsApp HTTP ${res.status}`,
      };
    }
    return {
      sent: true,
      provider: "meta_whatsapp",
      id: data?.messages?.[0]?.id || null,
    };
  }

  // Option 2: Twilio (SMS or WhatsApp based on TWILIO_FROM_NUMBER prefix)
  const twilioSid = Deno.env.get("TWILIO_ACCOUNT_SID");
  const twilioToken = Deno.env.get("TWILIO_AUTH_TOKEN");
  const twilioFrom = Deno.env.get("TWILIO_FROM_NUMBER");
  if (twilioSid && twilioToken && twilioFrom) {
    const isWhatsApp = twilioFrom.startsWith("whatsapp:");
    const form = new URLSearchParams({
      From: twilioFrom,
      To: isWhatsApp ? `whatsapp:${toE164}` : toE164,
      Body: bodyText,
    });
    const auth = btoa(`${twilioSid}:${twilioToken}`);
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        sent: false,
        provider: isWhatsApp ? "twilio_whatsapp" : "twilio_sms",
        error: data?.message || `Twilio HTTP ${res.status}`,
      };
    }
    return {
      sent: true,
      provider: isWhatsApp ? "twilio_whatsapp" : "twilio_sms",
      id: data?.sid || null,
    };
  }

  return {
    sent: false,
    skipped: true,
    reason: "Configure either Meta WhatsApp (WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID) or Twilio (TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + TWILIO_FROM_NUMBER) secrets",
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: corsHeaders,
    });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const orderId = String(body?.order_id || "").trim().toUpperCase();
    if (!orderId) {
      return new Response(JSON.stringify({ error: "order_id is required" }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Atomically claim the order BEFORE sending (prevents duplicate emails/SMS on retries)
    const { data: order, error: claimErr } = await adminClient
      .from("orders")
      .update({ notified_at: new Date().toISOString() })
      .eq("id", orderId)
      .is("notified_at", null)
      .select("id, customer_name, phone, email, address, items, subtotal, discount, tax, total, coupon_code, status, created_at, notified_at")
      .maybeSingle<OrderRow>();

    if (claimErr || !order) {
      return new Response(JSON.stringify({ skipped: true, reason: "Order not found or already notified" }), {
        status: 200,
        headers: corsHeaders,
      });
    }

    // Fallback admin email from public.admins if ADMIN_EMAIL secret is not set
    const { data: adminRow } = await adminClient
      .from("admins")
      .select("email")
      .limit(1)
      .maybeSingle<{ email: string }>();

    const [emailResult, customerResult] = await Promise.all([
      sendAdminEmail(order, adminRow?.email ?? null),
      sendCustomerMessage(order),
    ]);

    // Release claim only if neither channel actually sent (keeps unconfigured/failed orders retryable)
    if (!emailResult.sent && !customerResult.sent) {
      await adminClient
        .from("orders")
        .update({ notified_at: null })
        .eq("id", order.id);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        order_id: order.id,
        admin_email: emailResult,
        customer_message: customerResult,
      }),
      { status: 200, headers: corsHeaders }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Unexpected error" }),
      { status: 500, headers: corsHeaders }
    );
  }
});
