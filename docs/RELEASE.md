# Release checklist — Flickora 2.0.4

## Version

- `package.json` / `package-lock.json`: `2.0.4`
- Android `versionCode`: `7`
- Android `versionName`: `2.0.4`
- Android package / applicationId: `com.flickora.app`
- Signed outputs:
  - `release/Flickora-v2.0.4.apk`
  - `release/Flickora-v2.0.4.aab`

## Signing

The release keystore and its properties are intentionally **not committed**.

- Keystore: `android/app/flickora-release.jks`
- Properties: `android/keystore.properties` (gitignored)

`android/app/build.gradle` only applies the signing config when
`android/keystore.properties` exists, so contributors can still build debug
builds without the private key.

To rotate or recreate the key:

```bash
PASS="$(openssl rand -hex 24)"
keytool -genkeypair -v \
  -keystore android/app/flickora-release.jks \
  -alias flickora \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass "$PASS" -keypass "$PASS" \
  -dname "CN=Flickora, OU=Mobile, O=Flickora, L=Lahore, ST=Punjab, C=PK"
cat > android/keystore.properties <<EOF
storeFile=app/flickora-release.jks
storePassword=$PASS
keyAlias=flickora
keyPassword=$PASS
EOF
chmod 600 android/keystore.properties android/app/flickora-release.jks
```

Keep a private backup of both files. Losing them means users cannot update
in-place; Android will treat the next build as a different app.

## Build

```bash
npm run build:release
```

Flickora ships completely ad-free: no ad SDK, no banners, no pre-rolls.

## Pre-flight

- `npx tsc --noEmit` — already part of `npm run build`
- Install the signed APK and verify:
  - splash/logo, AI movie finder, 5 themes, glass navbar, spotlight swipe
  - landscape player → portrait restore
  - no crash/ANR in logcat

## GitHub release

Use the account that owns `BindasTime/Flickora` (the `Flickora-Mobile` URL
redirects here). Attach:

- `release/Flickora-v2.0.4.apk`
- `release/Flickora-v2.0.4.aab` (optional, for stores)
