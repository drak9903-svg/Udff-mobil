# UDFF olgu formu: telefon uygulaması (PWA)

Bu klasördeki dosyalar, internetsiz de çalışan ve telefonun ana ekranına eklenebilen bir uygulamadır.
Kayıtlar yalnızca telefonda tutulur, hiçbir sunucuya gönderilmez.

## 1. Bir kez yayınlayın (HTTPS adres gerekir)
Telefonun uygulamayı kurabilmesi için klasörün bir HTTPS adresinden açılması gerekir. Ücretsiz iki yol:

- **Netlify Drop:** Bilgisayarda https://app.netlify.com/drop adresini açın, `udff-mobil` klasörünü sayfaya sürükleyin.
  Ücretsiz hesap açarsanız adres kalıcı olur (ör. `https://udff-olgu.netlify.app`).
- **GitHub Pages:** Yeni bir depo açın, bu dosyaları yükleyin, Settings > Pages > "Deploy from a branch" seçin.

Dosyalar yalnızca uygulama kodudur, içlerinde hasta verisi yoktur.

## 2. Telefona kurun
- **iPhone:** Adresi **Safari**'de açın, Paylaş > **Ana Ekrana Ekle**.
- **Android:** Adresi **Chrome**'da açın, "Uygulamayı yükle" düğmesine dokunun (ya da menü ⋮ > Uygulamayı yükle).

Kurduktan sonra uygulamayı her zaman **ana ekrandaki simgeden** açın. iPhone'da Safari sekmesi ile ana ekran uygulaması kayıtları ayrı tutar.

## 3. Claude'daki mevcut olguları aktarın
1. claude.ai'de "UDFF olgu formu (v3)" sayfasını açın, **Liste** > **Listeyi kopyala**.
2. Telefondaki uygulamada **Liste** > "Yedekleme ve aktarma" kutusuna yapıştırın > **İçe aktar**.
Aynı çalışma numarası zaten varsa o olgu değiştirilmez.

## 4. Yedek alın
Uygulama silinirse ya da tarayıcı verileri temizlenirse kayıtlar da silinir.
**Liste > Yedek dosyası indir** ile düzenli yedek alın (uygulama son yedeğin tarihini gösterir, 7 günü geçince kırmızı uyarır).
Yedeği e-posta veya buluta da kaydedin. Geri yüklemek için **Yedekten yükle**.

## Claude sürümünden farkları
- "Fotoğraftan doldur" yok: bu özellik Claude'un görüntü okumasını kullanıyordu.
- Kayıtlar cihazlar arasında kendiliğinden eşitlenmez; taşımak için yedek dosyası veya "Listeyi kopyala" kullanın.
- Form alanları, hesaplamalar, PDFF/UDFF grupları, STARD tarama, arama, Excel (Çapraz tablo dahil) ve CSV çıktısı aynıdır.

## Güncelleme
Dosyaları değiştirirseniz `sw.js` içindeki `SURUM` değerini artırın (ör. `udff-mobil-v2`); telefonlar yeni sürümü bir sonraki açılışta alır.
