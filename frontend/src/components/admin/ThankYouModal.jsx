import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, MessageCircle, Mail, Copy, X, Check, Undo2, SkipForward, ChevronRight } from 'lucide-react';
import { toast } from 'react-hot-toast';
import Overlay from '../Overlay';
import Button from '../Button';
import { renderThankYouMessage, thankYouValues, whatsAppLink, emailLink, thankedLabel } from '../../utils/thankYouMessage';

/**
 * After the wedding: say thank you to one guest. The personal note is saved
 * on the guest (it also shows on their page as "A thank-you, just for you");
 * the message can be tweaked for this send, then goes out on WhatsApp, by
 * email or copied. Sending marks the guest as thanked, and how.
 *
 * In bulk (several guests selected), `step` says where we are and `onNext`
 * moves to the next guest after each send, so every message goes out from
 * its own tap (browsers block chats opened in a batch).
 */
export default function ThankYouModal({ isOpen, onClose, guest, template, couple, onUpdateGuest, onMarkThanked, step, onNext }) {
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const [edited, setEdited] = useState(false);

  useEffect(() => {
    if (!guest) return;
    setNote(guest.personal_message || '');
    setEdited(false);
  }, [guest]);

  // Keep the message in step with the note until it's edited by hand.
  useEffect(() => {
    if (!guest || edited) return;
    setMessage(renderThankYouMessage(template, thankYouValues({ ...guest, personal_message: note }, { origin: window.location.origin, couple })));
  }, [guest, note, template, couple, edited]);

  if (!guest) return null;

  const thanked = Boolean(guest.thank_you_sent_at);
  const inQueue = Boolean(onNext && step);
  const finish = () => (inQueue ? onNext() : onClose());
  const isLast = inQueue && step.index + 1 === step.total;

  const saveNote = async () => {
    if ((guest.personal_message || '') === note) return;
    await onUpdateGuest(guest, { personal_message: note });
  };

  const send = async (url, via) => {
    // Open WhatsApp first, straight from the click, so it isn't blocked.
    const tab = url.startsWith('mailto:') ? null : window.open(url, '_blank');
    await saveNote();
    if (!thanked) await onMarkThanked(guest, true, via);
    if (!tab) window.location.href = url;
    finish();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success('Message copied');
    } catch {
      toast.error("Couldn't copy — select the text and copy it");
      return;
    }
    await saveNote();
    if (!thanked) await onMarkThanked(guest, true, 'copy');
  };

  const channelButton = 'flex flex-col items-center gap-2 p-4 rounded-2xl border-2 border-stone-100 bg-white transition-all disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed';

  return (
    <AnimatePresence>
      {isOpen && (
        <Overlay onClose={onClose}>
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="thank-you-title"
          >
            <div className="shrink-0 p-6 border-b border-stone-100 flex justify-between items-start bg-stone-50/50">
              <div>
                {inQueue && (
                  <p className="text-[11px] uppercase tracking-[0.2em] text-[#9A7148] mb-1">Guest {step.index + 1} of {step.total}</p>
                )}
                <h3 id="thank-you-title" className="text-xl font-bold text-stone-800 flex items-center gap-2">
                  <Heart className="w-5 h-5 text-[#A67B5B]" aria-hidden="true" /> Thank {guest.name}
                </h3>
                <p className="text-sm text-stone-500 mt-1">
                  {thanked
                    ? thankedLabel(guest)
                    : guest.checked_in_at ? 'Came to the wedding' : 'Not thanked yet'}
                </p>
              </div>
              <button aria-label="Close" onClick={onClose} className="p-2 hover:bg-stone-200 rounded-full transition-colors text-stone-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
              <div>
                <label htmlFor="thank-you-note" className="block text-sm font-medium text-stone-700 mb-1">A personal note (optional)</label>
                <textarea
                  id="thank-you-note"
                  rows={3}
                  className="input-field w-full"
                  placeholder={`Something just for ${guest.name} — a memory from the day…`}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onBlur={saveNote}
                />
                <p className="mt-1 text-xs text-stone-500">Saved to the guest and shown on their page as “A thank-you, just for you”.</p>
              </div>

              <div>
                <div className="flex items-baseline justify-between mb-1">
                  <label htmlFor="thank-you-message" className="block text-sm font-medium text-stone-700">Message</label>
                  {edited && (
                    <button type="button" className="text-xs text-[#8B5E3C] hover:underline" onClick={() => setEdited(false)}>Reset to template</button>
                  )}
                </div>
                <textarea
                  id="thank-you-message"
                  rows={8}
                  className="input-field w-full text-sm"
                  value={message}
                  onChange={(e) => { setMessage(e.target.value); setEdited(true); }}
                />
                <p className="mt-1 text-xs text-stone-500">Change the wording for everyone in Settings → After the Wedding.</p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <button
                  type="button"
                  className={`${channelButton} hover:border-green-200 hover:bg-green-50`}
                  disabled={!guest.phone}
                  title={guest.phone ? `WhatsApp ${guest.phone}` : 'No phone number'}
                  onClick={() => send(whatsAppLink(guest.phone, message), 'whatsapp')}
                >
                  <MessageCircle className="w-6 h-6 text-green-600" aria-hidden="true" />
                  <span className="text-sm font-bold text-stone-800">WhatsApp</span>
                </button>
                <button
                  type="button"
                  className={`${channelButton} hover:border-[#A67B5B]/30 hover:bg-[#A67B5B]/5`}
                  disabled={!guest.email}
                  title={guest.email ? `Email ${guest.email}` : 'No email address'}
                  onClick={() => send(emailLink(guest.email, `Thank you, ${guest.name}! — ${couple}`, message), 'email')}
                >
                  <Mail className="w-6 h-6 text-[#A67B5B]" aria-hidden="true" />
                  <span className="text-sm font-bold text-stone-800">Email</span>
                </button>
                <button type="button" className={`${channelButton} hover:border-stone-300 hover:bg-stone-50`} onClick={copy}>
                  <Copy className="w-6 h-6 text-stone-500" aria-hidden="true" />
                  <span className="text-sm font-bold text-stone-800">Copy</span>
                </button>
              </div>
            </div>

            {inQueue && (
              <div className="shrink-0 h-1 bg-stone-100" aria-hidden="true">
                <div className="h-full bg-[#A67B5B] transition-all" style={{ width: `${((step.index + 1) / step.total) * 100}%` }} />
              </div>
            )}
            <div className="shrink-0 p-4 bg-stone-50 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-stone-500">
                Sending marks {guest.name} as thanked{inQueue ? ' and moves to the next guest' : ''}.
              </p>
              <div className="flex gap-2">
                {thanked ? (
                  <Button edit size="sm" variant="secondary" icon={Undo2} onClick={() => onMarkThanked(guest, false)}>Not thanked yet</Button>
                ) : (
                  <Button edit size="sm" variant="secondary" icon={Check} onClick={async () => { await saveNote(); await onMarkThanked(guest, true, 'in_person'); finish(); }}>Mark as thanked</Button>
                )}
                {inQueue && (
                  <Button size="sm" variant="secondary" icon={thanked ? ChevronRight : SkipForward} onClick={async () => { await saveNote(); onNext(); }}>
                    {isLast ? 'Finish' : thanked ? 'Next' : 'Skip'}
                  </Button>
                )}
              </div>
            </div>
          </motion.div>
        </Overlay>
      )}
    </AnimatePresence>
  );
}
