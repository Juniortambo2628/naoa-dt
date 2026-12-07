@extends('emails.layout')

@section('title', $subject ?? 'Thank you')

@section('content')
    <div style="text-align: center;">
        @if (! empty($cardUrl))
            {{-- The Africa thank-you card from the invitations --}}
            <img src="{{ $cardUrl }}" width="380" alt="Thank you" style="display: block; width: 100%; max-width: 380px; height: auto; margin: 0 auto 28px; border: 0;">
        @endif

        <p style="font-size: 16px; color: #6B5E53; line-height: 1.8; margin-bottom: 30px; text-align: left;">
            {!! $messageHtml !!}
        </p>

        @if (! empty($photos))
            <p style="font-size: 20px; color: #4A3F35; text-align: left; margin: 0 0 12px;">A first look</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate; border-spacing: 6px; margin-bottom: 8px;">
                @foreach (array_chunk($photos, 3) as $row)
                    <tr>
                        @foreach ($row as $photo)
                            <td width="33%" style="padding: 0; vertical-align: top;">
                                <a href="{{ $pageUrl }}" style="display: block; position: relative; text-decoration: none;">
                                    <img src="{{ $photo }}" width="170" alt="A photo from the wedding" style="display: block; width: 100%; height: 130px; object-fit: cover; border-radius: 8px; border: 0;">
                                </a>
                            </td>
                        @endforeach
                    </tr>
                @endforeach
            </table>
            @if ($morePhotos > 0)
                <p style="font-size: 13px; color: #8C7E72; text-align: left; margin: 0 0 8px;">and {{ number_format($morePhotos) }} more on the website</p>
            @endif
        @endif

        <div class="button-wrapper" style="margin-top: 24px;">
            <a href="{{ $pageUrl }}" class="button">Access the photos</a>
        </div>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top: 32px;">
            <tr>
                <td style="padding: 18px 20px; border: 1px dashed #D6C2AE; border-radius: 12px; background: #FAF5EF; text-align: left; font-size: 14px; line-height: 1.6; color: #4A3F35;">
                    <strong style="color: #3F3229;">Got photos from the day?</strong><br>
                    Add them to the album and help us keep every memory.
                    <a href="{{ $uploadUrl }}" style="color: #8B5E3C;">Add your photos</a>
                </td>
            </tr>
        </table>
    </div>
@endsection
