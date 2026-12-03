@extends('emails.layout')

@section('title', $subject ?? 'Thank you')

@section('content')
    <div style="text-align: center;">
        <p style="font-size: 16px; color: #6B5E53; line-height: 1.8; margin-bottom: 30px; text-align: left;">
            {!! $messageHtml !!}
        </p>

        <div class="button-wrapper">
            <a href="{{ $pageUrl }}" class="button">See the photos</a>
        </div>
    </div>
@endsection
