# KVKK: avukata sorulacaklar ve ertelenen kararlar

This file is written in Turkish on purpose: it goes to the organisation's lawyer. It records what the application does today (checked in the code on 1 January 2027), the decisions that wait for legal advice, and the questions to ask. It is not legal advice.

Durum tarihi: 1 Ocak 2027. Aşağıdaki "bugünkü durum" bölümü, 2 Kasım 2026 sürümündeki metni ve o günkü uygulamayı anlatır; aynı gün alınan kararlar ve yapılan değişiklikler sondaki tablodadır. Güncel metin sürümü: 1 Ocak 2027 (`src/modules/identity/domain/kvkk.ts`, metin `src/modules/identity/domain/kvkk-notice.ts`).

## Uygulamanın kararlardan önceki durumu (2 Kasım 2026 sürümü)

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

- Veritabanı: Supabase (PostgreSQL). Proje Supabase'in `eu-west-1` bölgesinde, yani İrlanda'da barındırılıyor (2 Ocak 2027'de Supabase panelinden teyit edildi). Kişisel verilerin tamamı bu veritabanında tutulduğu için veri fiilen yurt dışında saklanıyor.
- Uygulama ve yüklenen dosyalar: Hostinger.
- E-posta: kurumun kendi posta kutusu üzerinden Hostinger SMTP.
- Yedekler: veritabanının haftalık yedeği kurum yetkilisinin bilgisayarında şifreli klasörde, 2 Ocak 2027'den beri bir kopyası da Google Drive'da duruyor. Kopya bilgisayarda şifrelendikten sonra yükleniyor; parolası Google'da tutulmuyor. En yeni 8 yedek saklanıyor. Aydınlatma metninde Google'ın adı geçmiyor.
- Ders videoları YouTube ya da Vimeo'dan gömülebiliyor; izleyen kişinin tarayıcısı bu sitelere bağlanıyor.
- Analitik, reklam ya da hata izleme servisi yok.
- Hostinger sunucularının (uygulama, yüklenen dosyalar, e-posta) hangi ülkede olduğu henüz teyit edilmedi; Hostinger panelinden bakılmalı.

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
4. Supabase, Hostinger ve e-posta sağlayıcısı metinde adıyla yazılmalı mı? Veritabanı İrlanda'da (Supabase, `eu-west-1`) olduğuna göre 9. madde kapsamında hangi mekanizma (standart sözleşme, açık rıza, bildirim) gerekir? Supabase ile imzalanması gereken bir veri işleme sözleşmesi var mı? Metnin 7. bölümündeki "söz konusu olabilir" ifadesi, aktarımın fiilen yapıldığını söyleyecek biçimde değiştirilmeli mi? Yalnızca şifreli yedek kopyasını tutan Google da metinde sayılmalı mı?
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

İlk karar aynı gün "ertelendi" olarak alınmıştı; kurum yetkilisi sonra aşağıdaki kararları verdi ve metin 1 Ocak 2027 sürümüyle güncellendi. Avukatın yanıtı farklı çıkarsa metin yeniden değişir ve sürüm bir kez daha yükselir.

| Konu | Karar | Uygulamadaki karşılığı |
| --- | --- | --- |
| Hukuki sebep ve rıza | Uygulandı: hukuki sebep sözleşmenin ifası; açık rıza giriş şartı olmaktan çıktı | Giriş kutusu "KVKK Aydınlatma Metni'ni okudum" beyanı oldu; metnin 4. bölümü |
| Hizmet sağlayıcılar | Uygulandı: Supabase ve Hostinger adıyla yazıldı | Metnin 6. bölümü |
| Yöneticilerin mesajlara erişimi | Uygulandı: metinde açıklandı | Metnin 9. bölümü |
| Telefon ve IP | Uygulandı: telefon çıkarıldı; IP "yalnızca giriş sınırlaması için, kaydedilmeden" | Metnin 2. bölümü |
| Veri sorumlusu bilgileri | Kısmen: unvan şimdilik "HedeflerBir", posta adresi yazılmadı; başvuru adresi info@hedeflerbir.com | Metnin 1. ve 12. bölümleri. Tam unvan ve adres hâlâ eksik (soru 1) |
| 18 yaş altı | Karar: katılımcıların tamamı 18 yaşını doldurmuş | Metnin 1. bölümünde "18 yaşını doldurmuş kişilere yöneliktir" |
| Davet öncesi bilgilendirme | Uygulandı: davet e-postasında aydınlatma metni bağlantısı | `/kvkk` sayfası oturum açmadan da okunur |
| Metne erişim | Uygulandı: ayrı KVKK sayfası ve kullanıcı menüsünde bağlantı | `/kvkk` |
| Saklama süreleri | Karar: hesap, profil, yoklama, ödev, mentorluk 2 yıl; mesaj ve bildirim 1 yıl; denetim kaydı 2 yıl; sertifika 10 yıl. Süre programın son canlı eğitiminde başlar; süre dolunca anonimleştirme | Metnin 8. bölümü. Uygulamada yalnızca sayım yapan deneme kipi var (`retentionDryRun`); anonimleştirme kodu yazılmadı |
| Yurt dışı aktarım mekanizması | Ertelendi (avukat) | Veritabanının İrlanda'da olduğu 2 Ocak 2027'de teyit edildi. Metnin 7. bölümü değişmedi ve aktarımı hâlâ olasılık olarak anlatıyor (soru 4) |
| Ödev hatırlatmalarının e-postayla gitmesi | 2 Ocak 2027: kod yazıldı, kapalı teslim edildi | Gönderim `ASSIGNMENT_REMINDER_EMAILS` ayarı açılmadan çalışmaz; katılımcı profilinden e-postayı kapatabilir. 10. sorunun yanıtından sonra açılacak; açılırsa metnin 3. bölümüne eklenip sürüm yükseltilmeli |

Hâlâ avukatın yanıtını bekleyen sorular: 1 (unvan, adres, VERBİS), 3 (varsa rızaya dayalı işlemeler), 4 (yurt dışı aktarım), 6 (anonimleştirmenin yeterliliği, sertifika ve yoklama geçmişi), 10 (hatırlatma e-postaları), 12 (başvurulara yanıt araçları), 13 (yeniden onay). 2, 5, 7, 8, 9 ve 11. sorular için karar verildi; avukat bu kararları teyit etmeli.

Saklama kuralının kapsamı: "hesap ve profil" katılımcı hesaplarını kapsar; eğitmen, mentor ve yönetici hesapları bu kuralın dışındadır. Mesaj, bildirim ve denetim kayıtlarında, program bittikten sonra oluşan bir kayıt kendi tarihi üzerinden süreyi doldurunca sayılır.
