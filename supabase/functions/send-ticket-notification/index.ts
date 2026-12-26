import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { serviceKey } from "../_shared/webhook.ts";
import { buildEmailHtml } from "./email.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

const FROM_EMAIL = "Vetus Rex <noreply@vetusrex.online>";
const SUPPORT_EMAIL = "support@vetusrex.online";

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  // Verify request is from Supabase webhook
  const key = serviceKey(req);
  if (!key) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const payload = await req.json();

    // Database webhook payload: { type, table, record, schema, old_record }
    const record = payload.record;
    if (!record || !record.id || !record.subject) {
      console.error("Invalid payload:", JSON.stringify(payload).substring(0, 500));
      return new Response("Invalid payload", { status: 400 });
    }

    const supabase = createClient(SUPABASE_URL, key);

    // Fetch author username from profiles
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", record.user_id)
      .maybeSingle();

    // Si la base no acepta la clave, el pedido no vino del webhook.
    if (profileError) {
      console.error("Error fetching the author:", profileError);
      return new Response(JSON.stringify({ error: "Database error" }), { status: 500 });
    }

    const username = profile?.username || "Unknown";

    // Try to fetch the first message (may not exist yet due to race condition)
    let content = "";
    const { data: messages } = await supabase
      .from("ticket_messages")
      .select("content")
      .eq("ticket_id", record.id)
      .order("created_at", { ascending: true })
      .limit(1);

    if (messages && messages.length > 0) {
      content = messages[0].content;
    }

    const html = buildEmailHtml({
      id: record.id,
      subject: record.subject,
      tag: record.tag || "other",
      priority: record.priority || "normal",
      username,
      content,
    });

    // Send email via Resend
    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [SUPPORT_EMAIL],
        subject: `[Ticket] ${record.subject.substring(0, 200)} — ${username.substring(0, 50)}`,
        html,
      }),
    });

    if (!emailRes.ok) {
      const errBody = await emailRes.text();
      console.error("Resend API error:", errBody);
      return new Response(JSON.stringify({ error: "Email send failed", details: errBody }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const resendData = await emailRes.json();
    console.log(`Ticket notification sent for: ${record.subject} (${record.id})`, resendData);

    return new Response(JSON.stringify({ success: true, resend: resendData }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in send-ticket-notification:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500 }
    );
  }
});
