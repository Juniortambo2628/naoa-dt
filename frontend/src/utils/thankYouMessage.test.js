import { describe, it, expect } from 'vitest';
import { renderThankYouMessage, thankYouValues, whatsAppLink, emailLink, firstName, DEFAULT_THANK_YOU_TEMPLATE } from './thankYouMessage';

const guest = { name: 'Amina Otieno', unique_code: 'ABC123', personal_message: 'Your dance moves made the night!' };
const values = thankYouValues(guest, { origin: 'https://example.com', couple: 'Dinah & Tze Ren' });

describe('thank-you message', () => {
  it('fills the default template with the guest, their note and their page', () => {
    const text = renderThankYouMessage('', values);
    expect(text).toContain('Hi *Amina*,');
    expect(text).toContain('Thank you so much for being a part of our special day.');
    expect(text).toContain('Your dance moves made the night!');
    expect(text).toContain('https://example.com/t/ABC123');
    expect(text).toContain('Dinah & Tze Ren');
    expect(text).not.toMatch(/\{\w+\}/);
  });

  it('drops the note line when there is no personal note', () => {
    const text = renderThankYouMessage(DEFAULT_THANK_YOU_TEMPLATE, { ...values, note: '  ' });
    expect(text).not.toMatch(/\n{3,}/);
    expect(text).not.toContain('{note}');
  });

  it('uses a custom template', () => {
    expect(renderThankYouMessage('Asante {name}! {link}', values)).toBe('Asante Amina Otieno! https://example.com/t/ABC123');
  });

  it('builds WhatsApp and email links', () => {
    expect(whatsAppLink('+254 712 345 678', 'Hi *you*')).toBe('https://wa.me/254712345678?text=Hi%20*you*');
    expect(emailLink('a@b.co', 'Thanks', 'Hi *you*')).toBe('mailto:a@b.co?subject=Thanks&body=Hi%20you');
    expect(firstName('  Tze Ren Tang ')).toBe('Tze');
  });
});
