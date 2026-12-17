const { esc, brl, data, ETAPAS } = U;
const tela = document.getElementById("tela");
let eu, cfg;

function topo(rota) {
  const m = [["", "Início"], ["feed", "Feed"], ["precos", "Preços"], ["obras", "Minhas obras"]];
  document.getElementById("topo").innerHTML = `<header><a class="marca" href="#/"><b>FDCN</b>Construções e Reformas</a>${eu ? '<button class="entrar" id="sair">Sair</button>' : '<a class="entrar" href="#/entrar">Entrar</a>'}</header>
  <nav aria-label="Menu">${m.map(([r, n]) => `<a href="#/${r}" class="${r === rota ? "ativo" : ""}">${n}</a>`).join("")}</nav>`;
  const s = document.getElementById("sair"); if (s) s.onclick = async () => { await DB.logout(); location.hash = "#/"; render(); };
}
const redes = () => `<div class="duo">${[["instagram", "Instagram"], ["facebook", "Facebook"]].filter(([k]) => U.link(cfg[k])).map(([k, n]) => `<a class="btn sec" target="_blank" rel="noopener" href="${esc(cfg[k])}">${n}</a>`).join("")}</div>`;
const barra = e => `<div class="barra"><i style="width:${(ETAPAS.indexOf(e) + 1) / ETAPAS.length * 100}%"></i></div>`;
const campo = (rotulo, nome, tipo = "text", extra = "required") => `<label>${rotulo}<input name="${nome}" type="${tipo}" ${extra}></label>`;
const ordem = (a, b) => String(a.criado_em || "").localeCompare(String(b.criado_em || ""));
function enviar(fn) {
  const f = tela.querySelector("form");
  f.onsubmit = async ev => { ev.preventDefault(); const b = f.querySelector("button"); b.disabled = true;
    try { await fn(U.form(f)); } catch (e) { U.aviso(e.message); } b.disabled = false; };
}

const telas = {
  async ""() {
    const obras = (await DB.list("obras", { portfolio: true })).sort((a, b) => String(b.criado_em).localeCompare(a.criado_em));
    const cards = await Promise.all(obras.map(async o => {
      const f = (await DB.list("fotos", { obra_id: o.id })).sort(ordem).find(x => x.tipo !== "video"), u = f ? await DB.url("obras", f.path) : "";
      return `<a href="#/obra/${esc(o.id)}" style="text-decoration:none;color:inherit"><article class="card">${u ? `<img class="capa" src="${esc(u)}" alt="${esc(o.nome)}">` : '<div class="capa vazio">Sem foto ainda</div>'}<div class="pad"><strong>${esc(o.nome)}</strong>
        <span class="sub">${esc([o.cliente_exibicao, o.bairro].filter(Boolean).join(" · "))}</span>${barra(o.etapa)}<span class="sub">Etapa: ${esc(o.etapa)}</span></div></article></a>`;
    }));
    return `<h1>Sua obra ou reforma, do começo ao acabamento</h1><a class="btn" href="#/visita">Solicitar visita para orçamento</a>
      <h2>Obras em destaque</h2><div class="grade">${cards.join("") || '<p class="sub">Em breve.</p>'}</div>${redes()}`;
  },
  async obra(id) {
    const [o] = id ? await DB.list("obras", { id }) : [];
    if (!o || !(o.portfolio || eu?.admin || (eu && o.cliente_id === eu.id)))
      return `<h1>Obra não encontrada</h1><p class="sub">Esta obra não existe ou não está disponível para visitantes.</p><a class="btn sec" href="#/">Voltar ao início</a>`;
    const midias = await Promise.all((await DB.list("fotos", { obra_id: o.id })).sort(ordem).map(async f => ({ tipo: f.tipo, u: await DB.url("obras", f.path) })));
    const fotos = midias.filter(m => m.tipo !== "video" && m.u), videos = midias.filter(m => m.tipo === "video" && m.u);
    return `<a href="#/">← Todas as obras</a><h1>${esc(o.nome)}</h1>
      <p class="sub">${esc([o.cliente_exibicao, o.bairro].filter(Boolean).join(" · "))}</p>
      <section class="card pad">${barra(o.etapa)}<span class="sub">Etapa atual: ${esc(o.etapa)}</span></section>
      ${o.descricao ? `<section class="card pad"><h2>Sobre a obra</h2><p style="white-space:pre-line">${esc(o.descricao)}</p></section>` : ""}
      ${videos.length ? `<h2>Vídeos</h2><div class="grade">${videos.map(v => `<video class="midia" src="${esc(v.u)}" controls playsinline preload="metadata"></video>`).join("")}</div>` : ""}
      <h2>Fotos</h2>${fotos.length ? `<div class="fotos">${fotos.map((f, n) => `<figure><a href="${esc(f.u)}" target="_blank" rel="noopener"><img src="${esc(f.u)}" alt="Foto ${n + 1} da obra ${esc(o.nome)}" loading="lazy"></a></figure>`).join("")}</div>` : '<p class="sub">Ainda não há fotos.</p>'}
      <a class="btn" href="#/visita">Quero uma obra como esta — solicitar visita</a>`;
  },
  async feed() {
    const l = (await DB.list("publicacoes")).sort((a, b) => String(b.criado_em).localeCompare(a.criado_em));
    const c = await Promise.all(l.map(async p => {
      const u = esc(await DB.url("feed", p.path));
      return `<article class="card">${p.tipo === "video" ? `<video class="midia" src="${u}" controls playsinline preload="metadata"></video>` : `<img class="midia" src="${u}" alt="${esc(p.legenda)}" loading="lazy">`}
        <div class="pad"><strong>${esc(p.legenda)}</strong><span class="sub">${data(p.criado_em)}</span></div></article>`;
    }));
    return `<h1>Dia a dia das obras</h1><div class="grade">${c.join("") || '<p class="sub">Ainda não há publicações.</p>'}</div>`;
  },
  async precos() {
    const l = (await DB.list("precos", { visivel: true })).sort((a, b) => (a.categoria + a.servico).localeCompare(b.categoria + b.servico)), cats = [...new Set(l.map(p => p.categoria))];
    return `<h1>Preços de referência</h1><p class="sub">Somente mão de obra, sem material. O valor final é definido após a visita.</p><div class="grade">${cats.map(c => `<section class="card"><h2 style="padding:8px 12px">${esc(c)}</h2>
      ${l.filter(p => p.categoria === c).map(p => `<div class="item"><span>${esc(p.servico)}</span><strong>${p.valor ? `a partir de ${brl(p.valor)}${p.unidade ? "/" + esc(p.unidade) : ""}` : "sob consulta"}</strong></div>`).join("")}</section>`).join("")}</div>
      <a class="btn" href="#/visita">Solicitar visita</a>`;
  },
  async visita() {
    return `<h1>Solicitar visita</h1><p class="sub">Preencha e envie pelo WhatsApp. Depois anexe fotos do local na conversa.</p>
    <form class="pad">${campo("Nome", "nome", "text", `required value="${esc(eu?.nome)}"`)}${campo("Bairro", "bairro")}${campo("Serviço", "servico", "text", 'required placeholder="Ex.: reforma de banheiro"')}${campo("Melhor horário", "hora", "text", 'placeholder="Ex.: sábado de manhã"')}
    <button>Enviar pelo WhatsApp</button><p class="sub" style="text-align:center">${esc(cfg.telefone)}</p></form>`;
  },
  async entrar() {
    return `<h1>Acompanhe sua obra</h1><p class="sub">Entre para ver as fotos da sua obra.</p><form class="pad">${campo("E-mail", "email", "email")}${campo("Senha", "senha", "password")}<button>Entrar</button></form>
      <a href="#/senha">Esqueci a minha senha</a><a class="btn sec" href="#/cadastro">Cadastrar</a>`;
  },
  async cadastro() {
    return `<h1>Criar conta</h1><form class="pad">${campo("Nome", "nome")}${campo("Telefone", "telefone", "tel")}${campo("E-mail", "email", "email")}${campo("Crie uma senha (mín. 6)", "senha", "password", 'required minlength="6"')}<button>Cadastrar</button></form>
      <p class="sub">Sua obra aparece depois que a FDCN vincular ela à sua conta.</p><a href="#/entrar">Já tenho conta</a>`;
  },
  async senha() { return `<h1>Esqueci a minha senha</h1><p class="sub">Informe seu e-mail para receber o link de nova senha.</p><form class="pad">${campo("E-mail", "email", "email")}<button>Enviar link</button></form><a href="#/entrar">Voltar para entrar</a>`; },
  async "nova-senha"() { return `<h1>Nova senha</h1><form class="pad">${campo("Nova senha (mín. 6)", "senha", "password", 'required minlength="6"')}<button>Salvar senha</button></form>`; },
  async obras() {
    if (!eu) return telas.entrar();
    const l = await DB.list("obras", { cliente_id: eu.id });
    const c = await Promise.all(l.map(async o => {
      const fotos = await Promise.all((await DB.list("fotos", { obra_id: o.id })).filter(f => f.tipo !== "video").map(f => DB.url("obras", f.path)));
      const i = ETAPAS.indexOf(o.etapa), fim = o.etapa === "Concluída";
      return `<section class="card pad"><h2>${esc(o.nome)}</h2><ul class="etapas">${ETAPAS.slice(0, -1).map((e, n) => `<li class="${fim || n < i ? "feita" : n === i ? "atual" : ""}">${e} · ${fim || n < i ? "concluída" : n === i ? "em andamento" : "a fazer"}</li>`).join("")}</ul>
        <strong>Fotos da obra</strong><div class="fotos">${fotos.map((u, n) => `<figure><a href="${esc(u)}" target="_blank"><img src="${esc(u)}" alt="Foto ${n + 1}"></a></figure>`).join("")}</div>${fotos.length ? "" : '<p class="sub">Ainda não há fotos.</p>'}
        <a class="btn sec" href="#/obra/${esc(o.id)}">Ver página da obra</a></section>`;
    }));
    return `<h1>Minhas obras</h1><p class="sub">Olá, ${esc(eu.nome)}.</p>${c.join("") || '<p>Nenhuma obra vinculada à sua conta ainda.</p>'}`;
  }
};
const depois = {
  visita: () => enviar(d => { window.open(U.zap(cfg.telefone, `Olá, gostaria de solicitar uma visita para orçamento.\nNome: ${d.nome}\nBairro: ${d.bairro}\nServiço: ${d.servico}\nMelhor horário: ${d.hora || "a combinar"}`), "_blank"); }),
  entrar: () => enviar(async d => { await DB.login(d.email, d.senha); location.hash = "#/obras"; render(); }),
  cadastro: () => enviar(async d => { if (await DB.signup(d)) location.hash = "#/obras"; else { U.aviso("Conta criada. Confirme pelo link enviado ao seu e-mail."); location.hash = "#/entrar"; } }),
  senha: () => enviar(async d => { await DB.reset(d.email); U.aviso("Se o e-mail estiver cadastrado, você receberá o link."); }),
  "nova-senha": () => enviar(async d => { await DB.newPassword(d.senha); U.aviso("Senha alterada."); location.hash = "#/obras"; })
};
let vez = 0;
async function render() {
  const n = ++vez;
  try {
    let [rota, id] = location.hash.replace(/^#\/?/, "").split("/"); if (!telas[rota]) rota = "";
    eu = await DB.user(); cfg = (await DB.list("config"))[0] || {};
    const html = await telas[rota](id); if (n !== vez) return;
    topo(rota === "obra" ? "" : rota); tela.innerHTML = html;
    tela.className = ["visita", "entrar", "cadastro", "senha", "nova-senha"].includes(rota) || (rota === "obras" && !eu) ? "estreito" : "";
    const acao = rota === "obras" && !eu ? "entrar" : rota; depois[acao]?.();
  } catch (e) { tela.innerHTML = `<p>Não foi possível carregar: ${esc(e.message)}</p>`; }
}
if (U.PRONTO) {
DB.onRecovery(() => { location.hash = "#/nova-senha"; });
addEventListener("hashchange", () => { scrollTo(0, 0); render(); });
render();
}
