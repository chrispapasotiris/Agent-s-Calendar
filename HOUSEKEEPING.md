# Συντήρηση — τι κρατάς, τι σβήνεις

Πρακτικός οδηγός για να καθαρίζεις μόνος σου, χωρίς να ρωτάς κάθε φορά.

---

## Ο χρυσός κανόνας

> **Ό,τι είναι στο git, ξανακατεβαίνει. Ό,τι δεν είναι στο git, δεν ξανακατεβαίνει.**

Έλεγξέ το με μία εντολή:

```bash
cd ~/calendar
git ls-files | grep -v /        # τα αρχεία που ανήκουν στο project (root)
git status --short              # τι είναι εκτός git
```

Αν ένα αρχείο εμφανίζεται στο `git ls-files`, **μην το σβήσεις**. Αν δεν εμφανίζεται
και είναι zip/installer, είναι σκουπίδι.

---

## 1. Ο φάκελος Downloads

**Ναι, μπορείς να σβήσεις ΟΛΑ τα σχετικά με το Orbit:**

- όλα τα `calendar-*.zip` (κάθε patch είναι αθροιστικό — το τελευταίο τα περιέχει όλα)
- τα `calendar-*.patch`
- τα παλιά `Orbit-Calendar-*.deb` / `.AppImage` / `.apk`
- τα `.part` (ημιτελή downloads)
- το `app-debug.apk`

**Δεν τα χρειάζεσαι** γιατί:
- ο κώδικας είναι στο `~/calendar` και στο GitHub
- τα installers υπάρχουν πάντα στα **Releases** του GitHub
- το ενημερωμένο app κατεβάζει μόνο του τη νέα έκδοση

Κράτα μόνο το installer της έκδοσης που έχεις εγκατεστημένη, αν θέλεις ένα
offline αντίγραφο ασφαλείας. Προαιρετικό.

Τα PDF/epub σου δεν έχουν σχέση — άσ' τα.

---

## 2. Το `~/orbit-keys` — ΕΚΤΟΣ του calendar, πάντα

**Μην το μετακινήσεις μέσα στο `calendar`.** Μείνε όπως είναι.

Λόγοι:
- Είναι το **κλειδί υπογραφής**. Αν μπει στο repo, κάποια στιγμή θα ανέβει στο
  GitHub και θα είναι δημόσιο — τότε οποιοσδήποτε μπορεί να υπογράψει ψεύτικη
  «ενημέρωση» που το Android θα δεχτεί ως γνήσια. Αυτό ακριβώς είχε συμβεί και
  το διορθώσαμε.
- Το `.gitignore` μπλοκάρει τα `*.p12`, αλλά η άμυνα δεν πρέπει να βασίζεται μόνο
  σε αυτό.

Τι να κάνεις:

```bash
ls -l ~/orbit-keys        # orbit-release.p12 + orbit-release.b64
```

- **Κράτα αντίγραφο σε USB / password manager.** Αν χάσεις το `.p12` ή τον κωδικό,
  δεν μπορείς ποτέ ξανά να βγάλεις ενημέρωση για την εγκατεστημένη εφαρμογή —
  θα χρειαστεί απεγκατάσταση/επανεγκατάσταση σε κάθε συσκευή.
- Το `.b64` είναι απλώς το ίδιο κλειδί σε μορφή για το GitHub Secret. Δεν χρειάζεται
  αφού το βάλεις στο Secret, αλλά δεν βλάπτει να το κρατήσεις μαζί.
- Το repo έχει ήδη το κλειδί στα Secrets, άρα το CI δουλεύει χωρίς τοπικό αρχείο.

Ιδανικά: ένα αντίγραφο offline, και σβήσε τα υπόλοιπα αντίγραφα από το Downloads.

---

## 3. Μέσα στο `~/calendar`

### ΜΗΝ σβήσεις ποτέ

| Τι | Γιατί |
|---|---|
| `.git/` (κρυφός φάκελος) | όλη η ιστορία και η σύνδεση με το GitHub |
| `releases/` | **όλες** οι εκδόσεις — τις χρειάζεται το rollback |
| `versions.json`, `sw.js`, `boot.js`, `index.html`, `boot.css` | ο πυρήνας της εφαρμογής |
| `scripts/`, `tests/`, `.github/` | έλεγχοι και CI |
| `icons/`, `native/`, `manifest.webmanifest`, `.nojekyll` | εικονίδια, wrappers, PWA |
| `package.json`, `LICENSE`, `*.md` | μεταδεδομένα, άδεια, οδηγοί |

Το `releases/` είναι ~10 MB και φαίνεται «πολλά», αλλά **είναι το rollback**. Κάθε
έκδοση μένει αναλλοίωτη ώστε να μπορείς να γυρίσεις πίσω. Μην το αγγίξεις.

### Μπορείς να σβήσεις

Όλα τα `*.zip` που βλέπεις μέσα στο `calendar/` (`calendar.zip`, `orbit-calendar.zip`,
`calendar-1.0.x-*.zip` κ.λπ.). Είναι παλιά patches που ξέχασες εκεί — **δεν είναι
μέρος του project**. Το ίδιο και τυχόν `.deb` / `.AppImage` / `.apk`.

Αυτόματα και ασφαλώς:

```bash
cd ~/calendar
npm run cleanup            # δείχνει τι θα σβήσει, δεν σβήνει
npm run cleanup -- --delete # σβήνει
```

Το script σβήνει **μόνο** όσα δεν είναι tracked στο git **και** είναι
zip/patch/installer. Δεν μπαίνει σε φακέλους, δεν αγγίζει κλειδιά, και σου δείχνει
χωριστά τα άγνωστα αρχεία για να αποφασίσεις εσύ.

### Παράγονται μόνα τους (σβήνονται άφοβα, ξαναφτιάχνονται)

`node_modules/`, `_site/`, `native/desktop/dist/`, `native/android/android/`,
`native/android/www/`, `.gradle/`. Αν θες χώρο:

```bash
rm -rf node_modules native/desktop/node_modules
```

---

## 4. Η ρουτίνα για κάθε νέα έκδοση

Εγκατάσταση ενός patch:

```bash
cd ~/calendar
unzip -o ~/Downloads/calendar-<όνομα>.zip -d /tmp/orbit-new
cp -a /tmp/orbit-new/calendar/. .
npm test && npm run audit          # πρέπει να είναι όλα πράσινα
git add -A && git commit -m "..." && git push origin main
```

Δημοσίευση:

```bash
git tag native-1.2.7 && git push origin native-1.2.7   # σταθερό (δημόσιο)
git tag dev-1.2.7 && git push origin dev-1.2.7         # dev (ιδιωτικό)
```

Αν ένα tag απέτυχε και το ξανατρέχεις:

```bash
git tag -d native-1.2.7
git push origin :refs/tags/native-1.2.7
git tag native-1.2.7 && git push origin native-1.2.7
```

Καθάρισμα μετά:

```bash
npm run cleanup -- --delete
rm -rf /tmp/orbit-new
```

---

## 5. Πώς ξέρεις ότι όλα είναι εντάξει

```bash
npm test          # 173 tests
npm run audit     # 90 έλεγχοι ασφαλείας/offline
npm run integrity # επαληθεύει τα SHA-256 όλων των εκδόσεων
git status        # πρέπει να είναι καθαρό μετά το commit
```

Αν το `integrity` δείχνει λάθος σε κάποια έκδοση, **μην το διορθώσεις σβήνοντας** —
σημαίνει ότι αλλάχτηκε αρχείο που πρέπει να μένει αναλλοίωτο. Φτιάξε νέα έκδοση.

---

## Σύνοψη σε τρεις γραμμές

1. **Downloads**: σβήσε όλα τα `calendar-*.zip` και τα παλιά installers.
2. **orbit-keys**: μένει **εκτός** του calendar, με αντίγραφο offline. Είναι αναντικατάστατο.
3. **calendar**: σβήσε μόνο τα zip (`npm run cleanup -- --delete`). Ποτέ το `.git` ή το `releases/`.
