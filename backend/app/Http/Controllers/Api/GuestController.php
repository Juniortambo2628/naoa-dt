<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\GuestLimitExceededException;
use App\Http\Controllers\Controller;
use App\Http\Resources\GuestResource;
use App\Mail\GuestThankYou;
use App\Models\Guest;
use App\Models\Invitation;
use App\Services\BackupService;
use App\Services\GuestImportService;
use App\Services\GuestMergeService;
use App\Services\GuestService;
use App\Services\InvitationService;
use App\Support\GuestLimit;
use App\Traits\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;

class GuestController extends Controller
{
    use ApiResponse;

    public function __construct(
        private readonly GuestImportService $importService
    ) {}

    /**
     * Get shared validation rules for guest create/update.
     */
    private function guestValidationRules(?Guest $guest = null): array
    {
        $uniqueEmail = $guest
            ? 'nullable|email|unique:guests,email,'.$guest->id
            : 'nullable|email|unique:guests,email';

        return [
            'name' => 'required|string|max:255',
            'email' => $uniqueEmail,
            'phone' => 'nullable|string|max:20',
            'group' => 'nullable|string|max:50',
            'plus_ones_allowed' => 'integer|min:0|max:10',
            'invitation_via' => 'nullable|string|in:whatsapp,email',
            'rsvp_status' => 'sometimes|string|in:pending,confirmed,declined',
            'rsvp_message' => 'nullable|string|max:1000',
            'dietary_notes' => 'nullable|string|max:1000',
            'personal_message' => 'nullable|string|max:2000',
            'plus_ones_data' => 'nullable|array',
            'plus_ones_data.*.id' => 'nullable|integer',
            'plus_ones_data.*.name' => 'required_with:plus_ones_data|string|max:255',
            'plus_ones_data.*.email' => 'nullable|email',
        ];
    }

    /**
     * Get all guests (admin only)
     */
    public function index(Request $request)
    {
        // Only show primary guests (not plus-ones) with their plus ones included
        /** @var \Illuminate\Database\Eloquent\Builder $query */
        $query = Guest::with(['invitation', 'parentGuest', 'plusOnes.invitation']);

        // Filter by group
        if ($request->has('group')) {
            $query->where('group', Guest::normalizeGroup($request->group));
        }

        // Filter by RSVP status
        if ($request->has('status')) {
            if ($request->status === 'attending' || $request->status === 'confirmed') {
                $query->where('rsvp_status', 'confirmed');
            } elseif ($request->status === 'declined') {
                $query->where('rsvp_status', 'declined');
            } elseif ($request->status === 'pending') {
                $query->where('rsvp_status', 'pending');
            }
        }

        // Search
        if ($request->has('search')) {
            $search = $request->search;
            $query->where(function (\Illuminate\Database\Eloquent\Builder $q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        return GuestResource::collection($query->latest()->get());
    }

    /**
     * Get guest by unique code (public)
     */
    public function getByCode(string $code)
    {
        $guest = Guest::with(['invitation', 'plusOnes', 'table.guests'])
            ->where('unique_code', strtoupper($code))
            ->first();

        if (! $guest) {
            return $this->notFoundResponse('Guest not found');
        }

        // Update invitation opened status
        /** @var \App\Models\Invitation|null $invitation */
        $invitation = $guest->invitation;
        if ($invitation) {
            $invitation->update([
                'status' => 'opened',
                'opened_at' => now(),
            ]);
        }

        return $this->successResponse($guest);
    }

    /**
     * Update guest location (public - guest self-reporting)
     */
    public function updateLocation(Request $request, string $code)
    {
        $guest = Guest::where('unique_code', strtoupper($code))->first();

        if (! $guest) {
            return $this->notFoundResponse('Guest not found');
        }

        $request->validate([
            'location_zone' => 'nullable|string|max:100',
            'location_lat' => 'nullable|numeric|between:-90,90',
            'location_lng' => 'nullable|numeric|between:-180,180',
        ]);

        $guest->update([
            'location_zone' => $request->location_zone,
            'location_lat' => $request->location_lat,
            'location_lng' => $request->location_lng,
            'location_updated_at' => now(),
        ]);

        return $this->successResponse([
            'location_zone' => $guest->location_zone,
            'location_lat' => $guest->location_lat,
            'location_lng' => $guest->location_lng,
            'location_updated_at' => $guest->location_updated_at,
        ], 'Location updated');
    }

    /**
     * Get all guests with locations (for live map - admin)
     */
    public function getLocations()
    {
        $guests = Guest::whereNotNull('location_updated_at')
            ->where('location_updated_at', '>=', now()->subHours(24))
            ->get()
            ->map(function ($guest) {
                return [
                    'id' => $guest->id,
                    'name' => $guest->name,
                    'group' => $guest->group,
                    'location_zone' => $guest->location_zone,
                    'location_lat' => $guest->location_lat,
                    'location_lng' => $guest->location_lng,
                    'location_updated_at' => $guest->location_updated_at?->toISOString(),
                    'table_name' => $guest->table?->name,
                ];
            });

        return $this->successResponse($guests);
    }

    /**
     * Submit RSVP response (public)
     */
    public function submitRsvp(Request $request, string $code, GuestService $guestService)
    {
        $request->validate([
            'plus_ones_count' => 'integer|min:0',
            'message' => 'nullable|string|max:1000',
        ]);

        $guest = Guest::where('unique_code', strtoupper($code))->first();

        if (! $guest) {
            return $this->notFoundResponse('Guest not found');
        }

        $result = $guestService->submitRsvp($guest, $request->all());

        if (! $result['success']) {
            return $this->errorResponse($result['message'], 500, ['error' => $result['error']]);
        }

        return $this->successResponse([
            'guest' => new GuestResource($guest->fresh()),
        ], $result['message']);
    }

    /**
     * Mark an invitation as sent via WhatsApp
     */
    public function markWhatsappSent(Request $request, Guest $guest, InvitationService $invitationService)
    {
        // Optionally store the generated invitation PDF so the WhatsApp message
        // can link to the actual card, not just the invitation page.
        $pdfUrl = null;
        $pdfData = $request->input('pdf_data');
        if ($pdfData && str_contains($pdfData, 'base64')) {
            try {
                $pdfUrl = $invitationService->savePublicPdf($pdfData, $guest);
            } catch (\Exception $e) {
                Log::error('Failed to save WhatsApp invitation PDF: '.$e->getMessage());
            }
        }

        $invitation = $guest->invitation()->updateOrCreate(
            ['guest_id' => $guest->id],
            [
                'status' => 'sent',
                'sent_at' => now(),
            ]
        );

        return $this->successResponse([
            'invitation' => $invitation,
            'pdf_url' => $pdfUrl,
        ], 'Invitation marked as sent via WhatsApp');
    }

    /** How a thank-you can go out (guests.thank_you_via). */
    public const THANK_YOU_CHANNELS = ['whatsapp', 'email', 'copy', 'in_person'];

    /**
     * Record that the couple thanked this guest (after the wedding), and how,
     * so the guest list and the thank-you checklist show who still needs one.
     */
    public function markThankYouSent(Request $request, Guest $guest)
    {
        $data = $request->validate([
            'via' => ['nullable', 'string', Rule::in(self::THANK_YOU_CHANNELS)],
        ]);

        $guest->update(['thank_you_sent_at' => now(), 'thank_you_via' => $data['via'] ?? null]);

        return $this->successResponse($guest->fresh(), 'Thank-you marked as sent');
    }

    /**
     * After the wedding: email thank-yous to several guests in one go. Admin
     * sends each guest's message (written from the thank-you template), in
     * batches small enough to finish well inside a request. Guests without an
     * email are skipped; each one sent is marked as thanked.
     */
    public function emailThankYous(Request $request)
    {
        $data = $request->validate([
            'subject' => 'nullable|string|max:200',
            'messages' => 'required|array|min:1|max:25',
            'messages.*.guest_id' => 'required|integer|exists:guests,id',
            'messages.*.message' => 'required|string|max:5000',
        ]);

        $guests = Guest::whereIn('id', collect($data['messages'])->pluck('guest_id'))->get()->keyBy('id');
        $sent = [];
        $skipped = [];
        $failed = [];

        foreach ($data['messages'] as $item) {
            $guest = $guests[$item['guest_id']];
            if (! $guest->email) {
                $skipped[] = $guest->id;

                continue;
            }

            try {
                Mail::to($guest->email)->send(new GuestThankYou($guest, $item['message'], $data['subject'] ?? null));
                $guest->update(['thank_you_sent_at' => now(), 'thank_you_via' => 'email']);
                $sent[] = $guest->id;
            } catch (\Exception $e) {
                Log::error("Thank-you email failed for guest {$guest->id}: ".$e->getMessage());
                $failed[] = $guest->id;
            }
        }

        return $this->successResponse(
            ['sent' => $sent, 'skipped' => $skipped, 'failed' => $failed],
            count($sent).' thank-you email(s) sent'
        );
    }

    /** Undo "thanked" (e.g. ticked by mistake). */
    public function unmarkThankYouSent(Guest $guest)
    {
        $guest->update(['thank_you_sent_at' => null, 'thank_you_via' => null]);

        return $this->successResponse($guest->fresh(), 'Thank-you unmarked');
    }

    /**
     * Undo "sent via WhatsApp" (e.g. ticked by mistake on the WhatsApp checklist).
     * Invitations already opened or responded to are left untouched.
     */
    public function unmarkWhatsappSent(Guest $guest)
    {
        $invitation = $guest->invitation;

        if ($invitation && $invitation->status === 'sent') {
            $invitation->update(['status' => 'pending', 'sent_at' => null]);
        }

        return $this->successResponse([
            'invitation' => $invitation?->fresh(),
        ], 'WhatsApp invitation unmarked');
    }

    /**
     * Create a new guest (admin only)
     */
    public function store(Request $request)
    {
        $request->validate($this->guestValidationRules());

        // The guest and each named plus-one is a record that counts towards the limit.
        GuestLimit::ensureCanAdd(1 + collect($request->input('plus_ones_data', []))
            ->filter(fn ($po) => ! empty($po['name']))
            ->count());

        $guest = Guest::create($request->only([
            'name', 'email', 'phone', 'group', 'plus_ones_allowed', 'invitation_via', 'personal_message',
        ]));

        // Create pending invitation for primary guest
        Invitation::create([
            'guest_id' => $guest->id,
            'status' => 'pending',
        ]);

        // Create plus one guest records if provided
        if ($request->has('plus_ones_data') && is_array($request->plus_ones_data)) {
            foreach ($request->plus_ones_data as $plusOneData) {
                if (! empty($plusOneData['name'])) {
                    $plusOne = Guest::create([
                        'name' => $plusOneData['name'],
                        'email' => $plusOneData['email'] ?? null,
                        'group' => $guest->group,
                        'parent_guest_id' => $guest->id,
                        'plus_ones_allowed' => 0,
                    ]);

                    // Create invitation for plus one
                    Invitation::create([
                        'guest_id' => $plusOne->id,
                        'status' => 'pending',
                    ]);
                }
            }
        }

        return $this->createdResponse($guest->load(['invitation', 'plusOnes.invitation']));
    }

    /**
     * Update a guest (admin only)
     */
    public function update(Request $request, Guest $guest)
    {
        $request->validate($this->guestValidationRules($guest));

        // New plus-ones (named, no id yet) count towards the limit.
        GuestLimit::ensureCanAdd(collect($request->input('plus_ones_data', []))
            ->filter(fn ($po) => ! empty($po['name']) && empty($po['id']))
            ->count());

        $guest->update($request->only([
            'name', 'email', 'phone', 'group', 'plus_ones_allowed', 'invitation_via',
            'rsvp_status', 'rsvp_message', 'dietary_notes', 'personal_message',
        ]));

        // Sync plus ones if provided
        if ($request->has('plus_ones_data')) {
            $existingIds = [];

            foreach ($request->plus_ones_data as $plusOneData) {
                if (! empty($plusOneData['name'])) {
                    if (! empty($plusOneData['id'])) {
                        // Update existing plus one
                        $plusOne = Guest::find($plusOneData['id']);
                        if ($plusOne && $plusOne->parent_guest_id === $guest->id) {
                            $plusOne->update([
                                'name' => $plusOneData['name'],
                                'email' => $plusOneData['email'] ?? null,
                            ]);
                            $existingIds[] = $plusOne->id;
                        }
                    } else {
                        // Create new plus one
                        $plusOne = Guest::create([
                            'name' => $plusOneData['name'],
                            'email' => $plusOneData['email'] ?? null,
                            'group' => $guest->group,
                            'parent_guest_id' => $guest->id,
                            'plus_ones_allowed' => 0,
                        ]);

                        Invitation::create([
                            'guest_id' => $plusOne->id,
                            'status' => 'pending',
                        ]);

                        $existingIds[] = $plusOne->id;
                    }
                }
            }

            // Remove plus ones that are no longer in the list
            $guest->plusOnes()->whereNotIn('id', $existingIds)->delete();
        }

        return $this->successResponse($guest->load(['invitation', 'plusOnes.invitation']));
    }

    /**
     * Delete a guest (admin only)
     */
    public function destroy(Guest $guest)
    {
        $guest->delete();

        return $this->deletedResponse('Guest deleted successfully');
    }

    /**
     * Delete several guests at once (admin only). Soft deletes, so they can be restored.
     */
    public function bulkDestroy(Request $request)
    {
        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer|exists:guests,id',
        ]);

        $count = Guest::whereIn('id', $validated['ids'])->get()->each->delete()->count();

        return $this->successResponse(['deleted' => $count], "{$count} guests deleted");
    }

    /**
     * Undo deletes: restore soft-deleted guests (admin only).
     */
    public function restore(Request $request)
    {
        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer',
        ]);

        $trashed = Guest::onlyTrashed()->whereIn('id', $validated['ids'])->get();
        GuestLimit::ensureCanAdd($trashed->count());

        $count = $trashed->each->restore()->count();

        return $this->successResponse(['restored' => $count], "{$count} guests restored");
    }

    /**
     * Get statistics (admin only)
     */
    public function statistics()
    {
        $total = Guest::count();
        $attending = Guest::where('rsvp_status', 'confirmed')->count();
        $declined = Guest::where('rsvp_status', 'declined')->count();
        $pending = Guest::where('rsvp_status', 'pending')->count();

        // Accurate headcount: Every record in Guest table that is 'confirmed'
        // This includes primary guests and their plus-ones if they have separate records
        $totalGuests = $attending;

        $recent = Guest::where('rsvp_status', '!=', 'pending')
            ->latest('updated_at')
            ->limit(5)
            ->get()
            ->map(function ($g) {
                return [
                    'name' => $g->name,
                    'attending' => $g->rsvp_status === 'confirmed',
                    'updated_at' => $g->updated_at,
                ];
            });

        return $this->successResponse([
            'total' => $total,
            'guest_limit' => GuestLimit::limit(),
            'attending' => $attending,
            'declined' => $declined,
            'pending' => $pending,
            'total_guests' => $totalGuests,
            'recent' => $recent,
        ]);
    }

    /**
     * Import guests from Excel (admin only)
     */
    public function import(Request $request)
    {
        $request->validate([
            'file' => 'required|mimes:xlsx,xls,csv|max:10240', // Max 10MB
        ]);

        try {
            $this->importService->import($request->file('file'));

            return $this->successResponse(null, 'Guests imported successfully');
        } catch (GuestLimitExceededException $e) {
            throw $e;
        } catch (\Exception $e) {
            Log::error('Guest Import Error: '.$e->getMessage());
            Log::error($e->getTraceAsString());

            return $this->errorResponse('Failed to import guests', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Validate import and find conflicts
     */
    public function validateImport(Request $request)
    {
        $request->validate([
            'file' => 'required|mimes:xlsx,xls,csv|max:10240',
        ]);

        try {
            return $this->successResponse($this->importService->validateImport($request->file('file')));
        } catch (\Exception $e) {
            return $this->errorResponse('Validation failed', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Finalize import with resolutions
     */
    public function importConfirm(Request $request)
    {
        $request->validate([
            'valid' => 'array',
            'conflicts' => 'array',
        ]);

        app(BackupService::class)->snapshot('pre-import');

        try {
            $results = $this->importService->confirmImport(
                $request->input('valid', []),
                $request->input('conflicts', [])
            );

            return $this->successResponse($results, 'Import completed');
        } catch (GuestLimitExceededException $e) {
            throw $e;
        } catch (\Exception $e) {
            return $this->errorResponse('Import failed', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Bulk update guests (admin only)
     */
    public function bulkUpdate(Request $request)
    {
        $request->validate([
            'ids' => 'required|array',
            'ids.*' => 'exists:guests,id',
            'data' => 'required|array',
            'data.rsvp_status' => 'sometimes|string|in:pending,confirmed,declined',
        ]);

        $ids = $request->ids;
        $data = $request->data;

        // Only allow updating specific fields in bulk for safety
        $allowedFields = ['group', 'invitation_via', 'rsvp_status', 'plus_ones_allowed', 'rsvp_message', 'dietary_notes'];
        $updateData = array_intersect_key($data, array_flip($allowedFields));
        if (array_key_exists('group', $updateData)) {
            $updateData['group'] = Guest::normalizeGroup($updateData['group']); // query-builder update skips the mutator
        }

        if (empty($updateData)) {
            return $this->errorResponse('No valid fields provided for update', 400);
        }

        Guest::whereIn('id', $ids)->update($updateData);

        return $this->successResponse(null, count($ids).' guests updated successfully');
    }

    /**
     * List groups of guests that look like the same person (admin only)
     */
    public function duplicates(GuestMergeService $mergeService)
    {
        $groups = collect($mergeService->findDuplicateGroups())->map(fn ($group) => [
            'reasons' => $group['reasons'],
            'guests' => GuestResource::collection($group['guests'])->resolve(),
        ]);

        return $this->successResponse([
            'groups' => $groups,
            'duplicate_count' => $groups->sum(fn ($g) => count($g['guests']) - 1),
        ]);
    }

    /**
     * Merge duplicate guest records into one (admin only)
     */
    public function merge(Request $request, GuestMergeService $mergeService)
    {
        $validated = $request->validate([
            'keep_id' => 'required|integer|exists:guests,id',
            'merge_ids' => 'required|array|min:1',
            'merge_ids.*' => 'integer|distinct|exists:guests,id|different:keep_id',
        ]);

        app(BackupService::class)->snapshot('pre-merge');

        try {
            $guest = $mergeService->merge(Guest::findOrFail($validated['keep_id']), $validated['merge_ids']);
        } catch (\InvalidArgumentException $e) {
            return $this->errorResponse($e->getMessage(), 422);
        }

        $count = count($validated['merge_ids']);

        return $this->successResponse(
            new GuestResource($guest),
            "Merged {$count} duplicate ".($count === 1 ? 'record' : 'records')." into {$guest->name}."
        );
    }

    /**
     * Reset a single guest's RSVP status (admin only)
     */
    public function resetRsvp(Guest $guest)
    {
        $guest->update([
            'rsvp_status' => 'pending',
            'rsvp_message' => null,
            'dietary_notes' => null,
        ]);

        // Reset all plus ones too
        $guest->plusOnes()->update([
            'rsvp_status' => 'pending',
            'dietary_notes' => null,
        ]);

        return $this->successResponse([
            'guest' => new GuestResource($guest->fresh(['invitation', 'plusOnes'])),
        ], 'RSVP reset successfully for '.$guest->name.' and their plus ones.');
    }

    /**
     * Bulk resend confirmation emails (admin only)
     */
    public function resendConfirmationBulk(Request $request)
    {
        $request->validate([
            'ids' => 'required|array',
            'ids.*' => 'exists:guests,id',
        ]);

        $guests = Guest::whereIn('id', $request->ids)->get();
        $count = 0;

        foreach ($guests as $guest) {
            if ($guest->email && $guest->rsvp_status !== 'pending') {
                try {
                    $isAttending = $guest->rsvp_status === 'confirmed';
                    \Illuminate\Support\Facades\Mail::to($guest->email)->send(new \App\Mail\RSVPConfirmation($guest, $isAttending));
                    $count++;
                } catch (\Exception $e) {
                    \Illuminate\Support\Facades\Log::warning('Resend RSVP confirmation failed for '.$guest->name.': '.$e->getMessage());
                }
            }
        }

        return $this->successResponse(null, "Confirmation emails sent to {$count} guests.");
    }
}
