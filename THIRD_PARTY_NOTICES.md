# Third-party notices

Orbit Calendar bundles two small offline libraries for QR sync:

- `qrcode-generator` (MIT) — local QR generation.
- `jsQR` (Apache-2.0) — local QR decoding from camera frames.

They are served from the same origin as the app, are not loaded from CDNs at runtime, and are covered by the release SHA-256 integrity manifest.

## Άδεια του ίδιου του Orbit

Ο πρωτότυπος κώδικας του Orbit Calendar διατίθεται υπό την
**PolyForm Noncommercial License 1.0.0** — δες το [LICENSE](LICENSE).

Οι παραπάνω βιβλιοθήκες τρίτων **διατηρούν τις δικές τους άδειες** (MIT και
Apache-2.0). Η PolyForm άδεια δεν τις αντικαθιστά ούτε περιορίζει τα δικαιώματα
που σου δίνουν οι αρχικοί τους δημιουργοί. Και οι δύο είναι permissive και
συμβατές με μη εμπορική διανομή.

- `jsQR` — Copyright the jsQR authors. Apache License 2.0.
- `qrcode-generator` — Copyright Kazuhiko Arase. MIT License.

Κανένα από τα δύο δεν φορτώνεται από CDN κατά την εκτέλεση· είναι τοπικά αρχεία
και καλύπτονται από το SHA-256 integrity manifest κάθε έκδοσης.
