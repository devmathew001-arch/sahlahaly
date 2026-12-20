/* =========================================================================
   Sahlahaly Menu — social brand marks
   The logos are the official brand glyphs (single-path), each on its own
   app-icon shape, so a row always reads as that network. Shared by the tap
   page and the owner screen.
   ========================================================================= */

export const BRAND = {
  instagram: { ar: 'إنستجرام', en: 'Instagram', placeholder: 'elnakhla', icon: '<svg viewBox="0 0 24 24"><defs><linearGradient id="igg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#fdc468"/><stop offset=".5" stop-color="#df4996"/><stop offset="1" stop-color="#5b4ee5"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="6" fill="url(#igg)"/><circle cx="12" cy="12" r="4.3" fill="none" stroke="#fff" stroke-width="1.9"/><circle cx="17.2" cy="6.8" r="1.25" fill="#fff"/></svg>' },
  facebook:  { ar: 'فيسبوك',  en: 'Facebook',  placeholder: 'elnakhla', icon: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#1877F2"/><path d="M13.6 20v-6.2h2.1l.35-2.5h-2.45V9.7c0-.72.24-1.2 1.28-1.2h1.27V6.26c-.6-.08-1.3-.14-2-.14-1.98 0-3.3 1.2-3.3 3.4v1.78H8.7v2.5h2.15V20z" fill="#fff"/></svg>' },
  tiktok:    { ar: 'تيك توك', en: 'TikTok',    placeholder: 'elnakhla', icon: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#111"/><path d="M15.6 6.2h-1.9v8.3a2 2 0 1 1-1.6-1.96V10.6a4 4 0 1 0 3.6 3.98V9.2a4.2 4.2 0 0 0 2.5.82V8.1a2.3 2.3 0 0 1-2.6-1.9z" fill="#fff"/></svg>' },
  snapchat:  { ar: 'سناب شات', en: 'Snapchat', placeholder: 'elnakhla', icon: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#FFFC00"/><g transform="translate(4.6,4.6) scale(.617)"><path d="M12.206.793c.99 0 4.347.276 5.93 3.821.529 1.193.403 3.219.299 4.847l-.003.06c-.012.18-.022.345-.03.51.075.045.203.09.401.09.3-.016.659-.12 1.033-.301.165-.088.344-.104.464-.104.182 0 .359.029.509.09.45.149.734.479.734.838.015.449-.39.839-1.213 1.168-.089.029-.209.075-.344.119-.45.135-1.139.36-1.333.81-.09.224-.061.524.12.868l.015.015c.06.136 1.526 3.475 4.791 4.014.255.044.435.27.42.509 0 .075-.015.149-.045.225-.24.569-1.273.988-3.146 1.271-.059.091-.12.375-.164.57-.029.179-.074.36-.134.553-.076.271-.27.405-.555.405h-.03c-.135 0-.313-.031-.538-.074-.36-.075-.765-.135-1.273-.135-.3 0-.599.015-.913.074-.6.104-1.123.464-1.723.884-.853.599-1.826 1.288-3.294 1.288-.06 0-.119-.015-.18-.015h-.149c-1.468 0-2.427-.675-3.279-1.288-.599-.42-1.107-.779-1.707-.884-.314-.045-.629-.074-.928-.074-.54 0-.958.089-1.272.149-.211.043-.391.074-.54.074-.374 0-.523-.224-.583-.42-.061-.192-.09-.389-.135-.567-.046-.181-.105-.494-.166-.57-1.918-.222-2.95-.642-3.189-1.226-.031-.063-.052-.15-.055-.225-.015-.243.165-.465.42-.509 3.264-.54 4.73-3.879 4.791-4.02l.016-.029c.18-.345.224-.645.119-.869-.195-.434-.884-.658-1.332-.809-.121-.029-.24-.074-.346-.119-1.107-.435-1.257-.93-1.197-1.273.09-.479.674-.793 1.168-.793.146 0 .27.029.383.074.42.194.789.3 1.104.3.234 0 .384-.06.465-.105l-.046-.569c-.098-1.626-.225-3.651.307-4.837C7.392 1.077 10.739.807 11.727.807l.419-.015h.06z" fill="#111"/></g></svg>' },
  telegram:  { ar: 'تيليجرام', en: 'Telegram',  placeholder: 'elnakhla', icon: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#26A5E4"/><g transform="translate(4.4,4.4) scale(.633)"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" fill="#fff"/></g></svg>' },
  youtube:   { ar: 'يوتيوب',  en: 'YouTube',   placeholder: '@elnakhla', icon: '<svg viewBox="0 0 24 24"><rect x="2" y="4.6" width="20" height="14.8" rx="4.6" fill="#FF0000"/><path d="M10.2 8.7 16.2 12l-6 3.3z" fill="#fff"/></svg>' },
  whatsapp:  { ar: 'واتساب',  en: 'WhatsApp',  placeholder: '201001234567', icon: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#25D366"/><g transform="translate(4.6,4.6) scale(.617)"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" fill="#fff"/></g></svg>' },
  link:      { ar: 'لينك تاني', en: 'Another link', placeholder: 'https://', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="#5b6472" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.6 2.6 15.4 0 18-2.6-2.6-2.6-15.4 0-18z"/></svg>' },
  x:         { ar: 'إكس',     en: 'X',         placeholder: 'elnakhla', icon: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#0f1419"/><g transform="translate(5.6,5.6) scale(.533)"><path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" fill="#fff"/></g></svg>' }
};

export const SOCIAL_ORDER = ['instagram', 'facebook', 'tiktok', 'whatsapp', 'snapchat', 'telegram', 'youtube', 'x', 'link'];

/* the handle the owner typed, or a full link if they pasted one */
export function socialURL(kind, value) {
  const v = String(value || '').trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  const h = v.replace(/^@/, '');
  switch (kind) {
    case 'instagram': return 'https://instagram.com/' + h;
    case 'facebook': return 'https://facebook.com/' + h;
    case 'tiktok': return 'https://tiktok.com/@' + h;
    case 'snapchat': return 'https://snapchat.com/add/' + h;
    case 'youtube': return 'https://youtube.com/@' + h;
    case 'whatsapp': return 'https://wa.me/' + String(v).replace(/[^\d]/g, '');
    case 'telegram': return 'https://t.me/' + h;
    case 'x': return 'https://x.com/' + h;
    case 'link': return /^https?:\/\//i.test(v) ? v : 'https://' + v;
    default: return h;
  }
}

/* every social the owner filled in: the restaurant's own columns first,
   then anything extra kept in settings.tap.socials */
export function socialList(rest, extra) {
  const out = [];
  SOCIAL_ORDER.forEach((kind) => {
    const value = ((rest && rest[kind]) || (extra && extra[kind]) || '').toString().trim();
    if (!value) return;
    const url = socialURL(kind, value);
    if (url) out.push({ kind, value, url });
  });
  return out;
}
