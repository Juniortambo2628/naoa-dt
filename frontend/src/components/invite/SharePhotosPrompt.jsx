import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Upload, X } from 'lucide-react';
import Overlay from '../Overlay';
import { buttonClass } from '../buttonStyles';

const seenKey = (code) => `share-photos-prompt:${code || 'guest'}`;

function alreadySeen(code) {
  try {
    return localStorage.getItem(seenKey(code)) === '1';
  } catch {
    return false;
  }
}

function markSeen(code) {
  try {
    localStorage.setItem(seenKey(code), '1');
  } catch {
    // Private mode: the prompt may show again next visit; that's fine.
  }
}

/**
 * After the wedding, a guest arriving from their thank-you sees this once:
 * the photographer's photos are up, and their own photos are
 * welcome in the album. "Add your photos" opens the gallery's upload.
 */
export default function SharePhotosPrompt({ guestCode, enabled, delayMs = 1500 }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!enabled || alreadySeen(guestCode)) return undefined;
    const timer = setTimeout(() => setOpen(true), delayMs);
    return () => clearTimeout(timer);
  }, [enabled, guestCode, delayMs]);

  const close = () => {
    markSeen(guestCode);
    setOpen(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <Overlay onClose={close} className="flex items-end sm:items-center justify-center sm:p-4" zIndex={120}>
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-photos-title"
            className="relative w-full sm:max-w-md bg-[#FFFDF9] rounded-t-3xl sm:rounded-3xl shadow-2xl px-6 pt-8 pb-7 flex flex-col items-center text-center gap-4"
          >
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="absolute top-3 right-3 w-11 h-11 rounded-full flex items-center justify-center text-stone-500 hover:bg-stone-100"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="w-16 h-16 rounded-full bg-[#F4EBE1] flex items-center justify-center" aria-hidden="true">
              <Camera className="w-8 h-8 text-[#A67B5B]" strokeWidth={1.6} />
            </div>
            <h2 id="share-photos-title" className="font-serif text-[28px] leading-tight text-[#3F3229]">
              Help us keep every memory
            </h2>
            <p className="text-[15px] leading-relaxed text-stone-600">
              The photographer caught a lot — but you saw the day from where you stood. Add your photos to the album, so we can all relive it together.
            </p>
            <Link
              to="/gallery?share=1"
              onClick={markSeen.bind(null, guestCode)}
              className={buttonClass({ variant: 'secondary', size: 'lg', font: 'serif', fullWidth: true, className: 'mt-1' })}
            >
              <Upload className="w-5 h-5" aria-hidden="true" /> Add your photos
            </Link>
            <Link
              to="/gallery"
              onClick={markSeen.bind(null, guestCode)}
              className="font-bold text-[#8B5E3C] hover:underline py-2"
            >
              Just look at the photos
            </Link>
          </motion.div>
        </Overlay>
      )}
    </AnimatePresence>
  );
}
