<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import PitwallGlyph from "@pw/components/PitwallGlyph.vue";
import FakeQr from "../parts/FakeQr.vue";
import AgentMark from "@pw/components/AgentMark.vue";
defineProps<{ s: string }>();
const RAIL = ["Genel", "Görünüm", "Projeler", "Bildirimler", "Telefon", "Terminal", "Ajanlar", "Claude", "Entegrasyonlar", "Asistan"];
const PROJ = [["kuzey-api", "run"], ["fatura-servis", "run"], ["stok-takip", "run"], ["mobil-panel", "bad"], ["admin-panel", "off"], ["odeme-gecidi", "off"], ["pazarlama-sitesi", "off"]];
const MTABS = [{ n: "KDV düzeltmesi", a: 1, on: 1, ph: "r" }, { n: "Para paketi", a: 1 }, { n: "Fatura listesi", a: 1 }, { n: "zsh", ph: "w" }];
const B = "─".repeat(108);
const MLINES: [string, string][][] = [
  [["td", "> "], ["", "Fatura KDV testleri düşüyor, bak ve düzelt."]], [],
  [["tg", "● "], ["tw", "Bash"], ["", "(php artisan test --filter=FaturaKdvTest)"]],
  [["td", "  ⎿  "], ["tfail", " FAIL "], ["", " Tests\\Feature\\FaturaKdvTest"]],
  [["", "     "], ["tr", "✗"], ["", " kdv oranı boş gelince varsayılan oran kullanılır"]], [],
  [["tw", "● "], ["", "Hata FaturaKdv.php'nin 58. satırında: kdv_orani alanı boş gelince dizide o anahtar yok. Varsayılan oranı"]],
  [["", "  config/fatura.php'den okuyacağım."]], [],
  [["tg", "● "], ["tw", "Update"], ["", "(app/Services/FaturaKdv.php)"]],
  [["td", "  ⎿  "], ["", "Updated app/Services/FaturaKdv.php with "], ["tg", "3 additions"], ["", " and "], ["tr", "1 removal"]], [],
  [["tg", "● "], ["tw", "Bash"], ["", "(php artisan test --filter=FaturaKdvTest)"]],
  [["td", "  ⎿  "], ["", "Tests:  "], ["tg", "12 passed"], ["", " (0.79s)"]], [],
  [["tw", "● "], ["", "Testlerin hepsi geçti. Değişiklik tek dosyada; config'te oran yoksa %20 kullanılıyor."]], [],
  [["td", "╭" + B + "╮"]], [["td", "│ "], ["", "> "], ["cur", " "], ["", " ".repeat(104)], ["td", "│"]], [["td", "╰" + B + "╯"]],
  [["td", "  ? for shortcuts"]],
];
const ACTS = [
  ["İzinlere bir kez izin ver", true], ["Sorulara cevap ver", true], ["Biten oturuma yanıt yaz", true], ["Kartları Bitti'ye al", true],
  ["Sunucuyu başlat ve durdur", true], ["Kaydedilmiş komut çalıştır", true], ["Kart ekle ve ajana ver", true], ["Turu duraklat ve çalıştır", true], ["Delta ile konuş", true], ["Sesle yaz (Mac'teki whisper)", true], ["Kilit ekranında proje adı", false],
] as const;
</script>
<template>
  <div v-if="s === 'mac-term'" class="mac" data-hroot="page" style="position:absolute;inset:0;display:grid;grid-template-columns:200px 1fr;gap:10px;padding:12px;font-size:13px">
    <nav data-h="sheet" data-bend="left" data-cut="4 14 4 14" style="padding:12px 8px;display:flex;flex-direction:column;gap:2px">
      <div class="lbl" style="padding:2px 10px 10px"><span>Projeler</span></div>
      <div v-for="r in PROJ" :key="r[0]" data-h="row" :data-sel="r[0] === 'kuzey-api' ? '1' : undefined" style="height:34px;padding:0 10px;gap:8px;display:flex;align-items:center" :style="r[0] === 'kuzey-api' ? 'color:var(--strong)' : 'color:var(--muted)'"><span data-h="dot" :data-tone="r[1]"></span><span style="flex:1">{{ r[0] }}</span><span v-if="r[0] === 'kuzey-api'" class="warn-t" style="display:flex"><Icon name="phone" :size="13" /></span></div>
      <div style="height:1px;background:rgba(255,255,255,.08);margin:8px 10px"></div>
      <div data-h="row" style="height:34px;padding:0 10px;gap:8px;display:flex;align-items:center;color:var(--muted)"><Icon name="folder" :size="14" />Projeler klasörü</div>
    </nav>
    <section data-h="sheet" data-bend="right" data-cut="14 4 14 4" style="padding:10px 12px;display:flex;flex-direction:column;gap:8px;overflow:hidden">
      <div style="display:flex;gap:6px;align-items:center">
        <div v-for="tb in MTABS" :key="tb.n" data-h="row" :data-sel="tb.on ? '1' : undefined" style="height:32px;padding:0 12px;gap:7px;display:flex;align-items:center;font-size:12.5px" :style="tb.on ? 'color:var(--strong)' : 'color:var(--muted)'">
          <AgentMark v-if="tb.a" agent="claude" :size="12" /><Icon v-else name="terminal" :size="13" />{{ tb.n }}<span v-if="tb.ph" :class="tb.ph === 'w' ? 'warn-t' : 'faint-t'" style="display:flex"><Icon name="phone" :size="12" /></span>
        </div>
        <span style="flex:1"></span>
        <button type="button" data-h="btn" data-quiet data-cut="4" style="width:30px;height:30px"><Icon name="plus" :size="14" /></button>
      </div>
      <div style="display:flex;align-items:center;gap:10px;padding:2px 4px">
        <AgentMark agent="claude" :size="13" /><span style="color:var(--strong);font-weight:600">KDV düzeltmesi</span><span style="color:var(--faint)">Claude · Opus · boşta</span>
        <span style="flex:1"></span>
        <span class="chip warn" data-h="card" data-tone="warn" data-cut="4"><Icon name="phone" :size="13" />Pixel 9 izliyor</span>
        <button type="button" data-h="btn" data-cut="4" style="height:28px">Telefonu çıkar</button>
      </div>
      <div class="scr term" data-h="screen" style="flex:1;font-size:12px"><div v-for="(l, i) in MLINES" :key="i"><span v-for="(g, j) in l" :key="j" :class="g[0]">{{ g[1] }}</span>&#8203;</div></div>
    </section>
  </div>
  <div v-else class="mac" data-hroot="page" style="position:absolute;inset:0;display:grid;grid-template-columns:200px 1fr;gap:10px;padding:12px">
    <nav data-h="sheet" data-bend="left" data-cut="4 14 4 14" style="padding:12px 8px;display:flex;flex-direction:column;gap:2px">
      <div style="display:flex;align-items:center;gap:8px;padding:4px 10px 12px;color:var(--strong);font-weight:600"><PitwallGlyph :size="16" />Ayarlar</div>
      <div v-for="r in RAIL" :key="r" data-h="row" :data-sel="r === 'Telefon' ? '1' : undefined" :class="{ on: r === 'Telefon' }" style="height:30px;padding:0 10px;font-size:13px" :style="r === 'Telefon' ? 'color:var(--strong)' : 'color:var(--muted)'">{{ r }}</div>
    </nav>
    <section data-h="sheet" data-bend="right" data-cut="14 4 14 4" style="padding:20px 24px;display:flex;flex-direction:column;gap:12px;font-size:13px;overflow:hidden">
      <div style="display:flex;align-items:center;gap:12px"><div style="flex:1"><div style="font:600 18px 'Geist Variable';color:var(--strong)">Telefon kapısı</div><div style="color:var(--muted);margin-top:2px">Eşleşen telefonlar Pitwall'ı uçtan uca şifreli bir bağlantıyla görür ve yönetir. Kapı açılana kadar hiçbir port dinlenmez.</div></div><input type="checkbox" role="switch" data-h="switch" checked /></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div data-h="card" data-cut="6" style="padding:12px 14px;display:flex;flex-direction:column;gap:8px">
          <div class="lbl" style="padding:0"><span>Yollar</span></div>
          <label data-h="row" style="gap:10px;min-height:34px"><span data-h="dot" data-tone="run"></span><span style="flex:1"><span style="color:var(--ink)">Yerel ağ</span><br><span class="mono" style="color:var(--faint);font-size:11.5px">Wi-Fi · 192.168.1.24 · 51843</span></span><input type="checkbox" role="switch" data-h="switch" checked /></label>
          <label data-h="row" style="gap:10px;min-height:34px"><span data-h="dot" data-tone="run"></span><span style="flex:1"><span style="color:var(--ink)">Tailscale</span><br><span class="mono" style="color:var(--faint);font-size:11.5px">100.101.7.12 · macbook-pro</span></span><input type="checkbox" role="switch" data-h="switch" checked /></label>
          <label data-h="row" style="gap:10px;min-height:34px"><span style="width:8px"></span><span style="flex:1"><span style="color:var(--ink)">Bonjour ile bulunsun</span><br><span style="color:var(--faint);font-size:11.5px">Adı rastgeledir, Mac'in adını söylemez.</span></span><input type="checkbox" role="switch" data-h="switch" checked /></label>
        </div>
        <div data-h="card" data-cut="6" style="padding:12px 14px;display:flex;flex-direction:column;gap:8px">
          <div class="lbl" style="padding:0"><span>Mac</span></div>
          <div style="display:flex;align-items:center;gap:10px;min-height:34px"><span style="flex:1;color:var(--ink)">Uyanık tut</span><span data-h="seg" data-cut="4"><button type="button">Hayır</button><button type="button" class="on" aria-pressed="true">Prizdeyken</button><button type="button">Her zaman</button></span></div>
          <div style="color:var(--faint);font-size:11.5px;margin-top:-4px">Mac uyurken telefon hiçbir yoldan ulaşamaz.</div>
          <div style="display:flex;align-items:center;gap:10px;min-height:34px"><span style="flex:1;color:var(--ink)">Anahtar</span><span class="mono" style="color:var(--soft);font-size:12px">7F3A 91C2 0B4E D615</span></div>
          <div style="display:flex;justify-content:flex-end"><button type="button" data-h="btn" data-cut="4" style="height:28px">Anahtarı yenile…</button></div>
        </div>
      </div>
      <div style="display:flex;align-items:center"><div class="lbl" style="padding:0;flex:1"><span>Telefonlar</span></div><button type="button" data-h="btn" data-primary data-cut="5" style="height:30px"><Icon name="plus" :size="14" />Telefon ekle</button></div>
      <div data-h="card" data-cut="6" style="padding:12px 14px;display:grid;grid-template-columns:1fr 1.25fr;gap:16px">
        <div style="display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;align-items:center;gap:10px"><span data-h="dot" data-tone="run" data-pulse></span><div style="flex:1"><div style="color:var(--strong);font-weight:600">Pixel 9</div><div style="color:var(--faint);font-size:11.5px">Şimdi bağlı · Tailscale · 4 gün önce eşleşti</div></div></div>
          <div style="color:var(--muted);font-size:12px">Yetki</div>
          <span data-h="seg" data-cut="4" style="display:flex;width:100%"><button type="button" style="flex:1;justify-content:center">Bakar</button><button type="button" style="flex:1;justify-content:center">Yanıtlar</button><button type="button" class="on" aria-pressed="true" style="flex:1;justify-content:center">Yönetir</button></span>
          <div style="display:flex;align-items:center;gap:10px"><span style="color:var(--muted);font-size:12px;flex:1">Terminal</span><label style="display:flex;gap:6px;align-items:center;font-size:12px;color:var(--soft)"><span data-h="check" aria-checked="true"></span>Kabuk sekmeleri de</label></div>
          <span data-h="seg" data-cut="4" style="display:flex;width:100%"><button type="button" style="flex:1;justify-content:center">Kapalı</button><button type="button" style="flex:1;justify-content:center">İzler</button><button type="button" class="on" aria-pressed="true" style="flex:1;justify-content:center">Yazar</button></span>
          <div style="color:var(--faint);font-size:11.5px">Telefondan yapılan her eylem ve açılan her yazma bu Mac'te bir bildirim bırakır.</div>
          <div style="display:flex;gap:8px;margin-top:auto"><button type="button" data-h="btn" data-cut="4" style="height:28px">Bugün yaptıkları</button><button type="button" data-h="btn" data-tone="bad" data-cut="4" style="height:28px">Eşleşmeyi kaldır</button></div>
        </div>
        <div data-h="list" style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
          <label v-for="([a, on]) in ACTS" :key="a" data-h="row" style="gap:8px;min-height:28px;font-size:12.5px;color:var(--soft)"><span data-h="check" :aria-checked="on ? 'true' : 'false'"></span>{{ a }}</label>
        </div>
      </div>
      <div data-h="list">
        <div data-h="row" style="gap:10px;min-height:38px;padding:0 14px"><span data-h="dot" data-tone="idle"></span><span style="flex:1"><span style="color:var(--ink)">Galaxy Tab</span> <span style="color:var(--faint);font-size:11.5px">· Bakar · 3 gün önce bağlandı</span></span><Icon name="chevron" :size="14" /></div>
      </div>
    </section>
    <template v-if="s === 'mac-pair'">
      <Teleport to="#ov">
      <div data-hroot="dialog" data-modal data-h="pane" data-cut="12" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:600px;z-index:4;padding:22px 24px;display:flex;flex-direction:column;gap:14px;font-size:13px">
        <div style="font:600 17px 'Geist Variable';color:var(--strong)">Telefon ekle</div>
        <div style="display:grid;grid-template-columns:auto 1fr;gap:20px;align-items:center">
          <FakeQr :size="190" />
          <div style="display:flex;flex-direction:column;gap:10px">
            <div style="color:var(--ink)">Telefondaki Pitwall uygulamasıyla bu kodu okut.</div>
            <div style="color:var(--faint);font-size:12px">Kod tek kullanımlıktır ve 1:48 sonra yanar. Kod, bu Mac'in anahtarını ve bir kerelik bir sırrı taşır.</div>
            <div data-h="card" data-tone="warn" data-cut="6" style="padding:12px 14px;display:flex;flex-direction:column;gap:6px">
              <div style="color:var(--ink)">“Pixel 9” eşleşmek istiyor. Telefondaki sayı bununla aynı mı?</div>
              <div class="mono" style="font-size:26px;letter-spacing:.12em;color:var(--strong);font-weight:600">482 913</div>
            </div>
            <div style="display:flex;align-items:center;gap:10px"><span style="color:var(--muted)">Yetki</span><span data-h="seg" data-cut="4"><button type="button">Bakar</button><button type="button">Yanıtlar</button><button type="button" class="on" aria-pressed="true">Yönetir</button></span></div>
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" data-h="btn" data-cut="5" style="height:32px">Reddet</button><button type="button" data-h="btn" data-primary data-cut="5" style="height:32px">Aynı, eşleştir</button></div>
      </div>
      </Teleport>
    </template>
  </div>
</template>
