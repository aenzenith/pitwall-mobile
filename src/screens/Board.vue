<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Nav from "../parts/Nav.vue";
import Back from "../parts/Back.vue";
import Lock from "../parts/Lock.vue";
defineProps<{ s: string }>();
</script>
<template>
  <template v-if="s === 'board' || s === 'cardnew' || s === 'give'">
    <div class="top">
      <div class="grow"><div class="ttl">Pano</div></div>
      <button type="button" data-h="field" data-cut="5" style="height:38px;gap:8px;color:var(--strong);font-size:14px"><span data-h="dot" data-tone="run"></span>kuzey-api<Icon name="chevron-down" :size="15" /></button>
    </div>
    <div class="body" style="gap:10px">
      <span data-h="seg" class="seg-wide" data-cut="5"><button type="button" class="on" aria-pressed="true">Sırada 3</button><button type="button">Ajanda 1</button><button type="button">İnceleme 1</button><button type="button">Bitti</button></span>
      <section data-h="card" data-cut="6" class="pad col" style="gap:7px">
        <div class="strong-t" style="font-weight:600;font-size:15px">Fatura PDF'inde KDV satırı</div>
        <p class="p s">KDV oranı %10 ve %20 olan kalemler ayrı satırda gösterilsin. Toplamın altına KDV dökümü eklensin.</p>
        <div style="display:flex;align-items:center;gap:8px;margin-top:4px"><span class="chip claude" style="height:24px;padding:0 8px" data-h="card" data-tone="claude" data-cut="3"><AgentMark agent="claude" :size="12" />Opus · Plan</span><span class="sp"></span><button type="button" data-h="btn" data-tone="claude" data-primary data-cut="5" style="height:36px">Claude'a ver</button></div>
      </section>
      <section data-h="card" data-cut="6" class="pad col" style="gap:7px">
        <div class="strong-t" style="font-weight:600;font-size:15px">Ödeme formunda 422 hatası</div>
        <p class="p s">Sunucu çıktısından yazıldı: tutar alanı boş gidiyor.</p>
        <div style="display:flex;align-items:center;gap:8px;margin-top:4px"><span class="chip faint-t" style="height:24px;padding:0 8px;color:var(--faint)" data-h="card" data-cut="3"><Icon name="clock" :size="12" />Dolumda verilecek · 16:20</span><span class="sp"></span><button type="button" data-h="btn" data-cut="5" style="height:36px">Ver…</button></div>
      </section>
      <section data-h="card" data-cut="6" class="pad col" style="gap:7px">
        <div class="strong-t" style="font-weight:600;font-size:15px">Müşteri aramasında Türkçe karakter</div>
        <div style="display:flex;align-items:center;gap:8px;margin-top:2px"><span class="chip" style="height:24px;padding:0 8px;color:var(--soft)" data-h="card" data-cut="3">ClickUp · Yapılacak</span><span class="sp"></span><button type="button" data-h="btn" data-cut="5" style="height:36px">Ver…</button></div>
      </section>
    </div>
    <button v-if="s === 'board'" type="button" class="fab" data-h="btn" data-primary data-cut="6"><Icon name="plus" :size="16" />Kart ekle</button>
    <Nav on="board" />

    <template v-if="s === 'cardnew'">
            <Teleport to="#ov">
            <div class="bsheet" data-hroot="dialog" data-modal data-h="pane" data-cut="10" style="top:120px">
        <div class="grab"></div>
        <div style="display:flex;align-items:center"><p class="h2" style="flex:1">Yeni kart</p><span class="faint-t" style="font-size:13px">kuzey-api</span></div>
        <label data-h="field" class="fld" data-cut="5"><input value="Fatura listesine tarih aralığı filtresi" /></label>
        <label data-h="field" class="fld area" data-cut="5" style="min-height:110px"><textarea style="height:92px">Başlangıç ve bitiş tarihi seçilsin, varsayılan bu ay olsun. Seçim adres çubuğunda kalsın ki</textarea></label>
        <section data-h="card" data-tone="claude" data-cut="6" class="pad col" style="gap:8px">
          <div style="display:flex;align-items:center;gap:10px"><span data-h="dot" data-tone="bad" data-pulse></span><span class="strong-t" style="font-weight:600;flex:1">Dinliyorum · 0:07</span><button type="button" data-h="btn" data-cut="5" style="height:34px">Bitir</button></div>
          <div style="display:flex;gap:3px;align-items:center;height:22px"><span v-for="i in 38" :key="i" :style="`width:3px;border-radius:2px;background:var(--claude-text);opacity:.85;height:${4 + Math.round(Math.abs(Math.sin(i * 1.7) * 16 + Math.sin(i * .6) * 4))}px`"></span></div>
          <div class="enc"><Lock /><span>Ses şifreli olarak Mac'e gider ve Mac'teki whisper onu yazıya döker. Ses hiçbir yerde saklanmaz.</span></div>
        </section>
        <label class="r" data-h="row" style="padding:4px 4px;min-height:44px"><span class="tx"><span class="nm" style="font-size:14px">Ekleyince hemen ver</span><span class="ln">Claude · Opus · Normal</span></span><input type="checkbox" role="switch" data-h="switch" /></label>
        <button type="button" class="big wide" data-h="btn" data-primary data-cut="6">Sıraya ekle</button>
      </div>
            </Teleport>
    </template>

    <template v-if="s === 'give'">
            <Teleport to="#ov">
            <div class="bsheet" data-hroot="dialog" data-modal data-h="pane" data-cut="10">
        <div class="grab"></div>
        <p class="h2">Kartı ver</p>
        <p class="p s" style="margin-top:-6px">Fatura PDF'inde KDV satırı</p>
        <div class="lbl" style="padding:2px 0 0"><span>Ajan</span></div>
        <span data-h="seg" class="seg-wide" data-cut="5"><button type="button" class="on" aria-pressed="true"><AgentMark agent="claude" :size="13" />Claude</button><button type="button"><AgentMark agent="codex" :size="13" />Codex</button></span>
        <div class="row2">
          <div class="col" style="gap:6px"><div class="lbl" style="padding:2px 0 0"><span>Model</span></div><button type="button" data-h="field" class="fld" data-cut="5" style="justify-content:space-between;color:var(--ink)">Opus<Icon name="chevron-down" :size="15" /></button></div>
          <div class="col" style="gap:6px"><div class="lbl" style="padding:2px 0 0"><span>Hesap</span></div><button type="button" data-h="field" class="fld" data-cut="5" style="justify-content:space-between;color:var(--ink)">Ana hesap<Icon name="chevron-down" :size="15" /></button></div>
        </div>
        <div class="lbl" style="padding:2px 0 0"><span>Kip</span></div>
        <span data-h="seg" class="seg-wide" data-cut="5"><button type="button">Normal</button><button type="button" class="on" aria-pressed="true">Plan</button><button type="button">Düzenlemeleri kabul</button></span>
        <div class="lbl" style="padding:2px 0 0"><span>Nerede ve ne zaman</span></div>
        <div class="row2">
          <span data-h="seg" class="seg-wide" data-cut="5"><button type="button" class="on" aria-pressed="true">Terminal</button><button type="button">Sohbet</button></span>
          <span data-h="seg" class="seg-wide" data-cut="5"><button type="button" class="on" aria-pressed="true">Şimdi</button><button type="button">Dolumda</button></span>
        </div>
        <button type="button" class="big wide" data-h="btn" data-primary data-tone="claude" data-cut="6" style="margin-top:4px"><Icon name="shield" :size="17" />Claude'a ver</button>
      </div>
            </Teleport>
    </template>
  </template>

  <template v-else-if="s === 'card'">
    <Back title="Kart" sub="kuzey-api · İncelemede">
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px" aria-label="Daha fazla"><Icon name="more" :size="18" /></button>
    </Back>
    <div class="body">
      <section data-h="card" data-tone="warn" data-cut="6" class="pad col" style="gap:8px">
        <div style="display:flex;gap:8px;align-items:center"><span data-h="dot" data-tone="warn"></span><span class="warn-t" style="font-size:12.5px;font-weight:500">İncelemede · 25 dk önce bitti</span></div>
        <div class="strong-t" style="font-weight:600;font-size:17px">Müşteri listesinde sayfalama</div>
        <p class="p s">Liste 50'şer kayıtla gelsin, altta sayfa düğmeleri olsun. Arama yapılınca ilk sayfaya dönülsün.</p>
      </section>
      <div class="lbl"><span>Claude'un son sözü</span></div>
      <section data-h="card" data-cut="6" class="pad md">
        <p>Sayfalama eklendi. Liste artık sunucudan 50'şer kayıt istiyor, arama ilk sayfaya dönüyor.</p>
        <p style="margin:0"><code>MusteriController</code> ve iki bileşen değişti, yeni bir test eklendi.</p>
      </section>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div class="r" data-h="row" style="min-height:44px"><span class="mk faint-t"><Icon name="diff" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">Değişen dosyalar</span><span class="ln mono">MusteriController.php, +3</span></span><span class="mt">4</span></div>
          <div class="r" data-h="row" style="min-height:44px"><span class="mk faint-t"><Icon name="link" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">ClickUp</span><span class="ln">İncelemede olarak yazıldı</span></span></div>
        </div>
      </section>
      <div class="sp"></div>
      <div class="col" style="margin-bottom:14px">
        <button type="button" class="big wide" data-h="btn" data-primary data-tone="run" data-cut="6"><Icon name="check" :size="17" />Bitti'ye al</button>
        <div class="row2"><button type="button" class="big" data-h="btn" data-cut="6"><Icon name="reply" :size="16" />Yanıtla</button><button type="button" class="big" data-h="btn" data-cut="6"><Icon name="restart" :size="15" />Yeniden ver</button></div>
      </div>
    </div>
  </template>
</template>
