<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title }}</title>
    <meta name="description" content="{{ $description }}">
    <meta name="robots" content="noindex">

    {{-- What WhatsApp, iMessage and email apps show for the link --}}
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="{{ $siteName }}">
    <meta property="og:title" content="{{ $title }}">
    <meta property="og:description" content="{{ $description }}">
    <meta property="og:url" content="{{ $shareUrl }}">
    @if ($image)
        <meta property="og:image" content="{{ $image }}">
        <meta property="og:image:width" content="{{ $imageWidth }}">
        <meta property="og:image:height" content="{{ $imageHeight }}">
        <meta property="og:image:alt" content="Photos from the wedding of {{ $siteName }}">
        <meta name="twitter:card" content="summary_large_image">
        <meta name="twitter:image" content="{{ $image }}">
    @endif

    {{-- People go straight on to the website --}}
    <meta http-equiv="refresh" content="0; url={{ $target }}">
    <link rel="canonical" href="{{ $target }}">
    <style>
        body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #FBF8F3; color: #4A3F35; font-family: Georgia, serif; text-align: center; }
        a { color: #8B5E3C; }
    </style>
</head>
<body>
    <p>Taking you to the photos… <br><a href="{{ $target }}">Open them here</a></p>
    <script>window.location.replace(@json($target));</script>
</body>
</html>
