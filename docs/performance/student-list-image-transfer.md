# Student list image transfer incident

Date recorded: 2026-12-07

## Impact and evidence

- Baseline reported: 754,000 image requests in 30 days, about 19,000 per day.
- A fresh `/student-list` load was reported at about 20 MB.
- `/_next/image` accounted for 63% of requests, with a reported 0.6% cache rate.
- A 195,000 request burst from the site's own IP remains unexplained. The repository does not contain the request logs, deployment telemetry, or client identity data needed to attribute it.

## Cause and change

Student list avatars were marked `unoptimized`, which made browsers fetch original profile images directly. Cloudinary avatars now use a Cloudinary URL loader requesting a square thumbnail at the rendered width, with automatic format and quality. This bypasses the Next.js image optimizer for these avatars and avoids downloading the original image dimensions.

Non-Cloudinary avatar URLs keep their existing loading path. This change does not reduce the full Firestore student collection read.

The dashboard sidebar had three `unoptimized` user avatar renderings. Cloudinary user profile images there now request 28px, 48px, or 32px square thumbnails to match their display sizes. This addresses the reported single 1 MB Cloudinary JPEG when it is the signed-in user's profile image.

The homepage hero video now requests a 1280-pixel-wide, lower-quality Cloudinary rendition. Gallery cards use 600-pixel Cloudinary thumbnails and load lazily. The gallery also probes image dimensions before rendering; that probe now uses the thumbnail URL instead of downloading the original upload. The full-resolution gallery image remains available when a visitor opens it. Branch maps now load only after a visitor selects “Show map”, so the three Google Maps embeds no longer load on the initial page visit.

## Verification after deployment

Compare the same production route, viewport, and cache state against the baseline. Record transferred bytes and request counts for `/_next/image`, Cloudinary image requests, and the full page. Confirm Cloudinary transformations return the expected crop and image quality. Do not infer that the 195,000 request burst is resolved unless request logs identify its source and show the traffic has changed.

## Guardrails

- Review image request volume and Fast Data Transfer daily while validating the change. Investigate if the 7-day average exceeds the reported 19,000 image requests per day baseline or if a fresh `/student-list` load exceeds the reported 20 MB baseline.
- Configure Vercel usage alerts for the project's actual Fast Data Transfer allowance at 50%, 75%, and 90%; the allowance and alert configuration live in Vercel and are not available in this repository.
- For a future unexplained burst, retain request logs with timestamp, path, status, cache status, user agent, and anonymized client identifier so a spike can be attributed without assuming it is a bot.
