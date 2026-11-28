# ◎ Orbit Calendar

**Ένα όμορφο, γρήγορο, offline-first ημερολόγιο (PWA) για το κινητό σου.**
Ελληνικό UI, μηδενικές εξαρτήσεις runtime, ασφαλείς ενημερώσεις με ρητή συγκατάθεση και ενσωματωμένο rollback.

---

## Τι περιλαμβάνει

- 📅 Προβολές **Μήνα / Εβδομάδα / Ημέρα / Ατζέντα**
- ✏️ Δημιουργία, επεξεργασία, διαγραφή γεγονότων με αναίρεση
- 🔁 Επαναλήψεις: καθημερινά, εβδομαδιαία, μηνιαία, ετήσια (με σωστό χειρισμό 31/29 Φεβρουαρίου)
- ⏰ Υπενθυμίσεις συστήματος όσο η εφαρμογή είναι ανοιχτή + εμφάνιση χαμένων υπενθυμίσεων κατά την επαναφορά
- 🏷️ Κατηγορίες με χρώματα και φίλτρα
- 🔍 Αναζήτηση σε τίτλο, τοποθεσία, σημειώσεις
- 🌗 Φωτεινό / σκοτεινό / αυτόματο θέμα
- 📱 Εγκατάσταση στο κινητό σαν κανονική εφαρμογή (Add to Home Screen)
- 📴 Πλήρης offline λειτουργία μέσω Service Worker + Cache API
- 💾 Τοπική αποθήκευση σε IndexedDB (με fallback σε localStorage)
- 📤 Backup JSON και εξαγωγή/εισαγωγή **ICS** με alarms για Apple/Google Calendar
- 🔄 **Offline QR sync** μεταξύ συσκευών, κρυπτογραφημένο και προσωρινό, χωρίς server
- ⬇️ Κουμπί ενημέρωσης με **ρητή άδεια internet** και επαλήθευση SHA-256
- 🛟 **Fallback/rollback** στην προηγούμενη σταθερή έκδοση, ακόμη και offline
- 🇬 GitHub Pages deploy με ένα push

---

## Γρήγορη εκκίνηση (τοπικά)

```bash
cd calendar
python3 -m http.server 8080 --bind 0.0.0.0
# άνοιξε http://localhost:8080
```

Για δοκιμαστικά γεγονότα: `http://localhost:8080/?demo=1`

Τα tests τρέχουν με Node 20+:

```bash
node --test tests/core.test.js tests/security.test.js
```

---

## Deploy στο GitHub Pages (βήμα-βήμα)

1. Δημιούργησε ένα νέο repository, π.χ. `orbit-calendar` (public ή private με Pages).
2. Ανέβασε **όλα** τα αρχεία αυτού του φακέλου στο root του repo:
   ```bash
   git init
   git add -A
   git commit -m "Orbit Calendar 1.0.0"
   git branch -M main
   git remote add origin https://github.com/<username>/calendar.git
   git push -u origin main
   ```
3. Στο repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Το workflow `.github/workflows/deploy.yml` τρέχει tests και κάνει deploy αυτόματα.
5. Η διεύθυνση θα είναι: `https://<username>.github.io/calendar/`

### Εγκατάσταση στο κινητό

- **Android / Chrome:** άνοιξε το URL → μενού ⋮ → **Εγκατάσταση εφαρμογής / Add to Home screen**.
- **iPhone / Safari:** άνοιξε το URL → κουμπί κοινοποίησης → **Προσθήκη στην αρχική οθόνη**.

> Η εφαρμογή πρέπει να σερβίρεται μέσω **HTTPS** (το GitHub Pages το παρέχει αυτόματα) για να λειτουργούν Service Worker, ειδοποιήσεις και εγκατάσταση.

---

## Πώς λειτουργούν οι ενημερώσεις και το fallback

### Αρχιτεκτονική εκδόσεων

```
index.html              ← σταθερό bootstrap + recovery shell
sw.js                   ← offline cache + immutable release caches
versions.json           ← λίστα εκδόσεων + SHA-256 integrity
releases/
  1.0.0/                ← αμετάβλητος φάκελος έκδοσης
    app.js core.js storage.js styles.css index.html
  1.1.0/                ← επόμενη έκδοση (δημιουργείται με script)
```

- Κάθε έκδοση ζει σε **δικό της, αμετάβλητο φάκελο**. Δεν overwritten ποτέ.
- Η ενεργή έκδοση αποθηκεύεται στο `localStorage` (`orbit.release.v1`).
- Ο Service Worker κρατά **όλα** τα `orbit-release-*` caches ως δίχτυ ασφαλείας.
- Αν μια νέα έκδοση δεν ξεκινήσει μέσα σε 12 δευτερόλεπτα, το bootstrap εμφανίζει οθόνη ανάκτησης με κουμπί **«Επιστροφή στην προηγούμενη έκδοση»**.
- Τα γεγονότα αποθηκεύονται χωριστά από τον κώδικα, οπότε το rollback δεν αγγίζει τα δεδομένα σου.

### Ροή ενημέρωσης μέσα στην εφαρμογή

1. Πατάς το κουμπί ⬇️ στην πάνω μπάρα.
2. Η εφαρμογή σε ρωτά **ρητά**: «Επιτρέπεις πρόσβαση στο internet για έλεγχο ενημερώσεων;»
3. Μόνο αν πατήσεις **Ναι**, γίνεται fetch στο `versions.json`.
4. Αν υπάρχει νεότερη έκδοση, βλέπεις σημειώσεις έκδοσης και κουμπί **Ενημέρωση τώρα** (με προτροπή για backup).
5. Τα αρχεία κατεβαίνουν, επαληθεύονται με **SHA-256**, αποθηκεύονται σε ξεχωριστό cache και η εφαρμογή επανεκκινεί στη νέα έκδοση.
6. Η προηγούμενη έκδοση παραμένει διαθέσιμη για rollback από **Ρυθμίσεις → Fallback έκδοση**.

### Δημιουργία νέας έκδοσης

```bash
npm run release -- 1.1.0 "Προσθήκη νέων λειτουργιών"
git add -A
git commit -m "release 1.1.0"
git push
```

Το script:
- αντιγράφει την τελευταία έκδοση σε `releases/1.1.0/`
- ενημερώνει το `APP_VERSION`
- ξαναγράφει το `versions.json` με hashes όλων των αρχείων
- ενημερώνει bootstrap και service worker για νέες εγκαταστάσεις

Οι υπάρχοντες χρήστες **δεν** ενημερώνονται αυτόματα· πρέπει να πατήσουν το κουμπί ενημέρωσης και να συναινέσουν.

---

## Συγχρονισμός με φίλους χωρίς server

Ρυθμίσεις → Συγχρονισμός με QR:

1. Η συσκευή Α δημιουργεί προσωρινό QR + κωδικό.
2. Η συσκευή Β σκάναρε το QR (ή επικολλά το πακέτο).
3. Η Β βάζει τον κωδικό που βλέπει η Α.
4. Επιλέγει συγχώνευση ή αντικατάσταση.

Δεν ανοίγονται links, δεν χρησιμοποιείται cloud, και το πακέτο λήγει σε 10 λεπτά.

## Native apps

Δες [NATIVE.md](NATIVE.md). Το GitHub Actions μπορεί να χτίσει Windows `.exe`, Linux `.AppImage`/`.deb` και Android `.apk` από το ίδιο PWA. Η διανομή γίνεται μόνο μέσω GitHub/απευθείας, όχι μέσω stores.

## Ασφάλεια & offline επαλήθευση

Δες [SECURITY.md](SECURITY.md). Τρέξε `npm test` και `npm run audit`. Μέσα στην εφαρμογή: **Ρυθμίσεις → Έλεγχος ασφάλειας & offline**.

## Σημαντική σημείωση για υπενθυμίσεις

Οι web ειδοποιήσεις χωρίς backend/push υπηρεσία είναι αξιόπιστες **όσο η εφαρμογή είναι ανοιχτή** (ή στο παρασκήνιο όσο το επιτρέπει το λειτουργικό). Το Orbit:

- προγραμματίζει υπενθυμίσεις όσο τρέχει,
- εμφανίζει όσες υπενθυμίσεις χάθηκαν όταν ξανανοίξεις την εφαρμογή,
- εξάγει **ICS με VALARM**, ώστε να μπορείς να εισαγάγεις γεγονότα στο ημερολόγιο του κινητού και να παίρνεις ειδοποιήσεις συστήματος ακόμη και με κλειστή την εφαρμογή.

Για 100% background ειδοποιήσεις θα χρειαζόταν Web Push με server (VAPID). Η τρέχουσα έκδοση είναι σκόπιμα serverless για να λειτουργεί παντού και χωρίς λογαριασμούς.

---

## Απόρρητο

- Δεν υπάρχουν analytics, cookies παρακολούθησης, accounts ή telemetry.
- Τα γεγονότα αποθηκεύονται **αποκλειστικά στη συσκευή σου**.
- Internet χρησιμοποιείται μόνο για φόρτωση/ενημέρωση της εφαρμογής, και ο έλεγχος ενημερώσεων γίνεται **μόνο με τη ρητή συγκατάθεσή σου**.

---

## Δομή κώδικα

| Αρχείο | Ρόλος |
|---|---|
| `releases/x.y.z/core.js` | Καθαρή λογική: ημερομηνίες, επαναλήψεις, ICS, validation |
| `releases/x.y.z/storage.js` | IndexedDB / localStorage / memory adapter |
| `releases/x.y.z/app.js` | UI, dialogs, views, update/rollback, reminder engine |
| `releases/x.y.z/styles.css` | Design system, responsive, dark mode |
| `index.html` | Bootstrap, watchdog ανάκτησης, ενεργή έκδοση |
| `sw.js` | Offline caching, release caches, notification click |
| `versions.json` | Manifest εκδόσεων + integrity |
| `scripts/new-release.mjs` | Δημιουργία νέας αμετάβλητης έκδοσης |
| `.github/workflows/deploy.yml` | CI tests + GitHub Pages deploy |
| `tests/core.test.js` | Unit tests λογικής |
| `tests/security.test.js` | Security/offline static tests |
| `scripts/audit.mjs` | Αυτόματος έλεγχος ασφάλειας & offline |
| `SECURITY.md` | Οδηγός επαλήθευσης |

---

## Άδεια

MIT — κάνε ό,τι θέλεις με τον κώδικα. Καλή χρήση! 🚀
