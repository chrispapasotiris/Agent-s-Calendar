# Έλεγχος ασφαλείας — Orbit Calendar (βρέθηκε στο 1.2.4, διορθώθηκε στο 1.2.5)

Ημερομηνία: 2026-11-28 · Έλεγχος στο 1.2.4 · Διορθώσεις στην έκδοση **1.2.5**
Κατάσταση: **τα 4 από τα 5 ευρήματα διορθώθηκαν.** Tests **147/147**, audit **64/64**. Το 1.2.4 παρέμεινε byte-identical (immutable), όπως απαιτεί το rollback.
Απομένει μόνο το MEDIUM 5 (ιδιωτικά dev), που χρειάζεται απόφαση αρχιτεκτονικής.

| # | Εύρημα | Κατάσταση |
|---|---|---|
| CRITICAL 1 | Sync code brute-force | ✅ διορθώθηκε |
| CRITICAL 2 | Δημόσιο κλειδί υπογραφής | ✅ διορθώθηκε (χρειάζεται το δικό σου keystore) |
| HIGH 3 | Installers χωρίς checksum | ✅ διορθώθηκε |
| HIGH 4 | Android redirect χωρίς έλεγχο | ✅ διορθώθηκε |
| MEDIUM 5 | Dev builds όχι ιδιωτικά | ⏳ εκκρεμεί απόφαση |

---

## 🔴 CRITICAL 1 — Ο κωδικός sync σπάει σε δευτερόλεπτα

**Αρχείο:** `releases/1.2.4/sync.js` (`codeCheck`) → διορθώθηκε στο `releases/1.2.5/sync.js`
**Εισήχθη:** στο 1.2.4, από μένα, για να ξεχωρίζει το «λάθος κωδικός» από το «χαλασμένο QR».

Το QR κουβαλάει ένα fingerprint `check = SHA256(salt + code)[0..6]`.
Όποιος φωτογραφήσει το QR έχει `salt`, `check` και το κρυπτογραφημένο `ct`.
Μπορεί λοιπόν να δοκιμάζει κωδικούς με **σκέτο SHA-256**, παρακάμπτοντας
εντελώς το PBKDF2 με 150.000 επαναλήψεις που υποτίθεται ότι τον προστατεύει.

Ο χώρος των κωδικών είναι 32^8 ≈ 2^40:

| Επιτιθέμενος | Ταχύτητα | Μέσος χρόνος να βρει τον κωδικό |
|---|---|---|
| Ένας πυρήνας CPU | 10^7/s | ~15 ώρες |
| Φθηνή GPU | 10^10/s | **~55 δευτερόλεπτα** |
| Καλή GPU | 10^11/s | **~5 δευτερόλεπτα** |

Το AES-256-GCM και το PBKDF2 είναι σωστά υλοποιημένα — το fingerprint ακυρώνει
την προστασία τους. Το αποτέλεσμα: όποιος δει το QR (ώμος, κάμερα, screenshot,
οθόνη σε κοινόχρηστο χώρο) διαβάζει **όλα τα γεγονότα** του πακέτου.

**Διόρθωση (έγινε):** το fingerprint βγαίνει τώρα από το **ίδιο ακριβό** PBKDF2
(`deriveBits`, 150.000 επαναλήψεις) και είναι domain-separated από το κλειδί AES.
Κάθε δοκιμή κοστίζει όσο μια πραγματική απόπειρα αποκρυπτογράφησης:

| Επιτιθέμενος | Πριν | Μετά |
|---|---|---|
| Φθηνή GPU | 55 δευτερόλεπτα | **95 μέρες** |
| Καλή GPU | 5 δευτερόλεπτα | **10 μέρες** |

Σε συνδυασμό με το **TTL 10 λεπτών** του πακέτου, η επίθεση είναι πρακτικά ανέφικτη:
ο κωδικός λήγει πολύ πριν βρεθεί. Η διάκριση «λάθος κωδικός / χαλασμένο QR» διατηρήθηκε.
Regression test ελέγχει ότι το fingerprint δεν θα ξαναγίνει φθηνό hash.

---

## 🔴 CRITICAL 2 — Το κλειδί υπογραφής δημοσιεύεται στο Pages

**Αρχεία:** `.github/workflows/deploy.yml` (`path: '.'`),
`native/android/signing/orbit-update.p12`, `native/android/sign-android.mjs`

Το Pages ανεβάζει **όλο** το repo (`path: '.'`). Επαληθεύσα ότι μέσα στα 317
δημόσια αρχεία περιλαμβάνεται το `native/android/signing/orbit-update.p12`.
Ο κωδικός του είναι hardcoded fallback στο `sign-android.mjs`:

```js
const storePassword = process.env.ORBIT_KEYSTORE_PASSWORD || 'orbit-calendar';
```

Δηλαδή το κλειδί **και** ο κωδικός του είναι δημόσια. Όποιος τα έχει μπορεί να
φτιάξει APK που το Android θεωρεί **γνήσια ενημέρωση** του Orbit και να το
εγκαταστήσει πάνω από το πραγματικό, με όλα τα δεδομένα μέσα.

Σήμερα το site δίνει 404 (το repo φαίνεται private ή μη αναπτυγμένο), οπότε
**δεν είναι εκτεθειμένο αυτή τη στιγμή**. Μόλις όμως το repo γίνει public και
τρέξει το deploy — που είναι ακριβώς το πλάνο — δημοσιεύεται αυτόματα.

**Διόρθωση (έγινε):**
- Το `scripts/stage-site.mjs` φτιάχνει `_site/` με **allow-list** μόνο όσων χρειάζεται
  το site, και **αρνείται** να δημοσιεύσει οτιδήποτε μοιάζει με κλειδί (`.p12`, `.jks`,
  `.pem`, `signing/`). Το deploy ανεβάζει `_site`, όχι `.`.
- Το `orbit-update.p12` αφαιρέθηκε από το repo και από τον δίσκο.
- Ο hardcoded κωδικός έφυγε. Το `sign-android.mjs` **σταματά το build** αν δεν
  υπάρχουν secrets — δεν υπάρχει σιωπηλό fallback σε δημόσιο κλειδί.
- Το `.gitignore` μπλοκάρει `native/android/signing/`.

**Απομένει να κάνεις εσύ:** φτιάξε το δικό σου keystore και βάλ' το σε GitHub Secrets
(βήμα-βήμα στο `NATIVE.md`). Κοστίζει **μία** απεγκατάσταση/επανεγκατάσταση στο
Android, με backup πριν. Μέχρι τότε τα Android builds θα σταματούν — επίτηδες.

---

## 🟠 HIGH 3 — Οι installers δεν επαληθεύονται με checksum

**Αρχεία:** `OrbitUpdaterPlugin.java`, `native/desktop/main.cjs`

Το `versions.json` έχει SHA-256 για τα αρχεία του **web** app, αλλά το APK/deb/exe
κατεβαίνει και εγκαθίσταται **χωρίς καμία επαλήθευση ακεραιότητας**. Το
`validateApk()` ελέγχει ότι είναι έγκυρο APK (μάγκικα bytes, manifest, packageName),
όχι ότι είναι το **σωστό** APK. Ένα κατεστραμμένο ή αντικατασταμένο αρχείο
περνάει τον έλεγχο.

**Διόρθωση (έγινε):** το CI παράγει `SHA256SUMS.txt` δίπλα στους installers
(`scripts/make-checksums.mjs`, και στα δύο κανάλια). Η εφαρμογή το διαβάζει πριν
τη λήψη (`fetchAssetHash`) και περνά το hash στο native layer. Android
(`sha256Of`) και Electron ελέγχουν τα bytes μετά τη λήψη και **σβήνουν** το αρχείο
αν δεν ταιριάζει. Αν λείπει το checksum, η εγκατάσταση **ακυρώνεται** — δεν
υπάρχει σιωπηρή παράκαμψη.

---

## 🟠 HIGH 4 — Το Android δέχεται redirect οπουδήποτε

**Αρχείο:** `OrbitUpdaterPlugin.java` (~γραμμή 222)

Το `isAllowedUrl()` καλείται **μόνο μία φορά**, στην αρχική URL. Στο redirect
το `current` αντικαθίσταται χωρίς νέο έλεγχο:

```java
current = new URL(new URL(current), location).toString();
continue;   // ← δεν ξαναελέγχεται
```

Έτσι ένα redirect μπορεί να στείλει τη λήψη σε οποιονδήποτε host.
Το **desktop το κάνει σωστά** (`main.cjs` ελέγχει κάθε redirect hop) — το Android όχι.

Επίσης το Android δεν καρφώνει το **repo**: δέχεται οποιοδήποτε
`github.com/*/releases/download/native-`, ενώ το desktop ελέγχει και το repo.

**Διόρθωση (έγινε):** κάθε redirect hop ελέγχεται πλέον (`isAllowedRedirect`),
με αποδοχή μόνο των GitHub asset hosts. Το repo είναι καρφωμένο: διαβάζεται από
το `orbit-config.json` του build (`expectedRepo()`), όπως ήδη έκανε το desktop.

---

## 🟡 MEDIUM 5 — Τα dev builds δεν είναι ιδιωτικά

**Αρχείο:** `.github/workflows/dev.yml`

Το `prerelease: true` + `make_latest: false` κρύβει τα dev από το «Latest»,
**δεν τα κάνει ιδιωτικά**. Σε public repo, οποιοσδήποτε με το link κατεβάζει
τα dev APK και διαβάζει το `versions-dev.json`. Δεν υπάρχει και κανένα
`if: github.actor == ...` — οποιοσδήποτε με write access σπρώχνει `dev-*` tag.

Αυτό είναι ακριβώς το σημείο που εντόπισε ο χρήστης: **τα dev πρέπει να είναι
μόνο για αυτόν.** Απαιτεί απόφαση αρχιτεκτονικής (ξεχωριστό private repo για dev,
ή draft releases, ή private repo συνολικά).

---

## Τι είναι ήδη σωστό (δεν χρειάζεται αλλαγή)

- **Electron:** `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`,
  `setWindowOpenHandler` + `will-navigate` guards, redirects ελεγχόμενα,
  κλείδωμα σε repo + channel, `safeFilename`, έλεγχος διαδρομής πριν το run-installer.
- **Sync crypto:** AES-256-GCM, PBKDF2-SHA256 150k, τυχαίο salt 16B / IV 12B ανά
  πακέτο, TTL με έλεγχο λήξης, `getRandomValues` (όχι `Math.random`),
  αλφάβητο 32 χαρακτήρων χωρίς modulo bias (256 % 32 = 0).
- **Backup:** checksum SHA-256, απόρριψη αλλοιωμένου, έλεγχος πλήθους,
  αυτόματα snapshots πριν από κάθε καταστροφική εγγραφή.
- **XSS:** τα δεδομένα χρήστη περνούν από `h()`· δεν βρέθηκε unescaped render.
- **ICS/backup import:** όλα τα πεδία έχουν όρια μήκους και έλεγχο τύπου.
- **Android:** έλεγχος ότι το APK αφορά το **δικό του** packageName,
  αποφυγή `FLAG_TEST_ONLY`, sanitization ονόματος αρχείου (όχι path traversal).

---

## Τι απομένει

1. **Το δικό σου keystore σε GitHub Secrets** — οδηγίες στο `NATIVE.md`.
   Μέχρι τότε τα Android builds σταματούν επίτηδες, αντί να υπογράφουν με δημόσιο κλειδί.
2. **MEDIUM 5: ιδιωτικά dev.** Το `prerelease: true` κρύβει τα dev από το «Latest»
   αλλά **δεν** τα κάνει ιδιωτικά. Σε public repo όποιος έχει το link τα κατεβάζει.
   Χρειάζεται απόφαση: ξεχωριστό private repo για dev, ή draft releases, ή
   private repo συνολικά. Σημείωση: ένα **draft** release είναι ορατό μόνο σε
   όσους έχουν write access, αλλά τα assets του δεν κατεβαίνουν ανώνυμα — άρα το
   in-app update της Dev εφαρμογής θα χρειαζόταν token.
