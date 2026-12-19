<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import PitwallGlyph from "@pw/components/PitwallGlyph.vue";
import Spinner from "@pw/components/Spinner.vue";
import Back from "../parts/Back.vue";
import FakeQr from "../parts/FakeQr.vue";
import Lock from "../parts/Lock.vue";
defineProps<{ s: string }>();
</script>
<template>
  <template v-if="s === 'welcome'">
    <div class="center" style="gap:14px;padding-top:30px">
      <span style="color:var(--strong)"><PitwallGlyph :size="58" /></span>
      <div class="ttl" style="font-size:25px;white-space:normal">Pitwall'ı telefonuna bağla</div>
      <p class="p">Telefon, Mac'teki Pitwall'a şifreli bir bağlantıyla bağlanır. Arada Pitwall'ın hiçbir sunucusu yoktur.</p>
    </div>
    <div class="body" style="flex:none;gap:12px">
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <div class="r" data-h="row"><span class="mk mono strong-t">1</span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">Mac'te Pitwall'ı aç ve Ayarlar › Telefon'a gir.</span></span></div>
          <div class="r" data-h="row"><span class="mk mono strong-t">2</span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">Telefon ekle'ye bas ve ekrandaki kodu okut.</span></span></div>
          <div class="r" data-h="row"><span class="mk mono strong-t">3</span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">İki ekranda çıkan sayıyı karşılaştır ve onayı Mac'te ver.</span></span></div>
        </div>
      </section>
      <button type="button" class="big wide" data-h="btn" data-primary data-cut="6"><Icon name="eye" :size="18" />QR kodunu okut</button>
      <p class="hint" style="text-align:center;padding:0 10px 18px">Telefonda yalnız eşleşmenin anahtarı ve Mac'in son adresi saklanır. Projeler, kod ve ajanların sözleri ekranda kalır, uygulama kapanınca silinir.</p>
    </div>
  </template>

  <template v-else-if="s === 'scan'">
    <Back title="QR kodunu okut" />
    <div style="position:relative;flex:1;margin:0 14px;overflow:hidden;border-radius:4px;background:radial-gradient(120% 70% at 50% 40%,#2a3140 0%,#151a23 45%,#07090c 100%)">
      <div style="position:absolute;left:50%;top:44%;transform:translate(-50%,-50%) perspective(600px) rotateX(8deg) rotateZ(-3deg);padding:22px 26px;background:#1d222c;border-radius:6px;box-shadow:0 20px 60px rgba(0,0,0,.6);filter:blur(.3px)">
        <FakeQr :size="150" />
      </div>
      <svg width="250" height="250" viewBox="0 0 250 250" style="position:absolute;left:50%;top:44%;transform:translate(-50%,-50%)" fill="none" stroke="#8fd6a8" stroke-width="3" stroke-linecap="square"><path d="M2 40V14L14 2h26M210 2h26l12 12v26M248 210v26l-12 12h-26M40 248H14L2 236v-26"/></svg>
      <div style="position:absolute;left:0;right:0;bottom:14px;text-align:center" class="hint">Kamera görüntüsü telefonda kalır ve hiçbir yere gönderilmez.</div>
    </div>
    <div class="body" style="flex:none;padding-top:12px">
      <section data-h="card" data-cut="6" class="pad">
        <p class="p" style="color:var(--ink)">Mac'te <b class="strong-t">Ayarlar › Telefon › Telefon ekle</b>'yi aç ve kodu çerçeveye getir.</p>
        <p class="p s" style="margin-top:6px">Kod iki dakika geçerlidir ve yalnız bir kez kullanılır.</p>
      </section>
    </div>
  </template>

  <template v-else-if="s === 'verify'">
    <Back title="Eşleşme" sub="MacBook Pro" />
    <div class="center" style="gap:10px">
      <p class="p">Mac'teki sayı bununla aynı mı?</p>
      <div class="mono strong-t" style="font-size:44px;letter-spacing:.12em;font-weight:600">482 913</div>
      <p class="p s" style="max-width:300px">Sayılar aynıysa Mac'te Eşleştir'e bas. Farklıysa araya biri girmeye çalışıyor olabilir, eşleşmeyi iptal et.</p>
    </div>
    <div class="body" style="flex:none">
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <div class="r" data-h="row"><span class="mk"><Spinner :size="15" /></span><span class="tx"><span class="nm" style="font-size:14px">Onay Mac'te bekleniyor</span><span class="ln">Pitwall 1.43.0 · yerel ağ</span></span></div>
          <div class="r" data-h="row"><span class="mk run-t"><Lock /></span><span class="tx"><span class="nm" style="font-size:14px">Bağlantı şifreli</span><span class="ln mono">Mac anahtarı 7F3A 91C2 0B4E D615</span></span></div>
        </div>
      </section>
      <button type="button" class="big wide" data-h="btn" data-tone="bad" data-cut="6" style="margin-bottom:18px">Sayılar farklı, iptal et</button>
    </div>
  </template>

  <template v-else-if="s === 'paired'">
    <div class="center" style="flex:none;padding:36px 28px 18px;gap:10px">
      <span data-h="card" data-tone="run" data-cut="8" style="width:58px;height:58px;display:flex;align-items:center;justify-content:center" class="run-t"><Icon name="check" :size="28" /></span>
      <div class="ttl" style="font-size:24px">Eşleşti</div>
      <p class="p">Bu telefon artık MacBook Pro'daki Pitwall'ı görür ve yönetir.</p>
    </div>
    <div class="body">
      <section data-h="card" data-cut="6" class="pad">
        <dl class="kv" style="margin:0">
          <dt>Mac</dt><dd>MacBook Pro</dd>
          <dt>Yetki</dt><dd class="strong-t">Yönetir</dd>
          <dt>Yollar</dt><dd>Yerel ağ, Tailscale</dd>
          <dt>Mac anahtarı</dt><dd class="mono">7F3A 91C2 0B4E D615</dd>
        </dl>
      </section>
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <label class="r" data-h="row"><span class="mk"><Icon name="shield" :size="17" /></span><span class="tx"><span class="nm" style="font-size:14px">Parmak iziyle kilitle</span><span class="ln" style="white-space:normal">Yönetir yetkisinde bu kilit zorunludur.</span></span><input type="checkbox" role="switch" data-h="switch" checked /></label>
          <div class="r" data-h="row"><span class="mk"><Icon name="bell" :size="17" /></span><span class="tx"><span class="nm" style="font-size:14px">Bildirimler</span><span class="ln" style="white-space:normal">İzin, soru ve kırmızı CI telefona gelsin.</span></span><button type="button" data-h="btn" data-cut="5" style="height:34px">İzin ver</button></div>
        </div>
      </section>
      <div class="sp"></div>
      <button type="button" class="big wide" data-h="btn" data-primary data-cut="6" style="margin-bottom:18px">Başla</button>
    </div>
  </template>

  <template v-else-if="s === 'pairfail'">
    <Back title="Eşleşme yapılmadı" />
    <div class="body">
      <section data-h="card" data-tone="bad" data-cut="6" class="pad col" style="gap:8px">
        <div style="display:flex;gap:10px;align-items:center" class="bad-t"><Icon name="close" :size="20" /><span class="h2 bad-t">Mac'te Reddet'e basıldı</span></div>
        <p class="p" style="color:var(--ink)">Sayılar tutmadığı için eşleşme yapılmadı. Telefon hiçbir anahtar saklamadı, Mac de bu telefonu listesine almadı.</p>
      </section>
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <div class="r" data-h="row"><span class="mk faint-t"><Icon name="clock" :size="16" /></span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">Kod iki dakika sonra yanar. Süresi dolan kod okutulursa Mac onu tanımaz.</span></span></div>
          <div class="r" data-h="row"><span class="mk faint-t"><Icon name="shield" :size="16" /></span><span class="tx"><span class="ln" style="white-space:normal;color:var(--ink)">Sayılar tutmuyorsa arada başka bir cihaz olabilir. Bu durumda başka bir ağdan dene.</span></span></div>
        </div>
      </section>
      <div class="sp"></div>
      <div class="col" style="margin-bottom:18px"><button type="button" class="big wide" data-h="btn" data-primary data-cut="6"><Icon name="eye" :size="18" />Yeni kodu okut</button></div>
    </div>
  </template>

  <template v-else-if="s === 'nolock'">
    <Back title="Ekran kilidi gerekiyor" />
    <div class="center" style="flex:none;padding:30px 28px 18px"><span class="warn-t"><Icon name="lock" :size="40" /></span><p class="p">Yönetir yetkisi her eylemde parmak izi, yüz ya da ekran kilidi ister. Bu telefonda ekran kilidi kurulu değildir.</p></div>
    <div class="body">
      <section data-h="card" data-cut="6" class="pad col" style="gap:6px">
        <dl class="kv" style="margin:0"><dt>Mac'in verdiği yetki</dt><dd>Yönetir</dd><dt>Bu telefonda</dt><dd class="warn-t">Kilit yok</dd></dl>
      </section>
      <p class="p s" style="padding:0 4px">Kilit kurulunca eşleşme kendiliğinden tamamlanır. İstersen bu telefonu şimdilik Bakar yetkisiyle eşleştirebilirsin.</p>
      <div class="sp"></div>
      <div class="col" style="margin-bottom:18px"><button type="button" class="big wide" data-h="btn" data-primary data-cut="6">Android ayarlarını aç</button><button type="button" class="big wide" data-h="btn" data-cut="6">Bakar olarak eşleştir</button></div>
    </div>
  </template>
</template>
