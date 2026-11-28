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

Τρέχει είτε χειροκίνητα είτε σε tag. Πριν από κάθε native build τρέχουν τα ίδια web tests + security/offline audit, ώστε να μην περνάει native build αν έχει σπάσει η web βάση.

### Χειροκίνητα

Στο GitHub repo:

```text
Actions → Build native apps → Run workflow
```

Μετά κατέβασε τα artifacts από το completed run:

- `orbit-desktop-windows-latest`
- `orbit-desktop-ubuntu-latest`
- `orbit-android-apk` → `Orbit-Calendar-<έκδοση>-android.apk

### Με tag / Release

```bash
git tag native-1.0.7
git push origin native-1.0.7
```

Τα αρχεία θα ανέβουν και στο GitHub Release. Αν έχεις ήδη φτιάξει tag πάνω σε αποτυχημένο commit, κάνε πρώτα το fix push στο `main`, τρέξε χειροκίνητα το workflow για επιβεβαίωση, και μετά ξαναφτιάξε το tag στο σωστό commit.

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

- Τα Android APK προς το παρόν είναι **debug** για sideload. Το Gradle παράγει `app-debug.apk`, το οποίο το workflow μετονομάζει σε `Orbit-Calendar-<έκδοση>-android.apk` πριν το ανεβάσει. Δεν υπάρχει διανομή μέσω Google Play ή άλλου store.
- Windows/Linux installers είναι **unsigned** εκτός αν προσθέσεις code-signing certificates.
- Για διανομή σε φίλους, προτίμησε GitHub Releases. Αν χρειαστεί μελλοντικά signed Android release, θα είναι πάλι για απευθείας διάθεση, όχι για store.
- Το `native/desktop/config.json` μπορεί προαιρετικά να δείχνει στο GitHub Pages URL. Αν είναι κενό, χρησιμοποιεί μόνο τα bundled αρχεία.
- Το desktop Electron δίνει πλέον άδεια κάμερας **μόνο** στο origin της εφαρμογής, ώστε να δουλεύει η σάρωση QR στον υπολογιστή.
- Το Android build παίρνει το **εικονίδιο του Orbit** σε όλες τις πυκνότητες και το πραγματικό `versionName`, αντί για το default εικονίδιο/έκδοση `1.0` του Capacitor template.
- Το Android manifest παίρνει αυτόματα `INTERNET` για το consent-gated update check και `CAMERA` για το QR scanner, με το camera feature ως `required="false"` ώστε να μην αποκλείονται συσκευές χωρίς κάμερα.

## Ενημερώσεις μέσα από τα native apps

Το APK και τα desktop installers είναι **bundled**: περιέχουν τα web αρχεία μέσα τους. Χωρίς ρητή πηγή ενημερώσεων θα διάβαζαν το δικό τους `versions.json` και δεν θα έβρισκαν ποτέ νέα έκδοση.

Το workflow περνάει πλέον το `GITHUB_REPOSITORY` στο `npm run sync`, το οποίο γράφει `orbit-config.json` με:

```json
{ "pagesUrl": "https://<owner>.github.io/<repo>/", "repo": "<owner>/<repo>" }
```

Έτσι ο έλεγχος ενημερώσεων πάει στο GitHub Pages, πάντα μετά από ρητή συγκατάθεση. Η εγκατάσταση:

- **PWA:** λήψη της νέας έκδοσης στην cache + ενεργοποίηση, με μπάρα προόδου και SHA-256 έλεγχο.
- **Windows/Linux:** λήψη του installer με μπάρα προόδου και αποθήκευση.
- **Android:** άνοιγμα της λήψης του APK στον browser, γιατί η εγκατάσταση sideload ολοκληρώνεται από το λειτουργικό.

## Τι διορθώθηκε στο native CI

- **Android:** δεν χρησιμοποιείται πλέον το `android-actions/setup-android` με το παλιό πακέτο `tools`. Το workflow χρησιμοποιεί το προεγκατεστημένο `sdkmanager`, αποδέχεται τις άδειες μη διαδραστικά και εγκαθιστά μόνο `platform-tools`, `platforms;android-34`, `build-tools;34.0.0`.
- **Linux desktop:** το `package.json` έχει `homepage`, `repository` και `author.email`, και το `electron-builder.yml` ορίζει Linux `maintainer`, ώστε να χτίζεται το `.deb`.
- **Windows desktop:** το `publish: null` εμποδίζει το electron-builder να συμπεράνει GitHub publisher από το `GH_TOKEN` και να σκάσει στο update-info στάδιο. Τα αρχεία ανεβαίνουν στο Release από το ξεχωριστό GitHub Actions job, όχι από το electron-builder.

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
node patch-manifest.mjs
node brand-android.mjs
cd android
./gradlew assembleDebug
```


## Σταθερή υπογραφή Android (απαραίτητη για in-app ενημερώσεις)

Το Android εγκαθιστά ενημέρωση **μόνο** αν η υπογραφή είναι ίδια με του εγκατεστημένου app.
Τα GitHub runners φτιάχνουν νέο debug keystore σε κάθε run, γι' αυτό το workflow τρέχει
το `native/android/sign-android.mjs` και χρησιμοποιεί **σταθερό κλειδί**.

Από προεπιλογή χρησιμοποιείται το `native/android/signing/orbit-update.p12` που υπάρχει στο repo
(κωδικός `orbit-calendar`, alias `orbit`). Αυτό κάνει τις ενημερώσεις να δουλεύουν αμέσως,
αλλά σημαίνει ότι όποιος έχει πρόσβαση στο repo μπορεί να υπογράψει APK που ενημερώνει την εφαρμογή σου.

**Προτεινόμενο για ιδιωτική χρήση:** βάλε το δικό σου κλειδί στα GitHub Secrets:

| Secret | Τιμή |
| --- | --- |
| `ORBIT_KEYSTORE_BASE64` | το δικό σου `.p12`/`.jks` σε base64 |
| `ORBIT_KEYSTORE_PASSWORD` | ο κωδικός του keystore |
| `ORBIT_KEY_ALIAS` | το alias του κλειδιού |
| `ORBIT_KEY_PASSWORD` | ο κωδικός του κλειδιού |

Αν υπάρχουν, το workflow τα χρησιμοποιεί αυτόματα αντί για το κλειδί του repo.
**Προσοχή:** άλλαξε κλειδί μόνο μία φορά — μετά θα χρειαστεί απεγκατάσταση/εγκατάσταση,
γιατί το Android δεν δέχεται ενημέρωση με διαφορετική υπογραφή.
