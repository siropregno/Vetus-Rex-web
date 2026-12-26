import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { serviceKey } from "../_shared/webhook.ts";
import { buildEmailHtml, type NewsLang } from "./email.ts";
import { sendAll } from "./send.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

const FROM_EMAIL = "Vetus Rex <noreply@vetusrex.online>";

const NEWS_LANGS: NewsLang[] = ["en", "es", "de"];

type I18nMap = Partial<Record<string, string>> | null | undefined;

// Resolve a { en, es, de } map to a single string: requested lang → English →
// first non-empty language → flat fallback → "". Mirrors getLocalizedNews on
// the web side so emails match what the site renders.
function pickLang(map: I18nMap, lang: string, flat: string): string {
  if (map && typeof map === "object") {
    if (map[lang]?.trim()) return map[lang] as string;
    if (map.en?.trim()) return map.en as string;
    for (const code of NEWS_LANGS) {
      if (map[code]?.trim()) return map[code] as string;
    }
  }
  return flat || "";
}

function normalizeLang(value: string | null | undefined): NewsLang {
  const code = (value || "en").slice(0, 2).toLowerCase();
  return (NEWS_LANGS as string[]).includes(code) ? (code as NewsLang) : "en";
}

const postBatch = (emails: string[], subject: string, html: string): Promise<Response> =>
  fetch("https://api.resend.com/emails/batch", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(
      emails.map((to) => ({
        from: FROM_EMAIL,
        to,
        subject,
        html,
      }))
    ),
  });

Deno.serve(async (req) => {
  // Webhook sends POST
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

    // Database webhook payload structure
    const record = payload.record;
    const hasTitle = record?.title || record?.title_i18n?.en || record?.title_i18n?.es || record?.title_i18n?.de;
    if (!record || !record.id || !hasTitle) {
      return new Response("Invalid payload", { status: 400 });
    }

    const titleI18n: I18nMap = record.title_i18n || null;
    const contentI18n: I18nMap = record.content_i18n || null;

    // Base article fields shared across languages; title/content are resolved
    // per subscriber language below.
    const base = {
      id: record.id as string,
      tag: (record.tag || "update") as string,
      cover_image_url: (record.cover_image_url || null) as string | null,
    };

    // Create admin client to query all profiles
    const supabase = createClient(SUPABASE_URL, key);

    // Get all users with email notifications enabled, plus their language.
    const { data: subscribers, error: dbError } = await supabase
      .from("profiles")
      .select("email, preferred_language")
      .eq("email_notifications", true)
      .not("email", "is", null);

    if (dbError) {
      console.error("Error fetching subscribers:", dbError);
      return new Response(JSON.stringify({ error: "Database error" }), {
        status: 500,
      });
    }

    if (!subscribers || subscribers.length === 0) {
      console.log("No subscribers found");
      return new Response(JSON.stringify({ sent: 0 }), { status: 200 });
    }

    // Group subscriber emails by their resolved language so each group gets
    // one localized email body / subject.
    const byLang = new Map<NewsLang, string[]>();
    for (const s of subscribers as { email: string; preferred_language?: string | null }[]) {
      const lang = normalizeLang(s.preferred_language);
      const list = byLang.get(lang) || [];
      list.push(s.email);
      byLang.set(lang, list);
    }

    // Send per language: if one fails, the others still go out.
    let totalSent = 0;
    let totalSkipped = 0;
    const failed: string[] = [];
    for (const [lang, emails] of byLang) {
      const article = {
        ...base,
        title: pickLang(titleI18n, lang, record.title),
        content: pickLang(contentI18n, lang, record.content || ""),
      };
      const subject = `Vetus Rex — ${article.title}`;
      const html = buildEmailHtml(article, lang);

      try {
        const { sent, skipped } = await sendAll(emails, (batch) => postBatch(batch, subject, html));
        totalSent += sent;
        totalSkipped += skipped;
      } catch (error) {
        console.error(`Error sending the ${lang} emails:`, error);
        failed.push(lang);
      }
    }

    console.log(`Sent ${totalSent} notification emails (${totalSkipped} addresses skipped) for article: ${pickLang(titleI18n, "en", record.title)}`);

    return new Response(JSON.stringify({ sent: totalSent, skipped: totalSkipped, failed }), {
      status: failed.length ? 500 : 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in send-news-notification:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500 }
    );
  }
});
