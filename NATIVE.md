# Native apps από το GitHub

Το Orbit παραμένει web/PWA στη βάση του, αλλά μπορεί να τυλιχτεί σε κανονικές εφαρμογές:

- **Windows 10/11:** `.exe` installer (NSIS)
- **Linux / Mint Cinnamon:** `.AppImage` και `.deb`
- **Android:** `.apk` (debug/sideload προς το παρόν)

Δεν χρησιμοποιείται server για τα δεδομένα και δεν υπάρχει διανομή μέσω Google/Microsoft/app stores. Τα native builds μπορούν να τρέχουν fully bundled/offline και διατίθενται μόνο από GitHub Releases/Artifacts ή απευθείας.

## Πώς βγαίνουν τα installers

Το workflow `.github/workflows/native.yml` χτίζει αυτόματα:

1. Desktop Windows/Linux με Electron + electron-builder
2. Android APK με Capacitor

Τρέχει είτε χειροκίνητα είτε σε tag.

### Χειροκίνητα

Στο GitHub repo:

```text
Actions → Build native apps → Run workflow
```

Μετά κατέβασε τα artifacts από το completed run:

- `orbit-desktop-windows-latest`
- `orbit-desktop-ubuntu-latest`
- `orbit-android-apk`

### Με tag / Release

```bash
git tag native-1.0.3
git push origin native-1.0.3
```

Τα αρχεία θα ανέβουν και στο GitHub Release.

## Εγκατάσταση

### Windows

Τρέξε το `.exe`. Αν είναι unsigned, το SmartScreen μπορεί να προειδοποιήσει· πάτα **More info → Run anyway** μόνο αν το κατέβασες από το δικό σου repo.

### Linux Mint / Cinnamon

AppImage:

```bash
chmod +x Orbit-Calendar-*.AppImage
./Orbit-Calendar-*.AppImage
```

Ή deb:

```bash
sudo dpkg -i Orbit-Calendar-*.deb
sudo apt -f install
```

### Android

Εγκατάσταση του `.apk` με sideload. Θα χρειαστεί να επιτρέψεις εγκατάσταση από άγνωστες πηγές για τον browser/file manager που το ανοίγει.

## Σημαντικές σημειώσεις

- Τα Android APK προς το παρόν είναι **debug** για sideload. Δεν υπάρχει διανομή μέσω Google Play ή άλλου store.
- Windows/Linux installers είναι **unsigned** εκτός αν προσθέσεις code-signing certificates.
- Για διανομή σε φίλους, προτίμησε GitHub Releases. Αν χρειαστεί μελλοντικά signed Android release, θα είναι πάλι για απευθείας διάθεση, όχι για store.
- Το `native/desktop/config.json` μπορεί προαιρετικά να δείχνει στο GitHub Pages URL. Αν είναι κενό, χρησιμοποιεί μόνο τα bundled αρχεία.

## Τοπικό build (προαιρετικά)

Desktop:

```bash
cd native/desktop
npm install
npm run sync
npm run dist
```

Android:

```bash
cd native/android
npm install
npm run sync
npx cap add android
npx cap sync android
cd android
./gradlew assembleDebug
```
