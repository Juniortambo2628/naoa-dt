<?php

namespace App\Models;

use App\Models\Concerns\RecordsRevisions;
use App\Support\GuestLimit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Str;

class Guest extends Model
{
    use HasFactory, Notifiable, RecordsRevisions, SoftDeletes;

    protected $fillable = [
        'name',
        'email',
        'phone',
        'group',
        'plus_ones_allowed',
        'unique_code',
        'table_id',
        'song_request',
        'qr_code',
        'checked_in_at',
        'rsvp_status',
        'rsvp_message',
        'dietary_notes',
        'personal_message',
        'thank_you_sent_at',
        'thank_you_via',
        'parent_guest_id',
        'save_the_date_method',
        'invitation_via',
        'location_zone',
        'location_lat',
        'location_lng',
        'location_updated_at',
    ];

    protected $casts = [
        'checked_in_at' => 'datetime',
        'thank_you_sent_at' => 'datetime',
        'location_updated_at' => 'datetime',
        'location_lat' => 'float',
        'location_lng' => 'float',
    ];

    /** RSVP answers belong to the RSVPs module, table moves to the seating chart. */
    public function revisionModule(array $changed = []): string
    {
        if ($changed && ! array_diff($changed, ['table_id'])) {
            return 'seating';
        }
        if (array_intersect($changed, ['rsvp_status', 'rsvp_message', 'dietary_notes', 'song_request'])) {
            return 'rsvps';
        }

        return 'guests';
    }

    /** Live location pings and check-in QR refreshes aren't edits worth a version. */
    public function revisionIgnored(): array
    {
        return ['location_zone', 'location_lat', 'location_lng', 'location_updated_at', 'qr_code'];
    }

    /** Acronym groups kept upper-case; everything else is Title Case. */
    private const GROUP_ACRONYMS = ['VIP', 'VVIP', 'MC'];

    /**
     * One spelling per group, so "family", " Family " and "FAMILY" are counted
     * together everywhere (lists, filters, analytics).
     */
    public static function normalizeGroup(?string $group): ?string
    {
        $group = trim(preg_replace('/\s+/', ' ', (string) $group));
        if ($group === '') {
            return null;
        }
        $upper = mb_strtoupper($group);
        if (in_array($upper, self::GROUP_ACRONYMS, true)) {
            return $upper;
        }
        // Single-case input ("family", "FAMILY") is re-cased; deliberate mixed
        // case ("McKenzie's") is kept apart from capitalising each word.
        $words = explode(' ', $group === $upper || $group === mb_strtolower($group) ? mb_strtolower($group) : $group);

        return implode(' ', array_map(fn ($w) => mb_strtoupper(mb_substr($w, 0, 1)).mb_substr($w, 1), $words));
    }

    protected function group(): \Illuminate\Database\Eloquent\Casts\Attribute
    {
        return \Illuminate\Database\Eloquent\Casts\Attribute::make(
            set: fn (?string $value) => self::normalizeGroup($value),
        );
    }

    // --- Query Scopes ---

    public function scopeConfirmed(Builder $query): Builder
    {
        return $query->where('rsvp_status', 'confirmed');
    }

    public function scopePending(Builder $query): Builder
    {
        return $query->where('rsvp_status', 'pending');
    }

    public function scopeDeclined(Builder $query): Builder
    {
        return $query->where('rsvp_status', 'declined');
    }

    public function scopePrimary(Builder $query): Builder
    {
        return $query->whereNull('parent_guest_id');
    }

    public function scopeCheckedIn(Builder $query): Builder
    {
        return $query->whereNotNull('checked_in_at');
    }

    // --- Relationships ---

    public function parentGuest(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(Guest::class, 'parent_guest_id');
    }

    public function plusOnes(): HasMany
    {
        return $this->hasMany(Guest::class, 'parent_guest_id');
    }

    public function table(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(Table::class);
    }

    public function invitation(): HasOne
    {
        return $this->hasOne(Invitation::class);
    }

    public function giftClaims(): HasMany
    {
        return $this->hasMany(GiftClaim::class);
    }

    public function travelDetail(): HasOne
    {
        return $this->hasOne(GuestTravelDetail::class);
    }

    // --- Helper Methods ---

    public function hasResponded(): bool
    {
        return $this->rsvp_status !== 'pending';
    }

    public function isAttending(): bool
    {
        return $this->rsvp_status === 'confirmed';
    }

    public function createPendingInvitation(): Invitation
    {
        return $this->invitation ?? Invitation::create([
            'guest_id' => $this->id,
            'status' => 'pending',
            'token' => Str::random(32),
        ]);
    }

    // --- Boot ---

    protected static function boot()
    {
        parent::boot();

        static::creating(function ($guest) {
            if (empty($guest->unique_code)) {
                $guest->unique_code = self::generateUniqueCode();
            }

            // Backstop for the guest limit: no code path can add a guest past it.
            GuestLimit::ensureCanAdd(1);
        });

        static::restoring(fn () => GuestLimit::ensureCanAdd(1));
    }

    public static function generateUniqueCode(): string
    {
        do {
            $code = strtoupper(Str::random(8));
        } while (self::where('unique_code', $code)->exists());

        return $code;
    }
}
