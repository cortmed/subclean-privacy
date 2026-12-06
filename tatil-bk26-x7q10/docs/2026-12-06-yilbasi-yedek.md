# Yılın rewind'i + otomatik yedek — kısa tasarım (onay: 6 Aralık 2026, "Hemen açık olsun")

## Otomatik yedek (cihaza özel, veri dışarı çıkmaz)
- `localStorage.autoBk`: yalnız en yeni kopya (yenisi eskisini siler; 7 Aralık değişikliği) `{ day:"YYYY-MM-DD", ts, sig, n, items, data }`.
- Sunucudan veri geldiğinde (`app` dinleyicisi) `abSnap()`: bugünün kopyası yoksa ve veri son kopyadan farklıysa alınır.
  Boş veri (hiç masraf, ürün, kumbara yok) kopyalanmaz — silinmiş bir hâl eski iyi kopyaları itmesin.
- Fiş/fatura dosyaları `app/` dışında: kopyaya girmez. Yer yetmezse en eskiler düşer; hata uygulamayı bozmaz.
- Ayarlar → "🕘 Otomatik yedekler": tarih, masraf/ürün sayısı, "Bu güne dön" (iki onay). Dönmeden önce o anki hâl
  de kopyalanır (dönüş geri alınabilir). Dönüş `opRoot` ile iki telefona da yansır.

## Yılın rewind'i (hemen açık)
- Yıl: şimdiki yıl; Ocak ayında bir önceki yıl. Yalnız o yılın kayıtları. Salt okunur.
- Kartlar: giriş → yılın toplamı → defterler → 💍 nişan (o yıl olduysa) → 🏠 Yuvamız → 👰 çeyiz → yılın enleri →
  ay ay grafik → 👏 Buket'e alkış → 👏 Ahmed'e alkış → "Merhaba <yıl+1>" finali (havai fişek). Veri olmayan kart atlanır.
- Övgü kartları simetrik, tutarsız, kıyassız (CLAUDE.md kural 4). Müzik: yeni "ny" (yılbaşı) havası.
- Giriş: ana ekrandaki genel özet bölümünde "🎆 Yılın rewind'i" düğmesi.
- Nikah: mevcut sayaç/özet zaten nikaha geçiyor; nikah rewind'i tarih belli olunca ayrıca ele alınacak.
