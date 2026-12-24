# Android app

A small native shell (`MainActivity.java`) that shows the web game from inside the app; it plays without internet. No libraries.

1. `npm run build` in the main folder (set `VITE_TABLES_URL` once online tables exist)
2. `gradle -p android assembleDebug` for a test app, `bundleRelease` for the Play Store

For the store: raise `versionCode` each time, and create `android/keystore.properties` (never committed) with `storeFile`, `storePassword`, `keyAlias`, `keyPassword`. Keep the key safe: updates need the same one. The app id `io.github.digitalkev.roguescard` cannot change after the first release.
