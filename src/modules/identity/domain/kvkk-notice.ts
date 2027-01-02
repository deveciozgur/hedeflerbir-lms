import { KVKK_CONTACT_EMAIL } from "./kvkk";
import { RETENTION_CATEGORIES } from "./retention";

export type KvkkBlock = { kind: "p"; text: string } | { kind: "ul" | "ol"; items: string[] };
export interface KvkkSection {
  title: string;
  blocks: KvkkBlock[];
}

/**
 * HedeflerBir's KVKK (6698) information notice. It started from the organisation's KVKK.docx and was revised on
 * 1 Jan 2027 to say what the platform actually does (`docs/kvkk-lawyer-questions.md`): the legal basis is the
 * contract, not consent; the infrastructure providers are named; administrators' access to messages is disclosed;
 * retention periods come from `retention.ts`. Version 2027-01-02 says plainly that the data is kept abroad and where,
 * names Google Drive for the encrypted backup, and covers the assignment reminder e-mails. Known gaps, on purpose not
 * papered over here: no standard contract with the providers yet, and the controller is only named "HedeflerBir".
 * Changing any text here means bumping `KVKK_NOTICE` in `kvkk.ts`.
 */
export const KVKK_SECTIONS: KvkkSection[] = [
  {
    title: "1. Veri sorumlusunun kimliği",
    blocks: [
      {
        kind: "p",
        text: "6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK” veya “Kanun”) uyarınca kişisel verileriniz, veri sorumlusu sıfatıyla HedeflerBir (“HedeflerBir” veya “Kurum”) tarafından işlenmektedir.",
      },
      { kind: "p", text: `Kişisel verilerinizle ilgili soru ve başvurularınız için: ${KVKK_CONTACT_EMAIL}` },
      { kind: "p", text: "Platform, 18 yaşını doldurmuş kişilere yöneliktir." },
    ],
  },
  {
    title: "2. İşlenen kişisel veriler",
    blocks: [
      {
        kind: "ul",
        items: [
          "Kimlik bilgileri: ad, soyad ve benzeri bilgiler.",
          "İletişim bilgileri: e-posta adresi.",
          "Eğitim bilgileri: okul, bölüm, sınıf, mezuniyet ve eğitim durumuna ilişkin bilgiler.",
          "Mesleki bilgiler: meslek, çalışma durumu, kariyer bilgileri ve özgeçmiş bilgileri.",
          "Başvuru bilgileri: program başvurularında tarafınızca sunulan bilgi ve açıklamalar.",
          "Program bilgileri: katılım, devam, ödev teslimleri, geri bildirim ve program süreçlerine ilişkin bilgiler.",
          "Görsel ve işitsel kayıtlar: etkinlik veya programlar sırasında alınan fotoğraf ve video kayıtları ile platforma yüklediğiniz profil fotoğrafı.",
          "İletişim kayıtları: HedeflerBir ile ve platform üzerinden diğer kullanıcılarla gerçekleştirdiğiniz yazışmalar.",
          "Teknik bilgiler: IP adresiniz yalnızca hatalı giriş denemelerini sınırlamak için, kaydedilmeden ve geçici olarak kullanılır. Platform, oturumunuzu sürdürmek için zorunlu çerezler kullanır.",
        ],
      },
      { kind: "p", text: "İlgili program veya faaliyetin niteliğine göre yukarıdaki veri kategorilerinin tamamı işlenmeyebilir." },
    ],
  },
  {
    title: "3. Kişisel verilerinizin işlenme amaçları",
    blocks: [
      {
        kind: "ul",
        items: [
          "HedeflerBir tarafından düzenlenen eğitim, bootcamp, atölye, mentorluk ve benzeri programların planlanması ve yürütülmesi.",
          "Programlara ilişkin başvuru, değerlendirme, seçim, kayıt ve katılım süreçlerinin gerçekleştirilmesi.",
          "Katılımcıların program ve hizmetlerden yararlandırılması.",
          "Teslim tarihi yaklaşan ödevlerin platform içinde ve e-posta ile hatırlatılması. Hatırlatma e-postalarını profil sayfanızdan kapatabilirsiniz.",
          "Eğitim, etkinlik, toplantı, seminer ve diğer organizasyonların planlanması ve yürütülmesi.",
          "Katılımcılar, mentorlar, eğitmenler, konuşmacılar ve proje paydaşları arasındaki iletişim ve koordinasyonun sağlanması.",
          "Katılımcılardan geri bildirim alınması ve programların geliştirilmesi.",
          "Programların etki ve çıktı ölçümlerinin gerçekleştirilmesi.",
          "HedeflerBir'in sosyal etki ve gençlik çalışmalarının planlanması ve yürütülmesi.",
          "Program ve projelere ilişkin istatistiksel çalışma ve raporlamaların yapılması.",
          "HedeflerBir'in faaliyetleri hakkında bilgilendirme ve duyuruların gerçekleştirilmesi.",
          "HedeflerBir'in internet sitesi ve sosyal medya hesaplarında faaliyetlerinin tanıtılması.",
          "HedeflerBir'in iş süreçlerinin yürütülmesi.",
          "Bilgi güvenliği ve kurum güvenliğinin sağlanması.",
          "Hukuki süreçlerin yürütülmesi.",
          "Mevzuattan kaynaklanan yükümlülüklerin yerine getirilmesi.",
          "Yetkili kamu kurum ve kuruluşlarından gelen taleplerin karşılanması.",
        ],
      },
    ],
  },
  {
    title: "4. Kişisel verilerinizin işlenmesinin hukuki sebebi",
    blocks: [
      {
        kind: "p",
        text: "Kişisel verileriniz, programa katılımınıza ilişkin sözleşmenin kurulması ve ifasıyla doğrudan doğruya ilgili olması hukuki sebebine dayanılarak işlenmektedir (Kanun m. 5/2-c). Platforma giriş yapabilmeniz için açık rızanız istenmez.",
      },
      {
        kind: "p",
        text: "HedeflerBir'in hukuki yükümlülüğünü yerine getirebilmesi veya bir hakkın tesisi, kullanılması ya da korunması için zorunlu olan hâllerde kişisel verileriniz bu hukuki sebeplere dayanılarak da işlenebilir.",
      },
    ],
  },
  {
    title: "5. Kişisel verilerinizin toplanma yöntemi",
    blocks: [
      {
        kind: "p",
        text: "HedeflerBir internet sitesi ve platformu; online veya fiziki başvuru formları; program ve etkinlik kayıt formları; e-posta ve diğer iletişim kanalları; sosyal medya ve dijital iletişim kanalları; etkinlik ve programlar sırasında gerçekleştirilen kayıt işlemleri ve HedeflerBir ile doğrudan gerçekleştirilen iletişimler aracılığıyla otomatik veya otomatik olmayan yöntemlerle toplanmaktadır.",
      },
    ],
  },
  {
    title: "6. Kişisel verilerinizin aktarılması",
    blocks: [
      {
        kind: "p",
        text: "Kişisel verileriniz, Kanun'un 8. ve 9. maddelerinde öngörülen şartlara uygun olarak ve işlenme amaçlarıyla sınırlı olmak üzere; program ve projelerin gerçekleştirilmesi kapsamında iş birliği yapılan kurum ve kuruluşlara; eğitim, organizasyon, iletişim ve teknoloji alanlarında hizmet alınan tedarikçilere; programların yürütülmesine katkı sağlayan eğitmen, mentor, konuşmacı ve proje paydaşlarına; teknik altyapı ve dijital hizmet sağlayıcılarına; hukuken yetkili kamu kurum ve kuruluşlarına ve kanunen yetkili özel hukuk tüzel kişilerine aktarılabilecektir.",
      },
      {
        kind: "p",
        text: "Platformun teknik altyapısı şu hizmet sağlayıcılar üzerinde çalışır: veritabanı hizmeti için Supabase; barındırma, yüklenen dosyaların saklanması ve e-posta gönderimi için Hostinger.",
      },
      {
        kind: "p",
        text: "Veritabanının haftalık yedeğinin bir kopyası Google Drive'da saklanır. Bu kopya yüklenmeden önce şifrelenir; şifresi Google ile paylaşılmaz.",
      },
    ],
  },
  {
    title: "7. Kişisel verilerin yurt dışına aktarılması",
    blocks: [
      {
        kind: "p",
        text: "Platformdaki kişisel verileriniz yurt dışındaki sunucularda saklanır:",
      },
      {
        kind: "ul",
        items: [
          "Veritabanı: İrlanda (Supabase).",
          "Uygulama ve yüklediğiniz dosyalar: Almanya (Hostinger).",
          "Sunucu yedekleri: Fransa (Hostinger).",
        ],
      },
      { kind: "p", text: "E-posta gönderiminde kullanılan sunucular ile Google Drive'daki şifreli yedek kopyası da yurt dışında bulunabilir." },
      { kind: "p", text: "Kişisel verilerin yurt dışına aktarılması Kanun'un 9. maddesine tabidir." },
    ],
  },
  {
    title: "8. Kişisel verilerin saklanma süresi",
    blocks: [
      {
        kind: "p",
        text: "Kişisel verileriniz aşağıdaki süreler boyunca saklanır. Süre, katıldığınız programın son canlı eğitiminin tarihinde başlar.",
      },
      { kind: "ul", items: RETENTION_CATEGORIES.map(({ label, years }) => `${label}: ${years} yıl.`) },
      {
        kind: "p",
        text: "Süre dolduğunda ve verilerin saklanmasını gerektiren başka bir hukuki sebep bulunmadığında kişisel verileriniz silinir veya anonim hâle getirilir.",
      },
      { kind: "p", text: "Silinen veriler, yenileriyle değiştirilene kadar haftalık yedeklerde yaklaşık sekiz hafta daha bulunabilir." },
    ],
  },
  {
    title: "9. Platform içi mesajlar",
    blocks: [
      {
        kind: "p",
        text: "Platform yöneticileri; platformun güvenliğinin sağlanması, şikâyetlerin incelenmesi ve programın yürütülmesi amacıyla kullanıcılar arasındaki mesajları görüntüleyebilir. Bu görüntülemeler kayıt altına alınır.",
      },
    ],
  },
  {
    title: "10. Kişisel verilerin güvenliği",
    blocks: [
      {
        kind: "p",
        text: "HedeflerBir, kişisel verilerin hukuka aykırı olarak işlenmesini ve kişisel verilere hukuka aykırı olarak erişilmesini önlemek ve kişisel verilerin güvenli şekilde muhafazasını sağlamak amacıyla gerekli teknik ve idari tedbirleri almaktadır.",
      },
    ],
  },
  {
    title: "11. Kişisel veri sahibi olarak haklarınız",
    blocks: [
      {
        kind: "ol",
        items: [
          "Kişisel verilerinizin işlenip işlenmediğini öğrenme.",
          "Kişisel verileriniz işlenmişse buna ilişkin bilgi talep etme.",
          "Kişisel verilerinizin işlenme amacını ve bunların amacına uygun kullanılıp kullanılmadığını öğrenme.",
          "Yurt içinde veya yurt dışında kişisel verilerinizin aktarıldığı üçüncü kişileri bilme.",
          "Kişisel verilerinizin eksik veya yanlış işlenmiş olması hâlinde düzeltilmesini isteme.",
          "Kanun'da öngörülen şartların oluşması hâlinde kişisel verilerinizin silinmesini veya yok edilmesini isteme.",
          "Düzeltme, silme veya yok etme işlemlerinin aktarıldığı üçüncü kişilere bildirilmesini isteme.",
          "Münhasıran otomatik sistemler vasıtasıyla analiz sonucu aleyhe bir sonuç ortaya çıkmasına itiraz etme.",
          "Kanuna aykırı işleme nedeniyle zarara uğranması hâlinde zararın giderilmesini talep etme.",
        ],
      },
    ],
  },
  {
    title: "12. Başvuru yöntemi",
    blocks: [
      {
        kind: "p",
        text: `Yukarıda belirtilen haklarınıza ilişkin taleplerinizi ${KVKK_CONTACT_EMAIL} adresine e-posta göndererek iletebilirsiniz. Başvurunuz en geç otuz gün içinde yanıtlanır.`,
      },
    ],
  },
];
