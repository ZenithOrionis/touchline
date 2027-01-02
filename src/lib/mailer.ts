import nodemailer, { type Transporter } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

let cachedTransportKey: string | null = null;
let cachedTransporter: Transporter<SMTPTransport.SentMessageInfo> | null = null;

export function getSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) {
    return null;
  }

  const parsedPort = Number(process.env.SMTP_PORT || "587");
  const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 587;
  const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
  const secure = secureEnv === "true" || (secureEnv !== "false" && port === 465);
  const from = process.env.SMTP_FROM?.trim() || `Touchline <${user}>`;

  return { host, port, secure, user, pass, from };
}

export function isMailerConfigured(): boolean {
  return getSmtpConfig() !== null;
}

function getTransporter(config: SmtpConfig) {
  const key = `${config.host}:${config.port}:${config.secure}:${config.user}:${config.pass}`;
  if (cachedTransporter && cachedTransportKey === key) {
    return cachedTransporter;
  }

  cachedTransporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  cachedTransportKey = key;
  return cachedTransporter;
}

export function escapeEmailHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatRoleLabel(role: string): string {
  if (role === "CLUB_ADMIN") return "Club Account";
  if (role === "GUARDIAN") return "Guardian Account";
  return "Player Account";
}

export function buildVerificationOtpEmail({
  recipientName,
  role,
  otp,
  expiresMinutes = 10,
}: {
  recipientName: string;
  role: string;
  otp: string;
  expiresMinutes?: number;
}): { subject: string; html: string; text: string } {
  const safeName = escapeEmailHtml(recipientName.trim() || "Player");
  const roleLabel = formatRoleLabel(role);
  const safeRole = escapeEmailHtml(roleLabel);
  const safeOtp = escapeEmailHtml(otp.trim());

  const subject = `${otp.trim()} is your Touchline verification code`;

  const text = [
    `TOUCHLINE — ${roleLabel}`,
    "",
    `Hi ${recipientName.trim() || "there"},`,
    "",
    `Use this ${otp.trim().length}-digit verification code to verify your email and finish creating your Touchline account:`,
    "",
    `    ${otp.trim()}`,
    "",
    `This code expires in ${expiresMinutes} minutes and allows up to 5 verification attempts.`,
    "",
    "If you did not request a Touchline account, you can safely ignore this email.",
    "Safeguarding notice: Never pay anyone to attend a football trial listed on Touchline.",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeOtp} — Touchline Email Verification</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F7F7F4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0B2B1E;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F7F7F4;padding:28px 14px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;background-color:#FFFFFF;border:1px solid #D3DDD6;border-radius:14px;overflow:hidden;">
            <!-- Header Banner -->
            <tr>
              <td style="background-color:#0B2B1E;background-image:linear-gradient(135deg,#0B2B1E 0%,#103828 100%);padding:24px 28px;border-bottom:3px solid #A3E635;">
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                  <tr>
                    <td style="vertical-align:middle;" width="46">
                      <div style="width:38px;height:38px;border-radius:8px;background-color:#A3E635;color:#071E14;font-weight:900;font-size:17px;line-height:38px;text-align:center;letter-spacing:0.5px;">
                        TL
                      </div>
                    </td>
                    <td style="vertical-align:middle;">
                      <div style="font-size:20px;font-weight:800;letter-spacing:1.4px;color:#F7F7F4;text-transform:uppercase;line-height:1.1;">
                        Touchline
                      </div>
                      <div style="font-size:11px;color:#C4D6CC;letter-spacing:0.4px;margin-top:3px;">
                        Association Football Trials &amp; Player Network
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Main Content -->
            <tr>
              <td style="padding:28px 28px 24px 28px;">
                <div style="display:inline-block;background-color:#EEF7DC;color:#0B2B1E;border:1px solid #C5DF92;border-radius:999px;padding:4px 12px;font-size:11px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;">
                  ${safeRole} · Verification
                </div>

                <h1 style="margin:16px 0 10px 0;font-size:22px;line-height:1.25;font-weight:800;color:#0B2B1E;">
                  Confirm your email address
                </h1>

                <p style="margin:0 0 18px 0;font-size:15px;line-height:1.55;color:#274437;">
                  Hi ${safeName}, enter the 6-digit verification code below on Touchline to complete your registration and unlock your account:
                </p>

                <!-- OTP Ticket Box -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:18px 0;">
                  <tr>
                    <td align="center" style="background-color:#F3F8EA;border:2px solid #A3E635;border-radius:12px;padding:22px 16px;">
                      <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.4px;color:#3E5D4E;margin-bottom:8px;">
                        Your Verification Code
                      </div>
                      <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:34px;font-weight:800;letter-spacing:8px;color:#0B2B1E;line-height:1.2;padding-left:8px;">
                        ${safeOtp}
                      </div>
                      <div style="font-size:12px;color:#486657;margin-top:10px;">
                        Expires in <strong>${expiresMinutes} minutes</strong> · Do not share this code with anyone
                      </div>
                    </td>
                  </tr>
                </table>

                <p style="margin:16px 0 0 0;font-size:13px;line-height:1.5;color:#516B5D;">
                  If you didn&apos;t start a Touchline sign-up using this email address, you can safely ignore this message — no account will be created without verification.
                </p>
              </td>
            </tr>

            <!-- Safeguarding Footer -->
            <tr>
              <td style="background-color:#F1F4F1;border-top:1px solid #DCE5DE;padding:16px 28px;">
                <p style="margin:0 0 4px 0;font-size:11px;font-weight:700;color:#0B2B1E;">
                  Touchline Safeguarding Notice
                </p>
                <p style="margin:0;font-size:11px;line-height:1.45;color:#486657;">
                  Never pay anyone to attend a football trial listed on Touchline. Under-18 profiles require guardian approval before becoming visible to verified clubs.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, html, text };
}

export async function sendMail({
  to,
  subject,
  html,
  text,
}: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  const config = getSmtpConfig();
  if (!config) {
    throw new Error(
      "Mail server is not configured (SMTP_HOST, SMTP_USER, and SMTP_PASS are required)."
    );
  }

  const transporter = getTransporter(config);
  await transporter.sendMail({
    from: config.from,
    to,
    subject,
    html,
    text,
  });
}
