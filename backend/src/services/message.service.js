import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let mailTransport;

function maskRecipient(recipient = '') {
  const [name, domain] = recipient.split('@');
  if (!domain) return recipient ? `***${recipient.slice(-4)}` : '(missing recipient)';
  return `${name.slice(0, 1)}***@${domain}`;
}

function getMailTransport() {
  if (!env.MAIL_HOST || !env.MAIL_FROM) return null;
  if (!mailTransport) {
    mailTransport = nodemailer.createTransport({
      host: env.MAIL_HOST,
      port: env.MAIL_PORT,
      secure: env.MAIL_SECURE,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      ...(env.MAIL_USER && env.MAIL_PASSWORD
        ? { auth: { user: env.MAIL_USER, pass: env.MAIL_PASSWORD } }
        : {}),
    });
  }
  return mailTransport;
}

async function sendEmail({ to, subject, text }) {
  const transport = getMailTransport();
  if (!transport) {
    console.warn('Email notification skipped: configure MAIL_HOST and MAIL_FROM.');
    return 'skipped';
  }
  if (!to) {
    console.warn('Email notification skipped: recipient email is missing.');
    return 'skipped';
  }
  // Use the authenticated mailbox to avoid SMTP providers rejecting an
  // unverified From address configured separately.
  await transport.sendMail({ from: env.MAIL_USER || env.MAIL_FROM, to, subject, text });
  return 'sent';
}

async function sendSms({ to, body }) {
  if (
    env.TWILIO_MESSAGING_SERVICE_SID &&
    !/^MG[0-9a-fA-F]{32}$/.test(env.TWILIO_MESSAGING_SERVICE_SID)
  ) {
    throw new Error(
      'TWILIO_MESSAGING_SERVICE_SID is invalid: use a Messaging Service SID beginning with MG, not the Account SID beginning with AC.'
    );
  }

  const hasSender = env.TWILIO_MESSAGING_SERVICE_SID || env.TWILIO_FROM;
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !hasSender) {
    console.warn('SMS notification skipped: configure Twilio credentials and either TWILIO_MESSAGING_SERVICE_SID or a Twilio-owned TWILIO_FROM number.');
    return 'skipped';
  }
  if (!to) {
    console.warn('SMS notification skipped: recipient phone number is missing.');
    return 'skipped';
  }
  const phone = to.replace(/[\s()-]/g, '');
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    throw new Error('Recipient phone number must include its country code in E.164 format (for example, +919876543210)');
  }

  const credentials = Buffer.from(
    `${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`
  ).toString('base64');
  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        To: phone,
        Body: body,
        ...(env.TWILIO_MESSAGING_SERVICE_SID
          ? { MessagingServiceSid: env.TWILIO_MESSAGING_SERVICE_SID }
          : { From: env.TWILIO_FROM }),
      }),
      signal: AbortSignal.timeout(10_000),
    }
  );

  if (!response.ok) {
    const providerError = await response.json().catch(() => ({}));
    throw new Error(
      `Twilio returned HTTP ${response.status}${providerError.code ? ` (code ${providerError.code})` : ''}: ${providerError.message || 'message delivery failed'}`
    );
  }
  const result = await response.json().catch(() => ({}));
  console.info(`Twilio accepted SMS request (status: ${result.status || 'queued'}).`);
  return 'sent';
}

export async function sendBookingMessages({ emails = [], sms = [], context = 'booking' }) {
  if (process.env.NODE_ENV === 'test') {
    return [...emails, ...sms].map(() => 'skipped');
  }

  const deliveries = [
    ...emails.map((message) => ({ channel: 'email', to: message.to, promise: sendEmail(message) })),
    ...sms.map((message) => ({ channel: 'SMS', to: message.to, promise: sendSms(message) })),
  ];
  const results = await Promise.allSettled(deliveries.map((delivery) => delivery.promise));
  for (const [index, result] of results.entries()) {
    if (result.status === 'rejected') {
      console.warn(
        `Could not deliver ${deliveries[index].channel} notification for ${context} to ${maskRecipient(deliveries[index].to)}:`,
        result.reason.message
      );
    } else {
      console.info(
        `${deliveries[index].channel} notification ${result.value} for ${context}.`
      );
    }
  }
  return results.map((result) =>
    result.status === 'fulfilled' ? result.value : 'failed'
  );
}
