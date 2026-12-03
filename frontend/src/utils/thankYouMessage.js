/**
 * The thank-you message sent to a guest after the wedding, on WhatsApp or by
 * email (Admin → Guests → Say thank you). Configurable in Admin → Settings →
 * After the Wedding (setting key `thank_you_whatsapp_template`).
 *
 * Placeholders: {name} {first_name} {link} {couple} {note}
 * {link} is the guest's own page, which after the wedding shows the photos,
 * the thank-you card and their personal note. Lines holding {note} are
 * dropped when the guest has no personal note.
 */
export const THANK_YOU_PLACEHOLDERS = [
  { key: '{first_name}', label: "Guest's first word of their name" },
  { key: '{name}', label: "Guest's full name" },
  { key: '{note}', label: 'Their personal note (Guests → Personal message)' },
  { key: '{link}', label: 'Their page: photos and your thank-you card' },
  { key: '{couple}', label: 'Couple names' },
];

export const DEFAULT_THANK_YOU_TEMPLATE = `Dear *{name}*,

Thank you so much for celebrating our wedding with us. Having you there meant the world to us. 💛

{note}

We've put the photos and a little thank-you for you here:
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

/** The values for one guest. */
export const thankYouValues = (guest, { origin, couple }) => ({
  name: guest.name,
  link: `${origin}/invitation/${guest.unique_code}`,
  couple,
  note: guest.personal_message,
});

export const whatsAppLink = (phone, message) =>
  `https://wa.me/${String(phone || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(message)}`;

export const emailLink = (email, subject, message) =>
  `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message.replace(/\*/g, ''))}`;
