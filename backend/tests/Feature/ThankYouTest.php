<?php

namespace Tests\Feature;

use App\Exports\GuestTrackerExport;
use App\Mail\GuestThankYou;
use App\Models\GalleryItem;
use App\Models\Guest;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Mail;
use Maatwebsite\Excel\Facades\Excel;
use Tests\TestCase;

class ThankYouTest extends TestCase
{
    use RefreshDatabase;

    private const PHOTO_DIR = 'uploads/thank-you-test';

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.frontend_url' => 'https://wedding.test']);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory(public_path(self::PHOTO_DIR));
        File::deleteDirectory(public_path('uploads/thank-you'));
        parent::tearDown();
    }

    private function photo(array $attributes = []): GalleryItem
    {
        File::ensureDirectoryExists(public_path(self::PHOTO_DIR));
        $name = uniqid('p').'.jpg';
        $img = imagecreatetruecolor(400, 300);
        imagefill($img, 0, 0, imagecolorallocate($img, 200, 120, 60));
        imagejpeg($img, public_path(self::PHOTO_DIR.'/'.$name));

        return GalleryItem::factory()->create([
            'image_url' => '/'.self::PHOTO_DIR.'/'.$name,
            'thumb_url' => null,
            'is_visible' => true,
            'is_guest_upload' => false,
        ] + $attributes);
    }

    public function test_thank_you_link_shows_a_photo_preview_and_sends_the_guest_to_their_page(): void
    {
        $guest = Guest::factory()->create(['name' => 'Amina Otieno']);
        $this->photo(['is_featured' => true]);
        $this->photo();

        $response = $this->get('/t/'.$guest->unique_code)->assertOk();

        $html = $response->getContent();
        $this->assertStringContainsString('Thank you, Amina', $html);
        $this->assertStringContainsString('https://wedding.test/invitation/'.$guest->unique_code, $html);
        $this->assertMatchesRegularExpression('~<meta property="og:image" content="https://wedding\.test/uploads/thank-you/preview-[0-9a-f]+\.jpg"~', $html);
        $this->assertCount(1, glob(public_path('uploads/thank-you/preview-*.jpg')));
    }

    public function test_unknown_thank_you_code_goes_to_the_gallery(): void
    {
        $html = $this->get('/t/NOPE123')->assertOk()->getContent();

        $this->assertStringContainsString('the wedding photos', $html);
        $this->assertStringContainsString('https://wedding.test/gallery', $html);
        $this->assertStringNotContainsString('og:image', $html);
    }

    public function test_marking_a_thank_you_records_how_it_was_sent(): void
    {
        $admin = User::factory()->create();
        $guest = Guest::factory()->create();

        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/guests/{$guest->id}/thank-you", ['via' => 'whatsapp'])
            ->assertOk();
        $this->assertSame('whatsapp', $guest->fresh()->thank_you_via);

        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/guests/{$guest->id}/thank-you", ['via' => 'pigeon'])
            ->assertUnprocessable();

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/guests/{$guest->id}/thank-you")
            ->assertOk();
        $this->assertNull($guest->fresh()->thank_you_sent_at);
        $this->assertNull($guest->fresh()->thank_you_via);
    }

    public function test_guest_list_shows_who_was_thanked_and_their_note(): void
    {
        $admin = User::factory()->create();
        $guest = Guest::factory()->create(['personal_message' => 'So glad you came!']);

        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/guests/{$guest->id}/thank-you", ['via' => 'in_person'])
            ->assertOk();

        $row = collect($this->actingAs($admin, 'sanctum')->getJson('/api/guests')->assertOk()->json('data'))
            ->firstWhere('id', $guest->id);
        $this->assertNotNull($row['thank_you_sent_at']);
        $this->assertSame('in_person', $row['thank_you_via']);
        $this->assertSame('So glad you came!', $row['personal_message']);
    }

    public function test_thank_you_email_shows_photos_and_asks_for_guests_photos(): void
    {
        Mail::fake();
        $guest = Guest::factory()->create(['email' => 'amina@example.com', 'name' => 'Amina']);
        $featured = $this->photo(['is_featured' => true]);

        $this->actingAs(User::factory()->create(), 'sanctum')
            ->postJson('/api/guests/thank-you/email', [
                'subject' => 'Thank you!',
                'messages' => [['guest_id' => $guest->id, 'message' => 'Dear Amina']],
            ])
            ->assertOk();

        Mail::assertSent(GuestThankYou::class, function (GuestThankYou $mail) use ($featured) {
            $html = $mail->render();

            return str_contains($html, 'https://wedding.test'.$featured->image_url)
                && str_contains($html, 'https://wedding.test/gallery?share=1')
                && preg_match('~uploads/thank-you/card-[0-9a-f]+\.png~', $html);
        });
        $this->assertSame('email', $guest->fresh()->thank_you_via);
    }

    public function test_tracker_shows_who_was_thanked_and_how(): void
    {
        Excel::fake();
        $guest = Guest::factory()->create(['name' => 'Caren Ouma', 'thank_you_sent_at' => '2026-12-07 10:30:00', 'thank_you_via' => 'in_person']);

        $this->actingAs(User::factory()->create(), 'sanctum')
            ->get('/api/export/guest-tracker')
            ->assertOk();

        Excel::assertDownloaded('guest-invite-tracker.xlsx', function (GuestTrackerExport $export) use ($guest) {
            $row = $export->sheets()[0]->map($guest->fresh('invitation'));
            $this->assertSame(['Thanked', '2026-12-07 10:30', 'In person'], array_slice($row, 12, 3));

            return true;
        });
    }
}
