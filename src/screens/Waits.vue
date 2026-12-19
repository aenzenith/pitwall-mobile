<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import ChatIcon from "@pw/window/chat/ChatIcon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Back from "../parts/Back.vue";
import Lock from "../parts/Lock.vue";
import Projects from "./Projects.vue";
defineProps<{ s: string }>();
</script>
<template>
  <template v-if="s === 'permission' || s === 'stale' || s === 'bakar'">
    <Back title="kuzey-api" sub="Claude · terminal sekmesi">
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px" aria-label="Mac'te aç"><Icon name="window" :size="18" /></button>
    </Back>
    <div class="body">
      <section v-if="s === 'stale'" data-h="card" data-tone="bad" data-cut="6" class="pad" style="display:flex;gap:10px">
        <span class="bad-t" style="margin-top:2px"><Icon name="info" :size="17" /></span>
        <div><div class="strong-t" style="font-weight:600">Diyalog değişti, hiçbir şey yazılmadı.</div><p class="p s" style="margin-top:3px">Sen cevap verirken Claude başka bir şey sordu ya da diyalog Mac'te cevaplandı. Güncel hali aşağıdadır.</p></div>
      </section>
      <section data-h="card" data-tone="claude" data-cut="6" class="pad col" style="gap:10px">
        <div style="display:flex;align-items:center;gap:9px"><AgentMark agent="claude" :size="16" /><span class="strong-t" style="font-weight:600;font-size:15.5px;flex:1">{{ s === 'stale' ? 'Dosya yazmak istiyor' : 'İzin istiyor' }}</span><span class="mt faint-t" style="font-size:12.5px">{{ s === 'stale' ? 'şimdi' : '2 dk' }}</span></div>
        <div class="lbl" style="padding:2px 0 0"><span lang="en">{{ s === 'stale' ? 'Write' : 'Bash' }}</span></div>
        <div class="scr" data-h="screen">{{ s === 'stale' ? 'app/Services/FaturaKdv.php' : 'php artisan test --filter=FaturaKdvTest' }}</div>
        <p class="p s" style="color:var(--soft)">{{ s === 'stale' ? 'KDV hesabını ayrı bir servise taşıyor.' : 'KDV hesaplamasını doğrulamak için fatura testlerini çalıştırmak istiyor.' }}</p>
        <div class="enc"><Lock /><span>Mac'ten uçtan uca şifreli geldi. Telefonda saklanmaz, ekrandan çıkınca silinir.</span></div>
      </section>
      <div class="sp"></div>
      <template v-if="s === 'bakar'">
        <section data-h="card" data-cut="6" class="pad" style="display:flex;gap:10px;margin-bottom:14px">
          <span class="faint-t" style="margin-top:2px"><Icon name="eye" :size="17" /></span>
          <p class="p s" style="color:var(--ink)">Bu telefonun yetkisi Bakar'dır. İzni Mac'ten verirsin. Telefondan cevap vermek için yetkiyi Mac'te Yanıtlar ya da Yönetir yaparsın.</p>
        </section>
      </template>
      <template v-else>
      <div class="col">
        <button type="button" class="big wide" data-h="btn" data-primary data-tone="claude" data-cut="6"><Icon name="shield" :size="17" />Bir kez izin ver</button>
        <div class="row2"><button type="button" class="big" data-h="btn" data-cut="6">Reddet</button><button type="button" class="big" data-h="btn" data-cut="6"><Icon name="pencil" :size="15" />Reddet ve yaz</button></div>
      </div>
      <p class="hint" style="padding:2px 4px 14px">Onay parmak izi ister. "Bir daha sorma" telefonun düğmelerinde yoktur ve diyalog açıkken sekmeye tuş yazılmaz. Mac, tuşa basmadan önce diyaloğun hâlâ aynı olduğuna bakar.</p>
      </template>
    </div>
  </template>

  <template v-else-if="s === 'question'">
    <Back title="fatura-servis" sub="Codex · sohbet" />
    <div class="body">
      <section data-h="card" data-tone="codex" data-cut="6" class="pad col" style="gap:8px">
        <div style="display:flex;align-items:center;gap:9px"><AgentMark agent="codex" :size="16" /><span class="strong-t" style="font-weight:600;font-size:15.5px;flex:1">Soru soruyor</span><span class="faint-t" style="font-size:12.5px">6 dk</span></div>
        <p class="p" style="color:var(--ink);font-size:15px">Fatura numaraları her yılın başında sıfırlansın mı?</p>
        <div data-h="list" style="margin:2px -6px 0">
          <div class="opt" data-h="row"><span data-h="check"></span>Evet, her yıl 1'den başlasın</div>
          <div class="opt" data-h="row" data-sel="1"><span data-h="check" aria-checked="true"></span>Hayır, kesintisiz artsın</div>
          <div class="opt" data-h="row"><span data-h="check"></span>Yıl öneki eklensin (2026-0001)</div>
        </div>
        <label data-h="field" class="fld" data-cut="5"><input placeholder="Başka bir cevap yaz…" /></label>
      </section>
      <div class="enc" style="padding:0 4px"><Lock /><span>Soru ve cevabın yalnız telefonla Mac arasında, şifreli gider.</span></div>
      <div class="sp"></div>
      <button type="button" class="big wide" data-h="btn" data-primary data-tone="codex" data-cut="6" style="margin-bottom:16px"><Icon name="send" :size="16" />Cevabı gönder</button>
    </div>
  </template>

  <template v-else-if="s === 'finished'">
    <Back title="mobil-panel" sub="Claude · 11 dk önce bitti">
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px" aria-label="Mac'te aç"><Icon name="window" :size="18" /></button>
    </Back>
    <div class="body">
      <div class="lbl"><span>Son sözü</span><b>Kart: Giriş ekranı kayması</b></div>
      <section data-h="card" data-cut="6" class="pad md">
        <p>Giriş ekranındaki kayma düzeltildi. Klavye açılınca form artık yerinde kalıyor ve <b>3 dosya</b> değişti. Testlerin hepsi geçti.</p>
        <p>Çıkış düğmesi için iki yol var:</p>
        <ul><li>Üst çubukta simge olarak dursun.</li><li>Profil menüsünün en altına taşınsın.</li></ul>
        <p style="margin:0">Hangisini istersin?</p>
      </section>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div class="r" data-h="row" style="min-height:44px"><span class="mk faint-t"><Icon name="diff" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">Değişen dosyalar</span><span class="ln mono">LoginForm.vue, useKeyboard.ts, +1</span></span><span class="mt">3</span></div>
      </section>
      <div class="sp"></div>
      <label data-h="field" class="fld area" data-cut="5"><textarea>İkinci yolla devam et, menüde kırmızı yazıyla dursun.</textarea></label>
      <div class="row2" style="margin-bottom:14px">
        <button type="button" class="big" data-h="btn" data-cut="6" style="flex:none;width:52px;padding:0!important" aria-label="Sesle yaz"><ChatIcon name="mic" :size="18" /></button>
        <button type="button" class="big" data-h="btn" data-cut="6">Gördüm</button>
        <button type="button" class="big" data-h="btn" data-primary data-tone="claude" data-cut="6"><Icon name="send" :size="16" />Yanıtla</button>
      </div>
    </div>
  </template>

  <template v-else-if="s === 'confirm'">
    <Projects s="project" />
        <Teleport to="#ov">
        <div class="bsheet" data-hroot="dialog" data-modal data-h="pane" data-cut="10">
      <div class="grab"></div>
      <p class="h2">kuzey-api sunucusu durdurulsun mu?</p>
      <p class="p">Sunucu durunca açık istekler kesilir. Sunucuyla başlayan queue:work ve vite de durur.</p>
      <div class="enc faint-t" style="color:var(--faint)"><Icon name="info" :size="14" /><span>Bu eylem Mac'te bir bildirim bırakır ve günün listesine yazılır.</span></div>
      <button type="button" class="big wide" data-h="btn" data-primary data-tone="bad" data-cut="6"><Icon name="shield" :size="17" />Parmak iziyle durdur</button>
      <button type="button" class="big wide" data-h="btn" data-cut="6">Vazgeç</button>
    </div>
        </Teleport>
  </template>
</template>
