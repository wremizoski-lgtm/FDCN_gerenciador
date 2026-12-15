(() => {
const C = window.CONFIG || {};
const PRONTO = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY);
const uid = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

/* ---------- utilidades ---------- */
window.U = {
  PRONTO, hoje,
  ETAPAS: ["Demolição", "Hidráulica", "Revestimento", "Acabamento", "Concluída"],
  esc: s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
  brl: n => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
  data: d => d ? String(d).slice(0, 10).split("-").reverse().join("/") : "",
  soma: (l, f) => l.reduce((t, x) => t + Number(f(x) || 0), 0),
  link: u => /^https?:\/\//i.test(u || "") ? u : "",
  zap: (tel, msg) => { let n = String(tel || "").replace(/\D/g, ""); if (n.length <= 11) n = "55" + n; return `https://wa.me/${n}?text=${encodeURIComponent(msg)}`; },
  // entende "25.000,00", "25000", "25,000,00" e "R$ 1.250,5"
  dinheiro(t) {
    const s = String(t ?? "").replace(/R\$|\s/g, "");
    if (!/^\d+([.,]\d+)*$/.test(s)) throw Error("Valor inválido. Exemplo: 25.000,00");
    const dec = s.match(/[.,](\d{1,2})$/);
    return Number((dec ? s.slice(0, dec.index) : s).replace(/[.,]/g, "") + (dec ? "." + dec[1] : ""));
  },
  // quantidade: a vírgula é sempre decimal (ex.: 0,375 m³)
  quantidade(t) {
    const n = Number(String(t).trim().replace(",", "."));
    if (!(n > 0)) throw Error("Quantidade inválida. Exemplo: 2,5");
    return n;
  },
  moeda: n => n === null || n === undefined || n === "" ? "" : Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  form: f => Object.fromEntries(new FormData(f)),
  aviso(msg) { let t = document.getElementById("aviso"); if (!t) { t = document.createElement("div"); t.id = "aviso"; t.setAttribute("role", "status"); document.body.append(t); }
    t.textContent = msg; t.className = "on"; clearTimeout(t._h); t._h = setTimeout(() => t.className = "", 4000); },
  // reduz a foto antes de enviar (economiza espaço)
  async reduzir(file, max) {
    if (!file.type.startsWith("image/")) return file;
    const img = await createImageBitmap(file), k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = img.width * k; c.height = img.height * k;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, "image/jpeg", .8));
    return new File([b], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  },
  duracao: file => new Promise(r => { const v = document.createElement("video"); v.preload = "metadata";
    v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); r(v.duration); }; v.onerror = () => r(0); v.src = URL.createObjectURL(file); })
};

/* ---------- modo real (Supabase) ---------- */
function supa() {
  const s = supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
  const ok = ({ data, error }) => { if (error) throw Error(error.message); return data; };
  let recovery; s.auth.onAuthStateChange(e => { if (e === "PASSWORD_RECOVERY" && recovery) setTimeout(recovery, 0); });
  return {
    async list(t, eq = {}) { return ok(await s.from(t).select("*").match(eq)); },
    async add(t, o) { return ok(await s.from(t).insert(o).select().single()); },
    async put(t, o) { return ok(await s.from(t).upsert(o).select().single()); },
    async del(t, id) { ok(await s.from(t).delete().eq("id", id)); },
    async upload(bucket, pasta, file) {
      const path = `${pasta}/${uid()}.${(file.name.split(".").pop() || "bin").toLowerCase()}`;
      ok(await s.storage.from(bucket).upload(path, file, { contentType: file.type })); return path;
    },
    async url(bucket, path) {
      if (bucket === "feed") return s.storage.from(bucket).getPublicUrl(path).data.publicUrl;
      const { data } = await s.storage.from(bucket).createSignedUrl(path, 3600); return data ? data.signedUrl : "";
    },
    async removeFile(bucket, path) { ok(await s.storage.from(bucket).remove([path])); },
    async user() {
      const { data } = await s.auth.getSession(); if (!data.session) return null;
      return ok(await s.from("perfis").select("*").eq("id", data.session.user.id).maybeSingle());
    },
    async login(email, password) { const { error } = await s.auth.signInWithPassword({ email: email.trim(), password }); if (error) throw Error("E-mail ou senha incorretos, ou e-mail ainda não confirmado."); },
    async signup({ nome, telefone, email, senha }) { const d = ok(await s.auth.signUp({ email: email.trim(), password: senha, options: { data: { nome, telefone }, emailRedirectTo: location.href.split("#")[0] } })); return !!d.session; },
    async logout() { await s.auth.signOut(); },
    async reset(email) { ok(await s.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.href.split("#")[0] })); },
    async newPassword(password) { ok(await s.auth.updateUser({ password })); },
    onRecovery(f) { recovery = f; }
  };
}

if (PRONTO) window.DB = supa();
else document.getElementById("tela").innerHTML = "<h1>Falta configurar</h1><p>Preencha o endereço e a chave do Supabase no arquivo config.js (veja o LEIA-ME.txt).</p>";
})();
