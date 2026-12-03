<?php

use App\Http\Controllers\Api\AnalyticsController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BackupController;
use App\Http\Controllers\Api\CalendarController;
use App\Http\Controllers\Api\CheckInController;
use App\Http\Controllers\Api\CollaborationController;
use App\Http\Controllers\Api\EmergencyNumberController;
use App\Http\Controllers\Api\EnquiryController;
use App\Http\Controllers\Api\ExportController;
use App\Http\Controllers\Api\FaqController;
use App\Http\Controllers\Api\FlightController;
use App\Http\Controllers\Api\GalleryController;
use App\Http\Controllers\Api\GiftController;
use App\Http\Controllers\Api\GuestbookController;
use App\Http\Controllers\Api\GuestController;
use App\Http\Controllers\Api\GuestTravelController;
use App\Http\Controllers\Api\InvitationController;
use App\Http\Controllers\Api\MediaController;
use App\Http\Controllers\Api\MpesaController;
use App\Http\Controllers\Api\MpesaSettingsController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PageContentController;
use App\Http\Controllers\Api\PolaroidImageController;
use App\Http\Controllers\Api\PushController;
use App\Http\Controllers\Api\RevisionController;
use App\Http\Controllers\Api\ScheduleController;
use App\Http\Controllers\Api\SettingController;
use App\Http\Controllers\Api\SongRequestController;
use App\Http\Controllers\Api\SpotifyController;
use App\Http\Controllers\Api\TableController;
use App\Http\Controllers\Api\TestController;
use App\Http\Controllers\Api\TranslateController;
use App\Http\Controllers\Api\TwoFactorController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\WeatherController;
use App\Http\Middleware\EnforceRole;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
*/

// Public Authentication Routes (Throttled)
Route::middleware('throttle:15,1')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/verify-2fa', [AuthController::class, 'verify2fa']);
    Route::post('/collaborators/accept', [CollaborationController::class, 'accept']);
});

// Public Guest Routes (for RSVP - Throttled)
Route::middleware('throttle:30,1')->group(function () {
    Route::group(['prefix' => 'guests'], function () {
        Route::get('/code/{code}', [GuestController::class, 'getByCode']);
        Route::post('/code/{code}/rsvp', [GuestController::class, 'submitRsvp']);
        Route::post('/code/{code}/location', [GuestController::class, 'updateLocation']);

        // Travel details
        Route::get('/code/{code}/travel', [GuestTravelController::class, 'show']);
        Route::post('/code/{code}/travel', [GuestTravelController::class, 'store']);
        Route::post('/code/{code}/travel/ticket', [GuestTravelController::class, 'uploadTicket']);
        Route::delete('/code/{code}/travel/ticket', [GuestTravelController::class, 'deleteTicket']);
    });
});

// Public Informational Routes (Throttled)
// Guest web push notifications (subscribe from the digital invitation)
Route::middleware('throttle:30,1')->prefix('push')->group(function () {
    Route::get('/public-key', [PushController::class, 'publicKey']);
    Route::post('/subscribe', [PushController::class, 'subscribe']);
    Route::post('/unsubscribe', [PushController::class, 'unsubscribe']);
});

Route::middleware('throttle:60,1')->group(function () {
    // Public Schedule Routes
    Route::group(['prefix' => 'schedule'], function () {
        Route::get('/', [ScheduleController::class, 'getSchedule']);
        Route::get('/updates', [ScheduleController::class, 'getLiveUpdates']);
    });

    // Public Content Routes
    Route::group(['prefix' => 'content'], function () {
        Route::get('/', [PageContentController::class, 'index']);
        Route::get('/{key}', [PageContentController::class, 'show']);
    });

    // Public Settings (whitelisted subset for guest-facing pages)
    Route::get('/public/settings', [SettingController::class, 'publicIndex']);

    // Public FAQ Routes
    Route::get('/faqs', [FaqController::class, 'index']);

    // Public Guest Locations (for live map)
    Route::get('/guests/locations', [GuestController::class, 'getLocations']);

    // Public Emergency Numbers
    Route::get('/emergency-numbers', [EmergencyNumberController::class, 'index']);

    // Flight Lookup (throttled to protect API quota)
    Route::middleware('throttle:10,1')->group(function () {
        Route::post('/flights/lookup', [FlightController::class, 'lookup']);
        Route::post('/flights/status', [FlightController::class, 'status']);
    });
});

// Test endpoints
Route::prefix('test')->group(function () {
    Route::post('/flight-notification', [TestController::class, 'sendTestFlightNotification']);
});

// Guests sharing photos: several at a time, so a limiter of its own.
Route::post('/gallery/guest-upload', [GalleryController::class, 'guestUpload'])->middleware('throttle:guest-photos');

// Public Transactional Routes (Throttled)
Route::middleware('throttle:30,1')->group(function () {
    // Public Gallery Routes
    Route::group(['prefix' => 'gallery'], function () {
        Route::get('/', [GalleryController::class, 'index']);
        Route::get('/albums', [GalleryController::class, 'albums']);
    });

    // Public Gift Routes
    Route::group(['prefix' => 'gifts'], function () {
        Route::get('/', [GiftController::class, 'index']);
        Route::post('/{gift}/claim', [GiftController::class, 'claim']);
    });

    // Public Spotify Search (for RSVP song requests)
    Route::group(['prefix' => 'spotify'], function () {
        Route::get('/search', [SpotifyController::class, 'search']);
        Route::get('/track/{trackId}', [SpotifyController::class, 'getTrack']);
    });

    // Public Song Requests
    Route::group(['prefix' => 'song-requests'], function () {
        Route::get('/', [SongRequestController::class, 'index']);
        Route::post('/', [SongRequestController::class, 'store']);
    });

    // Public Guestbook / Well Wishes
    Route::group(['prefix' => 'guestbook'], function () {
        Route::get('/', [GuestbookController::class, 'index']);
        Route::post('/', [GuestbookController::class, 'store']);
    });

    // Public Enquiries
    Route::post('/enquiries', [EnquiryController::class, 'store']);
});

// Cash gifts by M-Pesa STK Push (see MpesaController). Limits are per phone
// and per payment rather than per IP, because guests at the venue share one
// WiFi address (limiters are defined in AppServiceProvider).
Route::prefix('gifts/mpesa')->group(function () {
    Route::post('/', [MpesaController::class, 'initiate'])->middleware('throttle:mpesa-initiate');
    // Pay Bill gifts the guest sent themselves, and their own gifts (before /{publicId}).
    Route::post('/report', [MpesaController::class, 'report'])->middleware('throttle:mpesa-report');
    Route::get('/mine', [MpesaController::class, 'mine'])->middleware('throttle:mpesa-report');
    Route::get('/{publicId}', [MpesaController::class, 'status'])->middleware('throttle:mpesa-status');
});
// Safaricom's payment confirmation (secret token in the URL; no auth or throttle).
Route::post('/mpesa/callback/{token}', [MpesaController::class, 'callback']);

// Full Schedule for Public Programme (Events + Items)
Route::get('/schedule/full', [ScheduleController::class, 'publicIndex']);

// Public Polaroid Images
Route::get('/polaroid-images', [PolaroidImageController::class, 'index']);

// Polaroid stories (throttled: batch snaps and reaction taps)
Route::middleware('throttle:30,1')->group(function () {
    Route::get('/polaroid-images/stories', [PolaroidImageController::class, 'stories']);
    Route::post('/polaroid-images/batch', [PolaroidImageController::class, 'storeBatch']);
    Route::post('/polaroid-images/{polaroid}/reactions', [PolaroidImageController::class, 'react']);
    Route::delete('/polaroid-images/{polaroid}/reactions', [PolaroidImageController::class, 'unreact']);
    Route::post('/polaroid-images/{polaroid}/viewed', [PolaroidImageController::class, 'viewed']);
    Route::get('/polaroid-images/mine', [PolaroidImageController::class, 'mine']);
    Route::delete('/polaroid-images/{polaroid}/mine', [PolaroidImageController::class, 'destroyMine']);
});

// Public Tables (for seating chart visualization)
Route::get('/tables/public', [TableController::class, 'publicIndex']);

// Public Weather
Route::get('/weather', [WeatherController::class, 'forecast']);

// Public Calendar Routes
Route::get('/calendar/ics', [CalendarController::class, 'downloadIcs'])->name('calendar.ics');

// Protected Routes (require authentication). Viewers are read-only;
// people and backups are for owners (see EnforceRole).
Route::middleware(['auth:sanctum', EnforceRole::class])->group(function () {
    // Auth
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/user', [AuthController::class, 'user']);

    // Guest Management (admin)
    Route::group(['prefix' => 'guests'], function () {
        Route::get('/', [GuestController::class, 'index']);
        Route::get('/statistics', [GuestController::class, 'statistics']);
        Route::get('/locations', [GuestController::class, 'getLocations']);
        Route::post('/import', [GuestController::class, 'import']);
        Route::post('/validate-import', [GuestController::class, 'validateImport']);
        Route::post('/import-confirm', [GuestController::class, 'importConfirm']);
        Route::post('/bulk-update', [GuestController::class, 'bulkUpdate']);
        Route::get('/duplicates', [GuestController::class, 'duplicates']);
        Route::post('/bulk-delete', [GuestController::class, 'bulkDestroy']);
        Route::post('/restore', [GuestController::class, 'restore']);
        Route::post('/merge', [GuestController::class, 'merge']);
        Route::post('/', [GuestController::class, 'store']);
        Route::put('/{guest}', [GuestController::class, 'update']);
        Route::delete('/{guest}', [GuestController::class, 'destroy']);
        Route::post('/{guest}/whatsapp-invite', [GuestController::class, 'markWhatsappSent']);
        Route::delete('/{guest}/whatsapp-invite', [GuestController::class, 'unmarkWhatsappSent']);
        Route::post('/thank-you/email', [GuestController::class, 'emailThankYous']);
        Route::post('/{guest}/thank-you', [GuestController::class, 'markThankYouSent']);
        Route::delete('/{guest}/thank-you', [GuestController::class, 'unmarkThankYouSent']);
        Route::post('/{guest}/reset-rsvp', [GuestController::class, 'resetRsvp']);
        Route::post('/bulk-resend-confirmation', [GuestController::class, 'resendConfirmationBulk']);
    });

    // Backups (admin)
    Route::group(['prefix' => 'backups', 'middleware' => EnforceRole::class.':owner'], function () {
        Route::get('/', [BackupController::class, 'index']);
        Route::post('/', [BackupController::class, 'store']);
        Route::get('/{name}/download', [BackupController::class, 'download']);
        Route::post('/{name}/restore', [BackupController::class, 'restore']);
        Route::post('/{name}/verify', [BackupController::class, 'verify']);
        Route::delete('/{name}', [BackupController::class, 'destroy']);
    });

    // Invitation Management (admin)
    Route::group(['prefix' => 'invitations'], function () {
        Route::post('/{guest}/send', [InvitationController::class, 'send']);
        Route::post('/send-bulk', [InvitationController::class, 'sendBulk']);
        Route::post('/{guest}/resend', [InvitationController::class, 'resend']);
    });

    // Schedule Management (admin)
    Route::group(['prefix' => 'schedule'], function () {
        Route::get('/events', [ScheduleController::class, 'index']);
        Route::post('/events', [ScheduleController::class, 'storeEvent']);
        Route::put('/events/{event}', [ScheduleController::class, 'updateEvent']);
        Route::delete('/events/{event}', [ScheduleController::class, 'destroyEvent']);
        Route::post('/events/{event}/items', [ScheduleController::class, 'storeScheduleItem']);
        Route::put('/items/{scheduleItem}', [ScheduleController::class, 'updateItem']);
        Route::delete('/items/{scheduleItem}', [ScheduleController::class, 'destroyItem']);
        Route::post('/updates', [ScheduleController::class, 'postUpdate']);
    });

    // Gift Management (admin)
    Route::group(['prefix' => 'gifts'], function () {
        Route::get('/statistics', [GiftController::class, 'statistics']);
        Route::get('/all', [GiftController::class, 'adminIndex']);
        Route::get('/mpesa-payments', [MpesaController::class, 'adminIndex']);
        // Connecting M-Pesa (Daraja keys): owners only; keys never leave the server.
        Route::middleware(EnforceRole::class.':owner')->prefix('mpesa-settings')->group(function () {
            Route::get('/', [MpesaSettingsController::class, 'show']);
            Route::put('/', [MpesaSettingsController::class, 'update']);
            Route::post('/test', [MpesaSettingsController::class, 'test']);
            Route::delete('/', [MpesaSettingsController::class, 'destroy']);
        });
        Route::post('/', [GiftController::class, 'store']);
        Route::put('/{gift}', [GiftController::class, 'update']);
        Route::delete('/{gift}', [GiftController::class, 'destroy']);
        Route::delete('/claims/{claim}', [GiftController::class, 'removeClaim']);
    });

    // Table Management (admin)
    Route::group(['prefix' => 'tables'], function () {
        Route::get('/', [TableController::class, 'index']);
        Route::post('/', [TableController::class, 'store']);
        Route::put('/{table}', [TableController::class, 'update']);
        Route::delete('/{table}', [TableController::class, 'destroy']);
        Route::post('/{table}/assign', [TableController::class, 'assignGuest']);
        Route::post('/guests/{guest}/unassign', [TableController::class, 'unassignGuest']);
    });

    // Gallery Management (admin)
    Route::group(['prefix' => 'gallery'], function () {
        Route::post('/', [GalleryController::class, 'store']);
        Route::post('/reorder', [GalleryController::class, 'reorder']);
        Route::post('/import', [GalleryController::class, 'import']);
        Route::post('/albums', [GalleryController::class, 'storeAlbum']);
        Route::put('/albums/{album}', [GalleryController::class, 'updateAlbum']);
        Route::delete('/albums/{album}', [GalleryController::class, 'destroyAlbum']);
        Route::put('/{galleryItem}', [GalleryController::class, 'update']);
        Route::delete('/{galleryItem}', [GalleryController::class, 'destroy']);
    });

    // CMS / Page Content (admin)
    Route::group(['prefix' => 'content'], function () {
        Route::post('/{key}', [PageContentController::class, 'update']);
    });

    // FAQ Management (admin)
    // Admin users management
    Route::get('/users', [UserController::class, 'index']);
    Route::apiResource('users', UserController::class)->except(['index', 'show'])
        ->middleware(EnforceRole::class.':owner');

    Route::group(['prefix' => 'faqs'], function () {
        Route::post('/', [FaqController::class, 'store']);
        Route::post('/reorder', [FaqController::class, 'reorder']);
        Route::put('/{faq}', [FaqController::class, 'update']);
        Route::delete('/{faq}', [FaqController::class, 'destroy']);
    });

    // Emergency Numbers Management (admin)
    Route::group(['prefix' => 'emergency-numbers'], function () {
        Route::post('/', [EmergencyNumberController::class, 'store']);
        Route::put('/{id}', [EmergencyNumberController::class, 'update']);
        Route::delete('/{id}', [EmergencyNumberController::class, 'destroy']);
    });

    // Media Upload
    Route::post('/upload', [MediaController::class, 'upload']);

    // Settings Management (admin)
    Route::get('/settings', [SettingController::class, 'index']);
    Route::post('/settings', [SettingController::class, 'update']);

    // Polaroid Images (Admin)
    Route::post('/polaroid-images', [PolaroidImageController::class, 'store']);
    Route::post('/polaroid-images/live', [PolaroidImageController::class, 'storeLive']);
    Route::match(['put', 'patch'], '/polaroid-images/{polaroid}', [PolaroidImageController::class, 'update']);
    Route::delete('/polaroid-images/{polaroid}', [PolaroidImageController::class, 'destroy']);

    // Auto-Translation Support
    Route::post('/translate', [TranslateController::class, 'translate']);

    // Analytics
    Route::get('/analytics', [AnalyticsController::class, 'getStats']);

    // Exports
    Route::get('/export/guests', [ExportController::class, 'exportGuestsExcel']);
    Route::get('/export/guest-tracker', [ExportController::class, 'exportGuestTracker']);
    Route::get('/export/vendor-pdf', [ExportController::class, 'exportVendorPdf']);

    // QR Check-in
    Route::group(['prefix' => 'checkin'], function () {
        Route::post('/guests/{guest}/generate-qr', [CheckInController::class, 'generateQR']);
        Route::post('/scan', [CheckInController::class, 'checkIn']);
        Route::get('/lookup', [CheckInController::class, 'lookup']);
        Route::delete('/reset', [CheckInController::class, 'resetAll']);
        Route::post('/guests/{guest}', [CheckInController::class, 'checkInGuest']);
        Route::delete('/guests/{guest}', [CheckInController::class, 'undoCheckIn']);
        Route::get('/stats', [CheckInController::class, 'getStats']);
        Route::get('/guests', [CheckInController::class, 'getCheckedInGuests']);
    });

    // Song Requests (Admin Management)
    Route::group(['prefix' => 'song-requests-admin'], function () {
        Route::patch('/{songRequest}/played', [SongRequestController::class, 'markPlayed']);
        Route::delete('/{songRequest}', [SongRequestController::class, 'destroy']);
    });

    // Guestbook (Admin Management)
    Route::group(['prefix' => 'guestbook-admin'], function () {
        Route::patch('/{guestbookEntry}/approve', [GuestbookController::class, 'approve']);
        Route::delete('/{guestbookEntry}', [GuestbookController::class, 'destroy']);
    });

    // Guest announcements via web push (Admin)
    Route::get('/push', [PushController::class, 'index']);
    Route::post('/push/send', [PushController::class, 'send']);

    // Enquiry Management (Admin)
    Route::group(['prefix' => 'enquiries'], function () {
        Route::get('/', [EnquiryController::class, 'index']);
        Route::get('/{enquiry}', [EnquiryController::class, 'show']);
        Route::post('/{enquiry}/reply', [EnquiryController::class, 'reply']);
        Route::delete('/{enquiry}', [EnquiryController::class, 'destroy']);
    });

    // 2FA Routes
    Route::post('/2fa/setup', [TwoFactorController::class, 'setup']);
    Route::post('/2fa/confirm', [TwoFactorController::class, 'confirm']);
    Route::post('/2fa/disable', [TwoFactorController::class, 'disable']);

    // Collaboration: presence + module badges, invitations, version history
    Route::post('/collaboration/heartbeat', [CollaborationController::class, 'heartbeat']);
    Route::get('/collaborators', [CollaborationController::class, 'collaborators']);
    Route::middleware(EnforceRole::class.':owner')->group(function () {
        Route::post('/collaborators/invite', [CollaborationController::class, 'invite']);
        Route::patch('/collaborators/{user}/role', [CollaborationController::class, 'updateRole']);
    });
    Route::get('/revisions', [RevisionController::class, 'index']);
    Route::post('/revisions/{revision}/restore', [RevisionController::class, 'restore']);

    // Notification Routes (admin)
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::post('/notifications/mark-read', [NotificationController::class, 'markAllRead']);

    // Test Routes (Admin)
    Route::post('/test/email', [TestController::class, 'sendTestEmail']);
    Route::get('/test/health', [TestController::class, 'healthCheck']);
    Route::get('/test/stats', [TestController::class, 'stats']);
    Route::post('/test/simulate/live-update', [TestController::class, 'simulateLiveUpdate']);
    Route::post('/test/simulate/polaroid', [TestController::class, 'simulatePolaroid']);
    Route::post('/test/simulate/song-request', [TestController::class, 'simulateSongRequest']);
    Route::post('/test/song-requests/checks', [TestController::class, 'songRequestChecks']);
    Route::post('/test/song-requests/limit-checks', [TestController::class, 'songRequestLimitChecks']);
});
