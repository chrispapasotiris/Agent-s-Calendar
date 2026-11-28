# Security & Offline Verification

Το Orbit είναι σχεδιασμένο ως **topiko, offline-first PWA**. Δεν υπάρχει backend, account, analytics ή telemetry.

## Τι ελέγχεται αυτόματα

Τρέξε:

```bash
npm test
npm run audit
```

Το CI στο GitHub Actions τρέχει και τα δύο πριν από κάθε deploy.

Οι έλεγχοι περιλαμβάνουν:

- Strict Content Security Policy στο bootstrap
- Απαγόρευση `eval`, `new Function`, `document.write`
- Μηδενικές εξωτερικές runtime πηγές (scripts, styles, fonts, API)
- Solid mobile viewport χωρίς pinch/page zoom
- Service Worker cache για shell και τρέχουσα έκδοση
- Διατήρηση παλαιότερων release caches για rollback
- SHA-256 integrity για κάθε αρχείο έκδοσης στο `versions.json`
- Ρητή συγκατάθεση πριν από έλεγχο ενημερώσεων
- Δυναμικές γραμμές μήνα και ελεγχόμενο mobile scrolling

## Runtime έλεγχος μέσα στην εφαρμογή

**Ρυθμίσεις → Έλεγχος ασφάλειας & offline → Έλεγχος**

Ελέγχει CSP, viewport, cache αρχείων τρέχουσας έκδοσης, bootstrap shell, Service Worker, τοπική αποθήκευση και εξωτερικές πηγές.

## Πώς επιβεβαιώνεις ότι τρέχει offline

1. Άνοιξε την εφαρμογή μία φορά online ώστε να γραφτούν οι caches.
2. Chrome DevTools → **Application → Service Workers** → τσέκαρε **Offline**.
3. Κάνε reload. Η εφαρμογή πρέπει να ανοίξει κανονικά.
4. Σε κινητό: βάλε αεροπλάνο, άνοιξε την εγκατεστημένη εφαρμογή. Πρέπει να φορτώσει και να δείχνει/επεξεργάζεται γεγονότα.
5. Μέσα από τις Ρυθμίσεις, τρέξε τον ενσωματωμένο έλεγχο. Όλα τα cache checks πρέπει να είναι ✅.

## Ενημερώσεις

Ο έλεγχος ενημερώσεων γίνεται **μόνο** όταν πατήσεις το κουμπί ⬇️ και απαντήσεις **Ναι, επιτρέπω & έλεγχος**. Δεν υπάρχουν αυτόματοι έλεγχοι στο παρασκήνιο.

## Rollback

Κάθε έκδοση είναι αμετάβλητη σε `releases/x.y.z/`. Η προηγούμενη έκδοση παραμένει σε cache. Αν μια νέα έκδοση αποτύχει να ξεκινήσει, το recovery shell προσφέρει επιστροφή στην προηγούμενη έκδοση.

## Αναφορά προβλήματος

Άνοιξε issue στο repository με έκδοση εφαρμογής, browser/OS και βήματα αναπαραγωγής. Μην συμπεριλάβεις προσωπικά γεγονότα ή tokens.
