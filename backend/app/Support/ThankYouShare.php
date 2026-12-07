<?php

namespace App\Support;

use App\Models\GalleryItem;
use App\Models\Setting;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Intervention\Image\Drivers\Gd\Driver as GdDriver;
use Intervention\Image\Drivers\Imagick\Driver as ImagickDriver;
use Intervention\Image\Encoders\JpegEncoder;
use Intervention\Image\Encoders\PngEncoder;
use Intervention\Image\ImageManager;
use Intervention\Image\Typography\FontFactory;

/**
 * After the wedding: the pictures that go out with a thank-you.
 *
 *  - favourites(): the photos starred in Admin → Gallery (else the first
 *    visible photographer's photos), for the email's "first look"
 *  - previewImage(): a 1200×630 collage of them, the picture chats show for
 *    a guest's /t/{code} link
 *  - cardImage(): the Africa thank-you card from the invitations, drawn with
 *    its date, "Thank you" and message, for the top of the email
 *
 * Both images are drawn once and kept in public/uploads/thank-you/, named by
 * what's in them, so a new favourite or a new message makes a new file and
 * an old one is never served from a cache. Drawing never blocks a send: if
 * it fails the image is simply left out.
 */
final class ThankYouShare
{
    public const PREVIEW_WIDTH = 1200;

    public const PREVIEW_HEIGHT = 630;

    /** The card is drawn at twice the size it shows in the email. */
    public const CARD_WIDTH = 760;

    private const DEFAULT_MESSAGE = 'Your presence made this moment even more beautiful and meaningful.';

    private const CREAM = '#FBF3EA';

    public static function frontendUrl(): string
    {
        return rtrim((string) config('app.frontend_url'), '/');
    }

    /** A site path (/uploads/…) as a full URL; full URLs are left as they are. */
    public static function absoluteUrl(?string $path): ?string
    {
        if (! $path) {
            return null;
        }

        return preg_match('~^https?://~i', $path) ? $path : self::frontendUrl().'/'.ltrim($path, '/');
    }

    /** Up to $limit photos to show: the favourites first, then the earliest photographer's photos. */
    public static function favourites(int $limit = 6): Collection
    {
        return GalleryItem::query()
            ->where('is_visible', true)
            ->orderByDesc('is_featured')
            ->orderBy('is_guest_upload')
            ->orderByRaw('taken_at IS NULL')
            ->orderBy('taken_at')
            ->orderBy('id')
            ->limit($limit)
            ->get();
    }

    public static function visiblePhotoCount(): int
    {
        return GalleryItem::where('is_visible', true)->count();
    }

    /**
     * The link-preview collage: one large photo on the left, four on the right.
     *
     * @return array{url: string, width: int, height: int}|null
     */
    public static function previewImage(): ?array
    {
        $items = self::favourites(5);
        $files = $items->map(fn (GalleryItem $item) => self::localFile($item->image_url) ?? self::localFile($item->thumb_url))
            ->filter()
            ->values();

        if ($files->isEmpty()) {
            return null;
        }

        $key = md5($items->map(fn ($i) => $i->id.':'.$i->updated_at)->implode('|'));

        return self::cached("preview-{$key}.jpg", self::PREVIEW_WIDTH, self::PREVIEW_HEIGHT, function (ImageManager $manager) use ($files) {
            $w = self::PREVIEW_WIDTH;
            $h = self::PREVIEW_HEIGHT;
            $gap = 4;
            $canvas = $manager->createImage($w, $h)->fill('#FBF8F3');

            // One photo fills the frame; with more, the first takes the left
            // half and the next ones a 2×2 grid on the right.
            if ($files->count() === 1) {
                return $canvas->insert($manager->decodePath($files[0])->orient()->cover($w, $h), 0, 0)->encode(new JpegEncoder(quality: 82));
            }

            $half = intdiv($w, 2);
            $canvas->insert($manager->decodePath($files[0])->orient()->cover($half, $h), 0, 0);

            $cellW = intdiv($w - $half - $gap * 2, 2);
            $cellH = intdiv($h - $gap, 2);
            foreach ($files->slice(1, 4)->values() as $i => $file) {
                $x = $half + $gap + ($i % 2) * ($cellW + $gap);
                $y = intdiv($i, 2) * ($cellH + $gap);
                $canvas->insert($manager->decodePath($file)->orient()->cover($cellW, $cellH), $x, $y);
            }

            return $canvas->encode(new JpegEncoder(quality: 82));
        });
    }

    /**
     * The Africa thank-you card, as on the guest's page after the wedding.
     *
     * @return array{url: string, width: int, height: int}|null
     */
    public static function cardImage(): ?array
    {
        $map = resource_path('thank-you/africa-map.png');
        if (! is_file($map)) {
            return null;
        }

        $message = trim((string) Setting::getValue('thank_you_message')) ?: self::DEFAULT_MESSAGE;
        $date = self::shortDate();
        $w = self::CARD_WIDTH;
        $h = (int) round($w * 571 / 531);
        $key = md5(implode('|', [$message, $date, $w, filemtime($map)]));

        return self::cached("card-{$key}.png", $w, $h, function (ImageManager $manager) use ($map, $message, $date, $w, $h) {
            $card = $manager->decodePath($map)->resize($w, $h);
            $fonts = resource_path('thank-you');
            // The words sit where AfricaThankYou.jsx puts them: the heading
            // over the north, the message to the east, below the bulge of
            // West Africa.
            $titleX = (int) round($w * (0.19 + 0.73) / 2);

            if ($date !== '') {
                $card->text($date, $titleX, (int) round($h * 0.185), function (FontFactory $font) use ($fonts, $w) {
                    $font->filename($fonts.'/cormorant-garamond.ttf');
                    $font->size($w * 0.034);
                    $font->color(self::CREAM);
                    $font->align('center', 'top');
                });
            }

            $card->text('Thank you', $titleX, (int) round($h * 0.185 + $w * 0.075), function (FontFactory $font) use ($fonts, $w) {
                $font->filename($fonts.'/great-vibes.ttf');
                $font->size($w * 0.115);
                $font->color(self::CREAM);
                $font->align('center', 'top');
            });

            $card->text($message, (int) round($w * 0.615), (int) round($h * 0.41), function (FontFactory $font) use ($fonts, $w) {
                $font->filename($fonts.'/lato-regular.ttf');
                $font->size($w * 0.03);
                $font->color(self::CREAM);
                $font->align('center', 'top');
                $font->lineHeight(1.5);
                $font->wrap((int) round($w * 0.39));
            });

            return $card->encode(new PngEncoder);
        });
    }

    /** "14 · 11 · 2026", like the card on the guest's page. */
    private static function shortDate(): string
    {
        $parts = explode('-', substr(WeddingInfo::weddingDate(), 0, 10));

        return count($parts) === 3 ? "{$parts[2]} · {$parts[1]} · {$parts[0]}" : '';
    }

    /** The file on this server behind a gallery URL, if it is one. */
    private static function localFile(?string $url): ?string
    {
        if (! $url) {
            return null;
        }

        $path = parse_url($url, PHP_URL_PATH) ?: '';
        if ($path === '' || str_contains($path, '..')) {
            return null;
        }

        $file = public_path(ltrim(rawurldecode($path), '/'));

        return is_file($file) ? $file : null;
    }

    /**
     * Draw an image once, then serve the saved file.
     *
     * @param  callable(ImageManager): \Intervention\Image\Interfaces\EncodedImageInterface  $draw
     * @return array{url: string, width: int, height: int}|null
     */
    private static function cached(string $name, int $width, int $height, callable $draw): ?array
    {
        $dir = public_path('uploads/thank-you');
        $file = $dir.'/'.$name;
        $result = ['url' => self::absoluteUrl('/uploads/thank-you/'.$name), 'width' => $width, 'height' => $height];

        if (is_file($file)) {
            return $result;
        }

        try {
            if (! is_dir($dir)) {
                mkdir($dir, 0755, true);
            }
            $manager = ImageManager::usingDriver(class_exists(\Imagick::class) ? ImagickDriver::class : GdDriver::class);
            file_put_contents($file, (string) $draw($manager));

            return $result;
        } catch (\Throwable $e) {
            Log::warning("Thank-you image {$name} not drawn: ".$e->getMessage());

            return null;
        }
    }
}
