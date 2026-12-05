# Catatan Season 2 — Aura Clash

Catatan untuk owner supaya tidak lupa. Ditulis 5 Des 2026, saat update S2 di-push.
Tidak ada hasil laga S1/S2 di sini (bebas spoiler).

## Isi update S2

1. **Patch balance S2 (ruleset 2).** Hanya berlaku mulai Season 2. Season 1 tetap
   memakai aturan lama, jadi hasil S1 tidak berubah.
   - TEMPEST: Gale Tempo butuh 3 parry beruntun (dulu 2) — nerf.
   - ABYSS: Void Well tiap 2 hit diterima (dulu 3) — buff.
   - CRIMSON: Cross Cleave tiap 3 hit (dulu 4) — buff.
   - Persentase menang hasil ukur (±12.600 duel, aturan liga): AETHER 50 · CRIMSON 45 ·
     TEMPEST 52 · ABYSS 45 · SOLAR 54 · AEGIS 55 · WILDCARD 50.
2. **Video Patch Notes.** Tab League → `▶ Patch Notes` (lihat dulu) dan
   `● REC Patch Notes` (rekam ±12 detik, berhenti sendiri, menyimpan MP4 + PNG).
   Isinya 3 baris BUFF/NERF lalu teaser "NEW CHALLENGER: WILDCARD".
3. **Laga degradasi (pembuka S2).** Setelah `Season 2 ▶`, EP 1 otomatis
   `RELEGATION MATCH`: juru kunci S1 melawan WILDCARD. Pemenangnya mengisi slot di
   semua episode S2, yang kalah absen semusim. S2 jadi 19 episode (playoff EP 17–19).
   - Hook "WHO STAYS?", kartu hasil "JOINS THE LEAGUE / STAYS IN" vs "RELEGATED".
   - Laga ini **hanya bisa di-redo sebelum EP 2 dimainkan.**
   - Caption-nya tidak membocorkan pemenang.
4. **Tampilan S2.** Arena "Nova Rift" otomatis di liga S2 dan seterusnya (S1 tetap tampilan
   lama). Dua animasi KO baru: SHATTER dan SUPERNOVA. Coba di mode lain lewat
   Mods → Skin → S2 (pilihan ini tidak disimpan).
5. **Benang merah S1.** Badge emas "S1 CHAMPION" di kartu intro juara bertahan, dan plat
   "S1 H2H" (rekor pertemuan musim lalu) di bawah kartu intro.
6. **Hook cerita per episode** (berlaku juga untuk sisa episode S1). Hook pembuka, ajakan
   tebak di detik 4–7, judul YouTube no. 1, kalimat pertama caption, teks kecil di cover,
   dan baris "Next:" di panel League mengikuti cerita episode itu: taruhan playoff
   (WIN OR GO HOME, X MUST WIN, X CAN CLINCH TOP 4), #1 vs #2, unbeaten/winless, streak,
   rematch final musim lalu, revenge, first ever meeting, rivalitas. Cerita dihitung dari
   episode sebelumnya saja, jadi tidak pernah membocorkan hasil episode itu sendiri.
7. **Kartu akhir Grand Final** sekarang "SEASON N COMING SOON" (bukan "FOLLOW FOR …").
8. **Perbaikan bug:**
   - Klasemen dengan 3 core seri bisa berubah urutan saat diulang, jadi semifinal bisa
     beda. Sekarang urutannya tetap.
   - Teks skill di kartu intro/panel statistik bisa menampilkan angka S2 di episode S1.
9. **Ikut ter-push:** core baru ZENITH dan WILDCARD (WILDCARD = penantang S2). Keduanya
   tidak masuk liga S1. ZENITH belum dipakai di liga mana pun.

## Urutan kerja saat S1 selesai

1. Selesaikan rekaman S1 seperti biasa (hasil tetap sama; yang berubah hanya hook,
   ajakan, dan caption).
2. Rekam video Patch Notes (`● REC Patch Notes`) dan upload sebelum S2 EP 1.
3. Tekan `Season 2 ▶`. EP 1 langsung laga degradasi.
4. Rekam EP 1. Kalau rekaman gagal, redo sebelum memainkan EP 2.
5. Lanjut EP 2 sampai EP 19.

## Belum dicek (cek sebelum upload)

- [ ] Semua suara baru (riser/drum Patch Notes, lemparan besar WILDCARD).
- [ ] REC Patch Notes di Chrome: video utuh ±12 detik, putar di HP.
- [ ] Kilatan SUPERNOVA (layar hampir putih ±0,5 detik): terlalu silau atau tidak.
- [ ] Tampilan di HP: hook panjang, plat H2H, badge juara.
- [ ] fps hasil REC dengan arena Nova Rift di laptop.

## Ide berikutnya (belum dikerjakan)

- Angka HP besar di tiap core + angka pengali DMG saat Overdrive.
- Ujung video menyambung ke awal (loop) supaya putaran ulang terasa mulus.
- Link main publik (GitHub Pages) + seed tampil di layar — perlu keputusan owner.
- Polling penonton yang ada akibatnya ("62% SALAH TEBAK!") — angka diinput manual.
- Cold open: cuplikan klimaks 2–3 detik sebelum intro skill.

## Catatan teknis

- Penantang tiap musim diatur di `LEAGUE_CHALLENGERS` (duel-engine.js), sekarang
  `{ 2: "wildcard" }`. Contoh untuk S3: tambah `3: "zenith"`.
- Patch balance baru = ruleset baru di `RULESETS`, lalu jalankan
  `node tools/check-determinism.mjs --update` sekali.
- Sebelum push apa pun yang menyentuh game: `node tools/check-determinism.mjs` harus OK.
- Progres liga disimpan per alamat browser (localhost:8080 dan :8090 terpisah). Pindahkan
  lewat Export Save / Import Save di tab League.
