export interface SendEmailResult {
  sent: boolean;
  reason?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export async function sendVerificationEmail(
  to: string,
  name: string,
  verifyUrl: string
): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, reason: "RESEND_API_KEY not configured" };
  }

  const from =
    process.env.EMAIL_FROM?.trim() ||
    process.env.NEXT_PUBLIC_APP_EMAIL?.trim() ||
    "CollabSpace <onboarding@resend.dev>";

  const cleanName = name.trim() || "there";
  const safeName = escapeHtml(cleanName);
  const safeUrl = escapeHtml(verifyUrl);

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:32px 16px;background-color:#FAFAF8;color:#111113;font-family:Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E5E5E0;border-radius:12px;">
      <tr>
        <td style="padding:32px;">
          <p style="margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#1D4ED8;">CollabSpace</p>
          <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;font-weight:600;color:#111113;">Verify your email address</h1>
          <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3F3F46;">
            Hi ${safeName}, thanks for creating a CollabSpace account. Confirm your email address to activate your workspace access.
          </p>
          <p style="margin:24px 0;">
            <a href="${safeUrl}" style="display:inline-block;background-color:#1D4ED8;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:8px;">Verify email</a>
          </p>
          <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#52525B;">
            Or copy and paste this link into your browser:
          </p>
          <p style="margin:0 0 24px;padding:12px;background-color:#F4F4F0;border:1px solid #E5E5E0;border-radius:8px;font-family:'Geist Mono',ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.5;word-break:break-all;color:#111113;">
            ${safeUrl}
          </p>
          <p style="margin:0;font-size:12px;line-height:1.5;color:#71717A;">
            This link expires in 24 hours. If you did not create a CollabSpace account, you can safely ignore this email.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `Hi ${cleanName},`,
    "",
    "Thanks for creating a CollabSpace account. Confirm your email address to activate your workspace access:",
    "",
    verifyUrl,
    "",
    "This link expires in 24 hours. If you did not create a CollabSpace account, you can safely ignore this email.",
  ].join("\n");

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: "Verify your CollabSpace email",
        html,
        text,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      return {
        sent: false,
        reason: `Email provider returned status ${response.status}`,
      };
    }

    return { sent: true };
  } catch {
    return { sent: false, reason: "Failed to reach email provider" };
  }
}
