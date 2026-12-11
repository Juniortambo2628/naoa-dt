<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GuestResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'group' => $this->group,
            'plus_ones_allowed' => $this->plus_ones_allowed,
            'parent_guest_id' => $this->parent_guest_id,
            'unique_code' => $this->unique_code,
            'table_id' => $this->table_id,
            'song_request' => $this->song_request,
            'qr_code' => $this->qr_code,
            'checked_in_at' => $this->checked_in_at,
            'rsvp_status' => $this->rsvp_status,
            'rsvp_message' => $this->rsvp_message,
            'dietary_notes' => $this->dietary_notes,
            'personal_message' => $this->personal_message,
            'thank_you_sent_at' => $this->thank_you_sent_at,
            'thank_you_via' => $this->thank_you_via,
            'invitation_via' => $this->invitation_via,
            'save_the_date_method' => $this->save_the_date_method,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,

            // Relationships
            'invitation' => $this->whenLoaded('invitation'),
            'plus_ones' => $this->whenLoaded('plusOnes'),
            'parent_guest' => $this->whenLoaded('parentGuest'),
            'table' => $this->whenLoaded('table'),
        ];
    }
}
