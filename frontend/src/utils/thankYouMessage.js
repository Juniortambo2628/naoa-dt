/**
 * The thank-you message sent to a guest after the wedding, on WhatsApp or by
 * email (Admin → Guests → Say thank you). Configurable in Admin → Settings →
 * After the Wedding (setting key `thank_you_whatsapp_template`).
 *
 * Placeholders: {name} {first_name} {link} {couple} {note}
 * {link} is the guest's short link (/t/CODE): shared on WhatsApp it shows a
 * preview of the wedding photos, then opens the guest's own page, which after
 * the wedding shows the photos, the thank-you card and their personal note. Lines holding {note} are
 * dropped when the guest has no personal note.
 */
export const THANK_YOU_PLACEHOLDERS = [
  { key: '{first_name}', label: "Guest's first word of their name" },
  { key: '{name}', label: "Guest's full name" },
  { key: '{note}', label: 'Their personal note (Guests → Personal message)' },
  { key: '{link}', label: 'Their link: a preview of the photos, then their page' },
  { key: '{couple}', label: 'Couple names' },
];

export const DEFAULT_THANK_YOU_TEMPLATE = `Hi *{first_name}*,

Thank you so much for being a part of our special day. We greatly appreciate that you made the trip to celebrate our wedding day with us, and we could not have had as much fun on our special day without you by our side.

{note}

We are happy to share pictures and moments from the day. Please click here to access the photos:
{link}

With love,
{couple}`;

const KEYS = /\{(name|first_name|link|couple|note)\}/g;

export const firstName = (name = '') => String(name).trim().split(/\s+/)[0] || '';

export function renderThankYouMessage(template, values = {}) {
  const tpl = template && template.trim() ? template : DEFAULT_THANK_YOU_TEMPLATE;
  const note = String(values.note || '').trim();
  const lines = note ? tpl.split('\n') : tpl.split('\n').filter((l) => !l.includes('{note}'));
  const all = { ...values, note, first_name: values.first_name ?? firstName(values.name) };

  return lines
    .join('\n')
    .replace(KEYS, (_, k) => all[k] ?? '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** The guest's short thank-you link: a photo preview in chats, then their page. */
export const thankYouLink = (guest, origin) => `${origin}/t/${guest.unique_code}`;

/** The values for one guest. */
export const thankYouValues = (guest, { origin, couple }) => ({
  name: guest.name,
  link: thankYouLink(guest, origin),
  couple,
  note: guest.personal_message,
});

export const whatsAppLink = (phone, message) =>
  `https://wa.me/${String(phone || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(message)}`;

export const emailLink = (email, subject, message) =>
  `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message.replace(/\*/g, ''))}`;

/** How a guest was thanked, as the tracker records it (guests.thank_you_via). */
export const THANKED_VIA = {
  whatsapp: 'on WhatsApp',
  email: 'by email',
  copy: 'with a copied message',
  in_person: 'in person',
};

/** "Thanked on WhatsApp, 7 Dec", or "" for a guest not thanked yet. */
export function thankedLabel(guest) {
  if (!guest?.thank_you_sent_at) return '';
  const when = new Date(guest.thank_you_sent_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const via = THANKED_VIA[guest.thank_you_via];
  return via ? `Thanked ${via}, ${when}` : `Thanked ${when}`;
}
