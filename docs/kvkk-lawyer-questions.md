# KVKK: avukata sorulacaklar ve ertelenen kararlar

This file is written in Turkish on purpose: it goes to the organisation's lawyer. It records what the application does today (checked in the code on 1 January 2027), the decisions that wait for legal advice, and the questions to ask. It is not legal advice.

Durum tarihi: 1 Ocak 2027. Aydınlatma metni sürümü: 2 Kasım 2026 (`src/modules/identity/domain/kvkk.ts`, metin `src/modules/identity/ui/kvkk-notice.tsx`).

## Uygulamanın bugünkü durumu

### Aydınlatma metni ve açık rıza

- Metin yalnızca giriş sayfalarındaki pencerede gösteriliyor; oturum açıldıktan sonra ulaşılabilen ayrı bir sayfa yok.
- Veri sorumlusu yalnızca "HedeflerBir" olarak geçiyor. Tüzel kişi adı, adres, başvuru e-postası, KEP ve VERBİS bilgisi yok.
- Aydınlatma ve açık rıza tek onay kutusunda: "… metnini okudum; kişisel verilerimin bu metin kapsamında işlenmesine açık rıza veriyorum." Kutu işaretlenmeden giriş yapılamıyor (sunucu tarafında da denetleniyor).
- Her girişte rıza tarihi ve metin sürümü kaydediliyor; ilk rıza tarihi ayrıca saklanıyor. Rızayı geri alma yolu yok.
- Yönetici ya da toplu içe aktarma ile açılan hesapların verisi, kişi ilk kez giriş yapıp kutuyu işaretleyene kadar rıza kaydı olmadan saklanıyor.
- Metin, alıcıları kategori olarak sayıyor; hizmet sağlayıcıların adı geçmiyor. Yurt dışı aktarım için "söz konusu olabilir" deniyor.
- Metin telefon numarası ile IP, tarayıcı ve cihaz bilgisinin işlenebileceğini söylüyor. Uygulama telefon numarası tutmuyor; IP adresi yalnızca bellekteki giriş sınırlaması için kullanılıyor, veritabanına yazılmıyor.
- Yöneticiler başka kullanıcıların mesajlaşmalarını açabiliyor; her açılış denetim kaydına yazılıyor. Metinde bu yetki anlatılmıyor.
- 18 yaş altı katılımcılar için hüküm yok; uygulama doğum tarihi tutmuyor.

### Verinin bulunduğu yerler

- Veritabanı: Supabase (PostgreSQL).
- Uygulama ve yüklenen dosyalar: Hostinger.
- E-posta: kurumun kendi posta kutusu üzerinden Hostinger SMTP.
- Ders videoları YouTube ya da Vimeo'dan gömülebiliyor; izleyen kişinin tarayıcısı bu sitelere bağlanıyor.
- Analitik, reklam ya da hata izleme servisi yok.
- Sunucuların hangi ülkede olduğu kod üzerinden doğrulanamadı; sağlayıcı panellerinden teyit edilmeli.

### Saklama ve silme

- Otomatik silinen tek veri, süresi dolmuş şifre sıfırlama bağlantıları (bir gün sonra).
- Hesaplar, profiller, yoklamalar, ödev teslimleri ve dosyaları, mesajlar, bildirimler, mentorluk seansları, sertifikalar ve denetim kayıtları süresiz duruyor.
- Hesap silme, anonimleştirme ve tek kişiye ait verinin dökümünü alma özelliği yok. "Askıya alma" yalnızca girişi engelliyor, veriyi silmiyor.
- Metnin 8. bölümü, amaç ortadan kalkınca verinin silineceğini, yok edileceğini ya da anonim hâle getirileceğini söylüyor; uygulamada bunu yapan bir işlem yok.

### E-postalar

- Bugün e-posta gönderen olaylar: şifre sıfırlama, şifre değişti bildirimi, hesap daveti, mentorluk seansı onayı ve iptali.
- Ödev teslim hatırlatmaları yalnızca uygulama içi bildirim olarak gidiyor.
- Kullanıcı bazında e-posta tercihi ya da abonelikten çıkma seçeneği yok.

## Avukata sorular

1. Veri sorumlusu olarak hangi tüzel kişi, hangi adres ve hangi başvuru kanalıyla (e-posta, KEP, posta) yazılmalı? VERBİS kaydı gerekiyor mu?
2. Platforma giriş için açık rıza şartı geçerli mi? İşleme, sözleşmenin ifası ya da meşru menfaat gibi başka bir hukuki sebebe mi dayandırılmalı? Aydınlatma ile açık rıza ayrı adımlara bölünmeli mi?
3. Açık rızaya dayanılan işlemeler için rızayı geri alma yolu nasıl sunulmalı ve geri alınınca hesaba ne olmalı?
4. Supabase, Hostinger ve e-posta sağlayıcısı metinde adıyla yazılmalı mı? Sunucular yurt dışındaysa 9. madde kapsamında hangi mekanizma (standart sözleşme, açık rıza, bildirim) gerekir?
5. Şu veri grupları için saklama süreleri ne olmalı ve süre hangi olaydan başlar (program bitişi, hesabın kapanması, son giriş): hesap ve profil, yoklama, ödev teslimleri ve dosyaları, mesajlar, bildirimler, mentorluk seansları, sertifikalar, denetim kayıtları?
6. Süre dolduğunda anonimleştirme yeterli mi, yoksa silme mi gerekir? Sertifika doğrulama ve yoklama geçmişi, kişi silme talep etse de saklanabilir mi?
7. Yöneticilerin katılımcı mesajlarını görebilmesi hangi hukuki sebebe dayanır ve metinde nasıl açıklanmalı?
8. Katılımcılar arasında 18 yaş altı olabilir mi? Varsa veli ya da vasi rızası gerekir mi, nasıl alınmalı?
9. Yönetici ya da toplu içe aktarma ile açılan hesaplarda, kişi ilk kez giriş yapmadan önce verisinin saklanması için hangi bilgilendirme gerekir (ör. davet e-postasında aydınlatma)?
10. Ödev teslim hatırlatması gibi hizmete ilişkin e-postalar ticari elektronik ileti sayılır mı? İYS kaydı, ayrı onay ya da vazgeçme seçeneği gerekir mi?
11. Metinde geçen ama uygulamada işlenmeyen veriler (telefon numarası, IP adresi) metinden çıkarılmalı mı?
12. İlgili kişi başvurularına (erişim, düzeltme, silme) 30 gün içinde yanıt verebilmek için asgari olarak hangi araçlar gerekir? Elle hazırlanan bir döküm yeterli mi?
13. Metin güncellendiğinde mevcut kullanıcılardan yeniden onay almak gerekir mi, yoksa bilgilendirme yeterli mi?

## Kararlar (1 Ocak 2027)

| Konu | Karar | Neden |
| --- | --- | --- |
| Aydınlatma metni ve rıza akışının hukuki incelemesi | Ertelendi | Veri sorumlusu bilgileri, hukuki sebep, aktarım ve rıza yapısı avukat görüşü gerektiriyor (sorular 1–4, 7–9, 11, 13). Metin değişirse `KVKK_NOTICE.version` yükseltilecek. |
| Saklama süreleri ve otomatik silme | Ertelendi | Süreler ve silme/anonimleştirme tercihi hukuki karar (sorular 5, 6, 12). Süre belli olmadan geri dönüşsüz silme kodu yazılmayacak. |
| Ödev hatırlatmalarının e-postayla gitmesi | Uygulama içi kalacak | Program tamamlandı, bekleyen hatırlatma yok. Yeni dönemden önce, vazgeçme seçeneğiyle birlikte yeniden ele alınacak (soru 10). |

Avukatın yanıtları geldiğinde bu dosyadaki tablo güncellenir ve ilgili kod değişiklikleri ayrı ayrı planlanır.
