import { NextResponse } from 'next/server';

/**
 * Android Trusted Web Activity (TWA) Digital Asset Links endpoint:
 * https://sultanrobux.my.id/.well-known/assetlinks.json
 *
 * Configure TWA_PACKAGE_NAME & TWA_SHA256_FINGERPRINTS (comma-separated)
 * in your production environment variables once your Android APK/AAB is signed.
 */
export function GET() {
  const packageName =
    process.env.TWA_PACKAGE_NAME?.trim() || 'id.my.sultanrobux.twa';
  const fingerprintsRaw = process.env.TWA_SHA256_FINGERPRINTS?.trim() || '';
  const fingerprints = fingerprintsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const statements =
    fingerprints.length > 0
      ? [
          {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: {
              namespace: 'android_app',
              package_name: packageName,
              sha256_cert_fingerprints: fingerprints,
            },
          },
        ]
      : [];

  return NextResponse.json(statements, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
