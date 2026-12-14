# Android APKs (optional)

The web app installs directly from the browser (PWA). If you also want
standalone APK files, wrap the two links as Trusted Web Activities
(TWA), e.g. with Bubblewrap:

- Customer app: start URL `/`, package `com.example.delivery.app` (use your own package id)
- Admin app: start URL `/admin/`, package `com.example.delivery.admin` (use your own package id)

`twa-customer.json` / `twa-admin.json` are starting configs — replace
`REPLACE_WITH_LIVE_HOST` with your deployed host.

Important:

- Sign both APKs with **your own** keystore and keep it private —
  never commit the keystore or its passwords.
- Put your signing certificate SHA-256 fingerprint into `ASSETLINKS`
  in `src/worker.js` and redeploy, so the apps open full-screen
  without a browser bar.
- Place the customer APK at `public/BazarHub.apk` (rename in code if you rebrand) to enable the
  "Download App" button on the customer website. Never expose the
  admin APK or admin link on the customer side.
- UI changes reach installed users on reopen; only icon/name changes
  need a new APK.
