# Çeyiz + Rewind 2.0 — kısa tasarım (onay: "önerilerini uygulayabilirsin", 6 Aralık 2026)

## İstek
- Buket çeyizlerini Yuvamız'a ekleyebilsin. Çeyizi Buket aldı ve **taksitlerini kendisi ödüyor**: yarıya bölünmez.
- Rewind'da ikisini de öven kartlar; müzik; daha çok animasyon, "üst düzey".

## Kararlar
**Çeyiz (veri, geriye dönük uyumlu):**
- `home/items/{id}.owner: "p2"` (yoksa ortak). Kod genel: `"p1" | "p2"`; arayüz yalnız "👰 Buket'in çeyizi" sunar.
- `home/ownPays/{YYYY-MM}/{p}: { ts, amt }` — kişinin kendi (bölünmeyen) taksit ödemesi.
- Sahipli ürün ortak hesaba girmez: `hmShare`, `hmMonths`, `hmTotals` (spent/remaining), `hmAfterShare`, "Ay tamam".
- Kendi taksidi: `hmOwnDue(m,p)`, `hmOwnPaid`, `hmOwnState`; ürün bitişi (`hmItemPaidCount`) sahipliyse kendi ödemesinden.
- Ay şeridi: ortak aylar + kendi aylarının birleşimi. Yalnız çeyiz olan ay, "ödendi" diye yeşil görünmez (kendi durumuna göre).
- Ay kartı: Buket'in kutusunda ayrı "👰 Çeyiz taksidi · Ödedim" satırı; Ahmed'inkinde yok.
- Kumbara ortak paradır: kumbaradan alınan/kumbaraya bağlı üründe çeyiz seçeneği yok.
- Kutlama sahneleri sahipliyse "birlikte" yerine Buket'in emeği.

**Rewind 2.0 (motor, üç rewind'a da gelir):**
- Müzik: WebAudio ile üretilen sıcak döngü (dosya yok), kart geçişinde çan; 🔊/🔇 düğmesi (`localStorage.rwMute`).
- Hikâye gibi otomatik ilerleme (ilerleme çubuğu dolar), dokununca ileri/geri, basılı tutunca durur.
- Kart girişleri çeşitli animasyonlarla; arka planda canlı gradyan + süzülen parıltılar; son kartta havai fişek.
- Arka plana geçince müzik ve zamanlayıcı durur; azaltılmış hareket: animasyonsuz.
- **Kıyas yok** (CLAUDE.md kural 4): "💸 Kasa …" rozeti kaldırılır.

**Yuvamız rewind'ı (yeni):** giriş → eve toplam → odalar → taksit yolculuğu → kumbara → 👰 Buket'in çeyizi →
👏 Buket'e alkış → 👏 Ahmed'e alkış → birlikte final. Övgü kartları simetrik; her biri yalnız kişinin kendi verisinden
(zamanında ödenen aylar, kumbaraya atılanlar, çeyiz…), asla karşılaştırma yok; veri azsa sıcak yedek cümleler.
