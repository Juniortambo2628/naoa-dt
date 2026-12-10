<?php

namespace App\Mail;

use App\Models\Guest;
use App\Support\ThankYouShare;
use App\Support\WeddingInfo;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * After the wedding: the couple's thank-you to one guest. The message is
 * written in Admin (from the thank-you template, perhaps tweaked for this
 * guest) and sent as is, under the Africa thank-you card, with six favourite
 * photos, a button to the guest's own page and an invitation to add photos.
 */
class GuestThankYou extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public Guest $guest,
        public string $messageText,
        public ?string $subjectText = null,
    ) {
        // WhatsApp-style *bold* markers mean nothing in an email.
        $this->messageText = str_replace('*', '', $messageText);
        $this->subjectText = $subjectText ?: 'Thank you! — '.WeddingInfo::coupleNames();
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: $this->subjectText);
    }

    public function content(): Content
    {
        $frontend = ThankYouShare::frontendUrl();
        $photos = ThankYouShare::favourites(6);

        return new Content(
            view: 'emails.guest-thank-you',
            with: [
                'subject' => $this->subjectText,
                'messageHtml' => self::toHtml($this->messageText),
                'pageUrl' => $frontend.'/invitation/'.rawurlencode($this->guest->unique_code),
                'uploadUrl' => $frontend.'/gallery?share=1',
                'cardUrl' => ThankYouShare::cardImage()['url'] ?? null,
                'photos' => $photos->map(fn ($item) => ThankYouShare::absoluteUrl($item->thumb_url ?: $item->image_url))->values()->all(),
                'morePhotos' => max(0, ThankYouShare::visiblePhotoCount() - $photos->count()),
            ],
        );
    }

    /** Escape the text, keep its line breaks and make its links clickable. */
    public static function toHtml(string $text): string
    {
        $html = nl2br(e($text));

        return preg_replace(
            '~(https?://[^\s<]+)~',
            '<a href="$1" style="color: #A67B5B;">$1</a>',
            $html
        );
    }
}
