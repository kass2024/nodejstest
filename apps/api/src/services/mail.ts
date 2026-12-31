import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export function mailEnabled(): boolean {
  return Boolean(env.smtpHost && env.smtpFrom);
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function sendPasswordResetEmail(to: string, name: string, link: string, minutes: number): Promise<void> {
  const transport = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: env.smtpUser ? { user: env.smtpUser, pass: env.smtpPassword } : undefined,
  });
  const note = `This link works once and expires in ${minutes} minutes. If you did not ask for it, ignore this email: your password stays the same.`;
  await transport.sendMail({
    from: env.smtpFrom,
    to,
    subject: `Reset your ${env.appName} password`,
    text: `Hello ${name},\n\nChoose a new ${env.appName} password here:\n${link}\n\n${note}`,
    html: `<div style="font-family:Arial,sans-serif;color:#10233F;max-width:480px;line-height:1.5">
<p>Hello ${escapeHtml(name)},</p><p>Choose a new ${escapeHtml(env.appName)} password:</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#173A6B;color:#fff;padding:12px 18px;text-decoration:none;border-radius:2px">Reset password</a></p>
<p style="color:#4C5C70;font-size:13px">${note}</p></div>`,
  });
}
