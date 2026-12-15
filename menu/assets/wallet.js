/* Sahlahaly Menu — add the loyalty card to Google Wallet */
import { CFG } from './lib.js?v=28';

function cardToken() {
  const m = (location.hash || '').match(/^#\/c\/([^?]+)/);
  return m ? decodeURIComponent(m[1]) : new URLSearchParams(location.search).get('c');
}

const tk = cardToken();
if (tk) {
  const box = document.createElement('div');
  box.className = 'wrap';
  box.style.padding = '0 16px 30px';
  box.innerHTML = `
    <button id="gwBtn" class="btn block" style="margin-top:10px">
      <span style="font-weight:700">G</span> أضف الكارت على Google Wallet
    </button>
    <p id="gwMsg" class="small muted" style="text-align:center;margin-top:8px"></p>`;
  document.body.appendChild(box);

  const btn = box.querySelector('#gwBtn');
  const msg = box.querySelector('#gwMsg');

  btn.onclick = async () => {
    btn.disabled = true;
    msg.textContent = 'بنجهز الكارت…';
    try {
      const r = await fetch(`${CFG.url}/functions/v1/wallet-pass`, {
        method: 'POST',
        headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tk }),
      });
      const j = await r.json();
      if (!j.saveUrl) throw new Error(j.error || 'failed');
      location.href = j.saveUrl;
    } catch (e) {
      msg.textContent = 'مش قادر أجهز كارت جوجل دلوقتي، جرب تاني.';
      btn.disabled = false;
    }
  };
}
