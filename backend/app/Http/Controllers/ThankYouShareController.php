<?php

namespace App\Http\Controllers;

use App\Models\Guest;
use App\Support\ThankYouShare;
use App\Support\WeddingInfo;
use Carbon\Carbon;

/**
 * A guest's short thank-you link, /t/{code}. Shared on WhatsApp (or pasted
 * anywhere that previews links) it shows a collage of the wedding photos and
 * a title with the guest's first name; opened, it goes straight on to the
 * guest's own page. An unknown code still previews the photos and opens the
 * gallery, and says nothing about which codes exist.
 */
class ThankYouShareController extends Controller
{
    public function show(string $code)
    {
        $guest = Guest::where('unique_code', $code)->first();
        $frontend = ThankYouShare::frontendUrl();
        $couple = WeddingInfo::coupleNames();
        $firstName = $guest ? strtok(trim($guest->name), ' ') : null;

        try {
            $date = Carbon::parse(WeddingInfo::weddingDate())->format('j F Y');
        } catch (\Throwable) {
            $date = null;
        }

        $preview = ThankYouShare::previewImage();

        return response()->view('share.thank-you', [
            'title' => $firstName ? "Thank you, {$firstName} — the photos are in" : "{$couple} — the wedding photos",
            'description' => trim($couple.($date ? " · {$date}" : '').'. See the wedding photos and add your own.'),
            'siteName' => $couple,
            'shareUrl' => $frontend.'/t/'.rawurlencode($code),
            'target' => $guest ? $frontend.'/invitation/'.rawurlencode($guest->unique_code) : $frontend.'/gallery',
            'image' => $preview['url'] ?? null,
            'imageWidth' => $preview['width'] ?? null,
            'imageHeight' => $preview['height'] ?? null,
        ]);
    }
}
