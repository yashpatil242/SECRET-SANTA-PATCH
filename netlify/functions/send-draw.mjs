import { randomInt, timingSafeEqual } from 'node:crypto';

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

function isSameSecret(received, expected) {
  if (typeof received !== 'string' || !expected) return false;
  const a = Buffer.from(received, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

function shuffle(values) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function makeDerangement(values) {
  // Rejection sampling over uniformly shuffled permutations gives a uniformly
  // selected derangement for this small group of eight people.
  for (let attempt = 0; attempt < 20000; attempt++) {
    const recipients = shuffle(values);
    if (values.every((giver, index) => giver !== recipients[index])) return recipients;
  }
  throw new Error('Could not create a valid random draw.');
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function validEmail(email) {
  return typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export default async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const origin = request.headers.get('origin');
  try {
    if (origin && origin !== new URL(request.url).origin) {
      return json({ error: 'Request origin not allowed.' }, 403);
    }

    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > 25000) return json({ error: 'Request is too large.' }, 413);

    const body = await request.json();
    const { participants, pairA, pairB, selfGifter, adminCode, requestId } = body || {};

    if (!isSameSecret(adminCode, process.env.DRAW_ADMIN_CODE)) {
      return json({ error: 'Organizer access code is incorrect.' }, 401);
    }
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
      return json({ error: 'Email service is not configured yet. Ask the site organizer to finish the Netlify setup.' }, 503);
    }
    if (!Array.isArray(participants) || participants.length !== 11) {
      return json({ error: 'Exactly 11 participants are required.' }, 400);
    }

    const cleaned = participants.map((person) => ({
      name: typeof person?.name === 'string' ? person.name.trim() : '',
      email: typeof person?.email === 'string' ? person.email.trim() : '',
    }));

    if (cleaned.some((person) => !person.name || person.name.length > 80 || !validEmail(person.email))) {
      return json({ error: 'One or more names or email addresses are invalid.' }, 400);
    }
    if (new Set(cleaned.map((person) => person.name.toLocaleLowerCase())).size !== 11) {
      return json({ error: 'Participant names must be unique.' }, 400);
    }
    if (new Set(cleaned.map((person) => person.email.toLocaleLowerCase())).size !== 11) {
      return json({ error: 'Participant email addresses must be unique.' }, 400);
    }

    const isIndex = (value) => Number.isInteger(value) && value >= 0 && value < 11;
    if (!isIndex(pairA) || !isIndex(pairB) || pairA === pairB || !isIndex(selfGifter)) {
      return json({ error: 'The fixed exchange and self-gifting selections are invalid.' }, 400);
    }
    if (selfGifter === pairA || selfGifter === pairB) {
      return json({ error: 'The self-gifting member must be different from the fixed exchange pair.' }, 400);
    }
    if (typeof requestId !== 'string' || !/^[a-zA-Z0-9_-]{10,80}$/.test(requestId)) {
      return json({ error: 'Invalid request identifier. Please try again.' }, 400);
    }

    const remaining = cleaned.map((_, index) => index).filter((index) => ![pairA, pairB, selfGifter].includes(index));
    const randomRecipients = makeDerangement(remaining);
    const assignments = new Array(11);
    assignments[pairA] = pairB;
    assignments[pairB] = pairA;
    assignments[selfGifter] = selfGifter;
    remaining.forEach((giver, index) => { assignments[giver] = randomRecipients[index]; });

    const emails = cleaned.map((giver, index) => {
      const recipient = cleaned[assignments[index]];
      const giverName = escapeHtml(giver.name);
      const recipientName = escapeHtml(recipient.name);
      const selfGift = assignments[index] === index;
      const personalMessage = selfGift
        ? 'This year, your Secret Santa assignment is delightfully unusual: your gift is for yourself. Pick something you will genuinely love.'
        : `Your Secret Santa recipient is <strong>${recipientName}</strong>. Keep it under wraps until the big reveal.`;
      const plainMessage = selfGift
        ? 'This year, your Secret Santa assignment is delightfully unusual: your gift is for yourself. Pick something you will genuinely love.'
        : `Your Secret Santa recipient is ${recipient.name}. Keep it under wraps until the big reveal.`;

      return {
        from: process.env.EMAIL_FROM,
        to: [giver.email],
        subject: 'Your Secret Santa assignment 🎁',
        text: `Hi ${giver.name},\n\n${plainMessage}\n\nHave fun, and keep it secret!\nSecret Santa`,
        html: `<!doctype html><html><body style="margin:0;background:#101612;color:#f4f2e9;font-family:Arial,sans-serif;padding:32px 14px"><div style="max-width:560px;margin:auto;background:#1a241d;border:1px solid #354438;border-radius:16px;padding:30px"><div style="text-align:center;color:#e6c783;letter-spacing:3px;font-size:11px;font-weight:bold">A LITTLE HOLIDAY MISCHIEF</div><h1 style="text-align:center;font-size:32px;margin:14px 0 22px">Secret Santa 🎄</h1><p>Hi ${giverName},</p><p>${personalMessage}</p><p style="margin-top:28px;color:#b9c3b8">Have fun, and keep it secret.<br><strong style="color:#e6c783">— Secret Santa</strong></p></div></body></html>`,
      };
    });

    const resendResponse = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `secret-santa-${requestId}`,
      },
      body: JSON.stringify(emails),
    });

    if (!resendResponse.ok) {
      // Do not send raw provider details or recipient data back to the browser.
      return json({ error: 'The email service did not accept the batch. Check that the sender domain is verified and all addresses are valid, then try again.' }, 502);
    }

    // Intentionally do not return or log the assignments. The browser receives
    // only the count, never the master list.
    return json({ success: true, accepted: 11 });
  } catch {
    return json({ error: 'The draw could not be completed. Please check the setup and try again.' }, 500);
  }
};
