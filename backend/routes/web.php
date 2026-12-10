<?php

use Illuminate\Support\Facades\Route;

Route::get('/{any?}', function () {
    $path = public_path('index.html');
    if (file_exists($path)) {
        return file_get_contents($path);
    }

    return view('welcome');
})->where('any', '^(?!api|login|calendar|assets|uploads|t/).*$');

// Named login route for API authentication failures
Route::get('/login', function () {
    return response()->json(['message' => 'Unauthenticated.'], 401);
})->name('login');

// Public Calendar Selection Page
Route::get('/calendar', [\App\Http\Controllers\Api\CalendarController::class, 'viewCalendarOptions'])->name('calendar.options');

// After the wedding: a guest's short thank-you link. Chats preview it with
// the wedding photos; people opening it go on to the guest's page.
Route::get('/t/{code}', [\App\Http\Controllers\ThankYouShareController::class, 'show'])
    ->where('code', '[A-Za-z0-9_-]{1,64}')
    ->middleware('throttle:120,1')
    ->name('thank-you.share');
