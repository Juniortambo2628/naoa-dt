import { useMemo, useState } from 'react';
import { X, Heart, Search } from 'lucide-react';
import Overlay from '../Overlay';
import Button from '../Button';
import { thankedLabel } from '../../utils/thankYouMessage';
import { matchesStatus } from '../../utils/guests';

const CHANNELS = [
  ['whatsapp', 'WhatsApp'],
  ['email', 'email'],
  ['in_person', 'in person'],
  ['copy', 'copied'],
];

/**
 * After the wedding: who has been thanked, and how (the thank-you twin of
 * the WhatsApp invite checklist). "Thank" opens the thank-you window for that
 * guest; the tick is for guests thanked in person. Ticks are saved on the
 * guest, so progress is kept across sessions and devices. It starts with the
 * guests who confirmed; untick "Only confirmed guests" to see everyone.
 */
export default function ThankYouChecklistModal({ isOpen, onClose, guests, onThank, onToggleThanked }) {
  const [hideThanked, setHideThanked] = useState(false);
  const [confirmedOnly, setConfirmedOnly] = useState(true);
  const [cameOnly, setCameOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState({}); // optimistic ticks: guestId -> bool

  const pool = useMemo(
    () => guests.filter(g => (!confirmedOnly || matchesStatus(g, 'confirmed')) && (!cameOnly || g.checked_in_at)),
    [guests, confirmedOnly, cameOnly],
  );
  const thankedState = (g) => (g.id in pending ? pending[g.id] : Boolean(g.thank_you_sent_at));
  const thankedCount = pool.filter(thankedState).length;
  const byChannel = CHANNELS
    .map(([via, label]) => [label, pool.filter(g => g.thank_you_sent_at && g.thank_you_via === via).length])
    .filter(([, n]) => n);

  const q = query.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');
  const rows = pool
    .filter(g => !hideThanked || !thankedState(g))
    .filter(g => !q
      || g.name?.toLowerCase().includes(q)
      || g.email?.toLowerCase().includes(q)
      || g.unique_code?.toLowerCase().includes(q)
      || (qDigits.length >= 3 && String(g.phone || '').replace(/\D/g, '').includes(qDigits)))
    .sort((a, b) => {
      if (thankedState(a) !== thankedState(b)) return thankedState(a) ? 1 : -1;
      return (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
    });

  if (!isOpen) return null;

  const toggle = async (guest) => {
    const next = !thankedState(guest);
    setPending(p => ({ ...p, [guest.id]: next }));
    try {
      await onToggleThanked(guest, next);
    } catch {
      setPending(p => ({ ...p, [guest.id]: !next }));
    }
  };

  return (
    <Overlay onClose={onClose} className="flex items-end sm:items-center justify-center sm:p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="thank-checklist-title" className="bg-white w-full sm:max-w-3xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-stone-100 flex items-start justify-between gap-4">
          <div>
            <h3 id="thank-checklist-title" className="text-lg sm:text-xl font-bold text-stone-800 flex items-center gap-2">
              <Heart className="w-5 h-5 text-[#A67B5B]" aria-hidden="true" /> Thank-you Checklist
            </h3>
            <p className="text-xs text-stone-500 mt-1">
              Tap <b>Thank</b> to send on WhatsApp or by email: it&apos;s ticked off for you. Tick by hand for guests you thanked in person.
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-2 rounded-full hover:bg-stone-100 shrink-0">
            <X className="w-5 h-5 text-stone-500" />
          </button>
        </div>

        <div className="px-4 sm:px-6 py-3 bg-stone-50 border-b border-stone-100 flex flex-col gap-3">
          <div>
            <p className="text-sm font-medium text-stone-700">
              {thankedCount} of {pool.length} thanked
              {byChannel.length > 0 && (
                <span className="font-normal text-stone-500"> · {byChannel.map(([label, n]) => `${n} ${label}`).join(' · ')}</span>
              )}
            </p>
            <div className="mt-1 h-2 bg-stone-200 rounded-full overflow-hidden">
              <div className="h-full bg-[#A67B5B] transition-all" style={{ width: `${pool.length ? (thankedCount / pool.length) * 100 : 0}%` }} />
            </div>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, phone, email or code…"
              aria-label="Search guests"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-stone-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#A67B5B]/30"
            />
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-stone-600">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={hideThanked} onChange={(e) => setHideThanked(e.target.checked)} />
              Hide thanked
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={confirmedOnly} onChange={(e) => setConfirmedOnly(e.target.checked)} />
              Only confirmed guests
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={cameOnly} onChange={(e) => setCameOnly(e.target.checked)} />
              Only guests who checked in
            </label>
          </div>
        </div>

        <ul className="overflow-y-auto divide-y divide-stone-100">
          {rows.length === 0 && (
            <li className="p-8 text-center text-sm text-stone-400">
              {pool.length === 0 ? 'No guests here yet.' : q ? `No guests match "${query.trim()}".` : 'All done: everyone has been thanked. 💛'}
            </li>
          )}
          {rows.map(guest => {
            const thanked = thankedState(guest);
            const contact = [guest.phone, guest.email].filter(Boolean).join(' · ') || 'No phone or email';
            return (
              <li key={guest.id} className={`flex items-center gap-3 px-4 sm:px-6 py-3 ${thanked ? 'bg-[#A67B5B]/5' : ''}`}>
                <input
                  type="checkbox"
                  checked={thanked}
                  onChange={() => toggle(guest)}
                  aria-label={thanked ? `${guest.name}: thanked. Untick to undo` : `Mark ${guest.name} as thanked in person`}
                  className="w-5 h-5 accent-[#A67B5B] shrink-0"
                />
                <div className={`flex-1 min-w-0 ${thanked ? 'opacity-70' : ''}`}>
                  <p className="text-sm font-semibold text-stone-800 truncate">{guest.name}</p>
                  <p className="text-[11px] text-stone-500 truncate">
                    {thanked && guest.thank_you_sent_at ? thankedLabel(guest) : contact}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={thanked ? 'secondary' : undefined}
                  icon={Heart}
                  onClick={() => onThank(guest)}
                  className="shrink-0"
                  title={thanked ? 'Send the thank-you again' : 'Write and send the thank-you'}
                >
                  {thanked ? 'Again' : 'Thank'}
                </Button>
              </li>
            );
          })}
        </ul>
      </div>
    </Overlay>
  );
}
