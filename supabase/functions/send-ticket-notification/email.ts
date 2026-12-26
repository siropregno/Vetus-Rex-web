import { button, COLOR, escapeHtml, excerpt, FONT, gameWindow, inset, layout, row, SITE_URL, title } from "../_shared/email.ts";

const TAG_LABELS: Record<string, string> = {
  bug: "Bug Report",
  feature_request: "Feature Request",
  account_issue: "Account Issue",
  gameplay: "Gameplay",
  other: "Other",
};

// Los mismos colores que en la web (TICKET_PRIORITIES): emails.test.js avisa si cambian.
export const PRIORITIES: Record<string, { label: string; color: string }> = {
  low: { label: "Low", color: COLOR.muted },
  normal: { label: "Normal", color: COLOR.info },
  high: { label: "High", color: COLOR.quest },
  critical: { label: "Critical", color: COLOR.danger },
};

export function buildEmailHtml(ticket: {
  id: string;
  subject: string;
  tag: string;
  priority: string;
  username: string;
  content: string;
}): string {
  const subject = escapeHtml(ticket.subject);
  const priority = PRIORITIES[ticket.priority] || { label: ticket.priority, color: COLOR.text };
  const message = escapeHtml(excerpt(ticket.content, 300));
  const detail = (label: string, value: string, color = COLOR.text) => `
                <tr>
                  <td width="110" style="padding: 4px 0; font-family: ${FONT}; font-size: 15px; color: ${COLOR.muted};">${label}</td>
                  <td style="padding: 4px 0; font-family: ${FONT}; font-size: 15px; color: ${color};">${escapeHtml(value)}</td>
                </tr>`;

  return layout({
    lang: "en",
    subject,
    body: gameWindow(
      row(title(subject))
        + row(`
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${detail("From", ticket.username)}${detail("Category", TAG_LABELS[ticket.tag] || ticket.tag)}${detail("Priority", priority.label, priority.color)}
                    </table>`)
        // El primer mensaje puede no estar guardado todavía cuando sale el aviso.
        + (message && row(inset(message)))
        + row(button(`${SITE_URL}/en/admin/support/${encodeURIComponent(ticket.id)}`, "View ticket")),
    ),
  });
}
