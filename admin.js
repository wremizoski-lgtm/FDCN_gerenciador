const { esc, brl, data, soma, ETAPAS } = U;
const tela = document.getElementById("tela");
let eu;

const campo = (r, n, t = "text", v = "", extra = "") => { const num = t === "moeda" || t === "qtd";
  return `<label>${r}<input name="${n}" type="${num ? "text" : t}" ${num ? 'inputmode="decimal" autocomplete="off"' : ""} value="${esc(t === "moeda" ? U.moeda(v) : v)}" ${extra}></label>`; };
const select = (r, n, ops, v) => `<label>${r}<select name="${n}">${ops.map(([k, t]) => `<option value="${esc(k)}" ${k === (v ?? "") ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
const apagar = (tabela, id) => `<button type="button" class="x" data-del="${tabela}" data-id="${esc(id)}">Excluir</button>`;
const item = (titulo, sub, valor, extra = "") => `<div class="item"><span>${esc(titulo)}<br><small class="sub">${esc(sub)}</small></span><span class="direita"><strong>${valor}</strong>${extra}</span></div>`;
const lista = (l, vazio) => `<section class="card">${l.join("") || `<div class="item sub">${vazio}</div>`}</section>`;
const cab = (o, t) => `<div><a class="naoimprime" href="#/obra/${esc(o.id)}">← ${esc(o.nome)}</a><h1>${t}</h1></div>`;
function ao(sel, fn) {
  const f = tela.querySelector(sel); if (!f) return;
  f.onsubmit = async ev => { ev.preventDefault(); const b = f.querySelector("button:not([type=button])"); b.disabled = true;
    try { await fn(U.form(f), f); } catch (e) { U.aviso(e.message); b.disabled = false; } };
}
const salvo = msg => { U.aviso(msg || "Salvo."); return render(); };

async function dados(id) {
  const [o] = await DB.list("obras", { id }); if (!o) throw Error("Obra não encontrada.");
  const q = t => DB.list(t, { obra_id: id });
  const [val, mat, col, adi, pag] = await Promise.all([DB.list("obra_valores", { id }), q("materiais"), q("colaboradores"), q("adiantamentos"), q("pagamentos")]);
  const porData = (a, b) => String(a.data).localeCompare(b.data);
  return { o, mao: Number(val[0]?.mao_obra || 0), mat: mat.sort(porData), col, adi: adi.sort(porData), pag: pag.sort(porData),
    recebido: soma(adi, x => x.valor), pago: soma(pag, x => x.valor), material: soma(mat, x => x.quantidade * x.valor),
    matFdcn: soma(mat.filter(m => m.pago_por === "FDCN"), x => x.quantidade * x.valor) };
}

async function formObra(o = {}) {
  const clientes = (await DB.list("perfis")).filter(p => !p.admin);
  const fotos = o.id ? await Promise.all((await DB.list("fotos", { obra_id: o.id })).filter(f => !f.post_id).map(async f => ({ ...f, u: await DB.url("obras", f.path) }))) : [];
  const marcado = (o.id ? o.portfolio : true) ? "checked" : "";
  return `<form id="fobra" class="card pad">${campo("Nome da obra", "nome", "text", o.nome, "required")}
    ${select("Cliente vinculado", "cliente_id", [["", "Sem cliente vinculado"], ...clientes.map(c => [c.id, `${c.nome} (${c.email})`])], o.cliente_id)}
    <div class="duo">${campo("Nome que aparece no site", "cliente_exibicao", "text", o.cliente_exibicao, 'placeholder="só o primeiro nome"')}${campo("Bairro", "bairro", "text", o.bairro)}</div>
    ${select("Etapa atual", "etapa", ETAPAS.map(e => [e, e]), o.etapa)}
    <label>Descrição da obra (aparece na página pública)<textarea name="descricao" rows="4" placeholder="Ex.: reforma completa de banheiro, troca de piso e revestimento…">${esc(o.descricao)}</textarea></label>
    <label>Adicionar à galeria da obra: fotos ou vídeos (vídeo até 60 s e 50 MB)<input name="arquivos" type="file" accept="image/*,video/*" multiple></label>
    <div class="fotos">${fotos.map(f => `<figure>${f.tipo === "video" ? `<video src="${esc(f.u)}" controls playsinline preload="metadata"></video>` : `<img src="${esc(f.u)}" alt="Foto da obra">`}<button type="button" class="x" data-del="fotos" data-id="${esc(f.id)}" data-path="${esc(f.path)}">Excluir</button></figure>`).join("")}</div>
    <label class="lin"><input type="checkbox" name="portfolio" ${marcado}>Mostrar no portfólio (cliente autorizou)</label>
    <button>Salvar obra</button></form>${o.id ? `<a class="btn sec" target="_blank" href="https://fdcn-aw-f6d5.vercel.app/#/obra/${esc(o.id)}">Ver página pública da obra</a><button type="button" class="x" data-del="obras" data-id="${esc(o.id)}">Excluir obra inteira</button>` : ""}`;
}
async function validarArquivos(l) {
  for (const a of l) if (a.type.startsWith("video/")) {
    if (a.size > 50 * 1048576) throw Error(`O vídeo "${a.name}" passa de 50 MB.`);
    if ((await U.duracao(a)) > 61) throw Error(`O vídeo "${a.name}" passa de 60 segundos.`);
  }
}
async function enviarArquivos(obraId, l, postId) {
  for (const a of l) {
    const video = a.type.startsWith("video/");
    await DB.add("fotos", { obra_id: obraId, post_id: postId || null, tipo: video ? "video" : "foto", path: await DB.upload("obras", obraId, video ? a : await U.reduzir(a, 1600)) });
  }
}
function ligarObra(id) {
  ao("#fobra", async (d, f) => {
    const arquivos = [...f.arquivos.files];
    await validarArquivos(arquivos);
    const obj = { nome: d.nome, cliente_id: d.cliente_id || null, cliente_exibicao: d.cliente_exibicao, bairro: d.bairro, etapa: d.etapa, descricao: d.descricao || null, portfolio: !!d.portfolio };
    const o = id ? await DB.put("obras", { id, ...obj }) : await DB.add("obras", obj);
    await enviarArquivos(o.id, arquivos);
    U.aviso("Obra salva."); const h = "#/obra/" + o.id; location.hash === h ? render() : location.hash = h;
  });
}
async function formPost(obraId, p = {}, etapaPadrao = "") {
  const arqs = p.id ? await Promise.all((await DB.list("fotos", { post_id: p.id })).map(async f => ({ ...f, u: await DB.url("obras", f.path) }))) : [];
  return `<form id="fpost" class="card pad" data-obra="${esc(obraId)}" data-post="${esc(p.id || "")}">
    <div class="duo">${campo("Data", "data", "date", p.data || U.hoje(), "required")}${select("Etiqueta da etapa", "etapa", [["", "Sem etiqueta"], ...ETAPAS.map(e => [e, e])], p.id ? p.etapa : etapaPadrao)}</div>
    <label>Texto<textarea name="texto" rows="4" placeholder="O que foi feito hoje…">${esc(p.texto)}</textarea></label>
    <label>Fotos ou vídeos (vídeo até 60 s e 50 MB)<input name="arquivos" type="file" accept="image/*,video/*" multiple></label>
    <div class="fotos">${arqs.map(f => `<figure>${f.tipo === "video" ? `<video src="${esc(f.u)}" controls playsinline preload="metadata"></video>` : `<img src="${esc(f.u)}" alt="Foto da publicação">`}<button type="button" class="x" data-del="fotos" data-id="${esc(f.id)}" data-path="${esc(f.path)}">Excluir</button></figure>`).join("")}</div>
    <button>${p.id ? "Salvar publicação" : "Publicar no diário"}</button></form>`;
}
function ligarPost() {
  ao("#fpost", async (d, f) => {
    const oid = f.dataset.obra, pid = f.dataset.post, arquivos = [...f.arquivos.files], texto = (d.texto || "").trim();
    if (!pid && !texto && !arquivos.length) throw Error("Escreva um texto ou escolha fotos ou vídeos.");
    await validarArquivos(arquivos);
    const obj = { obra_id: oid, data: d.data, etapa: d.etapa || null, texto: texto || null };
    const p = pid ? await DB.put("obra_posts", { id: pid, ...obj }) : await DB.add("obra_posts", obj);
    await enviarArquivos(oid, arquivos, p.id);
    U.aviso("Publicação salva."); const h = "#/obra/" + oid; location.hash === h ? render() : location.hash = h;
  });
}

const telas = {
  async obras() {
    const l = (await DB.list("obras")).sort((a, b) => String(b.criado_em).localeCompare(a.criado_em));
    return `<h1>Obras</h1><a class="btn" href="#/nova">Nova obra</a><div class="grade">${l.map(o => `<a class="card pad" style="text-decoration:none" href="#/obra/${esc(o.id)}"><strong>${esc(o.nome)}</strong><span class="sub">${esc([o.cliente_exibicao, o.etapa, o.portfolio ? "no portfólio" : ""].filter(Boolean).join(" · "))}</span></a>`).join("")}</div>`;
  },
  async nova() { return `<h1>Cadastrar obra</h1>${await formObra()}`; },
  async obra(id) {
    const d = await dados(id), posts = (await DB.list("obra_posts", { obra_id: id }).catch(() => [])).sort((a, b) => String(b.data).localeCompare(String(a.data)) || String(b.criado_em).localeCompare(String(a.criado_em)));
    const linhas = [["Valor da mão de obra", d.mao], ["Recebido do cliente", d.recebido], ["Falta receber", d.mao - d.recebido], ["Material usado", d.material], ["Pago a colaboradores", d.pago]];
    return `<div><a href="#/">← Obras</a><h1>${esc(d.o.nome)}</h1></div><div class="grade"><div class="pad"><section class="card">${linhas.map(([n, v]) => `<div class="item"><span>${n}</span><strong>${brl(v)}</strong></div>`).join("")}</section>
      ${[["materiais", "Materiais usados"], ["valores", "Valores e colaboradores"], ["pagar", "Registrar pagamento"], ["relmat", "Relatório de materiais"], ["relfin", "Relatório financeiro"]].map(([r, n]) => `<a class="btn sec" href="#/${r}/${esc(id)}">${n}</a>`).join("")}</div>
      <div class="pad"><h2>Diário da obra</h2><p class="sub">O que você publicar aqui aparece na página pública da obra.</p>${await formPost(id, {}, d.o.etapa)}
      ${lista(posts.map(p => item(`${data(p.data)}${p.etapa ? " · " + p.etapa : ""}`, (p.texto || "Só mídia").slice(0, 90), "", `<a class="btn sec" href="#/post/${esc(p.id)}">Editar</a>${apagar("obra_posts", p.id)}`)), "Nenhuma publicação ainda.")}
      <h2>Editar obra e galeria</h2>${await formObra(d.o)}</div></div>`;
  },
  async post(id) {
    const [p] = await DB.list("obra_posts", { id }); if (!p) throw Error("Publicação não encontrada.");
    const [o] = await DB.list("obras", { id: p.obra_id });
    return `<div><a href="#/obra/${esc(p.obra_id)}">← ${esc(o?.nome || "Obra")}</a><h1>Editar publicação</h1></div>${await formPost(p.obra_id, p)}`;
  },
  async materiais(id) {
    const d = await dados(id);
    return `${cab(d.o, "Materiais usados")}<form id="f" class="card pad">${campo("Nome", "nome", "text", "", 'required placeholder="Ex.: cimento"')}${campo("Descrição", "descricao", "text", "", 'placeholder="Ex.: saco de 50 kg"')}
      <div class="duo">${campo("Quantidade", "quantidade", "qtd", "", "required")}${select("Unidade", "unidade", ["unid.", "pct", "saco", "m", "m²", "m³", "kg", "l"].map(x => [x, x]))}</div>
      <div class="duo">${campo("Valor unitário (R$)", "valor", "moeda", "", "required")}${campo("Data", "data", "date", U.hoje(), "required")}</div>
      <fieldset><legend>Quem pagou</legend><label><input type="radio" name="pago_por" value="FDCN" checked>FDCN</label><label><input type="radio" name="pago_por" value="Cliente">Cliente</label></fieldset><button>Salvar material</button></form>
      <h2>Lista de materiais</h2>${lista(d.mat.map(m => item(`${m.quantidade} ${m.unidade} · ${m.nome}`, [`${brl(m.valor)} cada`, data(m.data), m.descricao].filter(Boolean).join(" · "), brl(m.quantidade * m.valor), apagar("materiais", m.id))), "Nenhum material.")}
      <div class="total"><span>Total</span><strong>${brl(d.material)}</strong></div>`;
  },
  async valores(id) {
    const d = await dados(id);
    return `${cab(d.o, "Valores e colaboradores")}<form id="fmao" class="card pad">${campo("Valor final da mão de obra (R$)", "mao_obra", "moeda", d.mao || "", "required")}<button>Salvar valor</button></form>
      <h2>Novo colaborador</h2><form id="f" class="card pad">${campo("Nome", "nome", "text", "", "required")}${campo("Função", "funcao", "text", "", 'placeholder="Ex.: pedreiro"')}
      <fieldset><legend>Forma de pagamento</legend><label><input type="radio" name="forma" value="diaria" checked>Diária</label><label><input type="radio" name="forma" value="empreita">Empreita</label></fieldset>
      ${campo("Valor da diária ou da empreita (R$)", "valor", "moeda", "", "required")}<button>Adicionar colaborador</button></form>
      <h2>Nesta obra</h2>${lista(d.col.map(c => item(c.nome, `${c.funcao || "sem função"} · ${c.forma === "diaria" ? "diária" : "empreita"}`, brl(c.valor), apagar("colaboradores", c.id))), "Nenhum colaborador.")}`;
  },
  async pagar(id) {
    const d = await dados(id);
    return `${cab(d.o, "Registrar pagamento")}<h2>Adiantamento do cliente</h2><form id="fa" class="card pad"><div class="duo">${campo("Valor (R$)", "valor", "moeda", "", "required")}${campo("Data", "data", "date", U.hoje(), "required")}</div>
      ${select("Forma", "forma", ["Pix", "Dinheiro", "Transferência", "Cartão"].map(x => [x, x]))}<button>Salvar adiantamento</button></form>
      <h2>Pagamento de colaborador</h2>${d.col.length ? `<form id="fp" class="card pad">${select("Colaborador", "colaborador_id", d.col.map(c => [c.id, `${c.nome} · ${c.forma === "diaria" ? "diária" : "empreita"}`]))}
      <div class="duo">${campo("Valor (R$)", "valor", "moeda", "", "required")}${campo("Data", "data", "date", U.hoje(), "required")}</div>${campo("Observação", "obs", "text", "", 'placeholder="Ex.: 3 diárias"')}<button>Salvar pagamento</button></form>` : `<p>Cadastre um colaborador em <a href="#/valores/${esc(id)}">Valores e colaboradores</a>.</p>`}`;
  },
  async relmat(id) {
    const d = await dados(id);
    return `${cab(d.o, "Relatório de materiais")}<p class="sub">Emitido em ${data(U.hoje())}</p>${lista(d.mat.map(m => item(`${data(m.data)} · ${m.nome}`, `${m.quantidade} ${m.unidade} × ${brl(m.valor)} · pago por ${m.pago_por}`, brl(m.quantidade * m.valor))), "Nenhum material.")}
      <div class="total"><span>Total de material</span><strong>${brl(d.material)}</strong></div><button type="button" onclick="print()">Imprimir ou salvar PDF</button>`;
  },
  async relfin(id) {
    const d = await dados(id), nome = i => d.col.find(c => c.id === i)?.nome || "Colaborador";
    return `${cab(d.o, "Relatório financeiro")}<p class="sub">Emitido em ${data(U.hoje())}</p><h2>Pagamentos do cliente</h2>
      ${lista(d.adi.map(a => item(`${data(a.data)} · Adiantamento`, a.forma, brl(a.valor), apagar("adiantamentos", a.id))), "Nenhum pagamento.")}
      <h2>Pagamentos a colaboradores</h2>${lista(d.pag.map(p => item(`${data(p.data)} · ${nome(p.colaborador_id)}`, p.obs || "", brl(p.valor), apagar("pagamentos", p.id))), "Nenhum pagamento.")}
      <h2>Resumo</h2><fieldset class="naoimprime"><legend>Calcular o líquido por</legend><label><input type="radio" name="base" value="recebido" checked>Valor já recebido</label><label><input type="radio" name="base" value="contrato">Valor do contrato</label></fieldset>
      <section class="card"><div class="item"><span id="bl"></span><strong id="bv"></strong></div><div class="item"><span>(−) Pago a colaboradores</span><strong>${brl(d.pago)}</strong></div><div class="item"><span>(−) Material pago pela FDCN</span><strong>${brl(d.matFdcn)}</strong></div></section>
      <div class="total" data-recebido="${d.recebido}" data-contrato="${d.mao}" data-custo="${d.pago + d.matFdcn}" id="liq"><span id="tl"></span><strong id="tv"></strong></div><button type="button" onclick="print()">Imprimir ou salvar PDF</button>`;
  },
  async publicar() {
    const l = (await DB.list("publicacoes")).sort((a, b) => String(b.criado_em).localeCompare(a.criado_em));
    return `<h1>Publicar no feed</h1><form id="f" class="card pad"><label>Foto ou vídeo (vídeo até 60 s e 50 MB)<input name="arquivo" type="file" accept="image/*,video/*" required></label><div id="previa"></div>
      ${campo("Legenda", "legenda", "text", "", 'required placeholder="O que foi feito hoje"')}<button>Publicar</button></form>
      <h2>Publicados</h2>${lista(l.map(p => item(p.legenda, `${p.tipo === "video" ? "Vídeo" : "Foto"} · ${data(p.criado_em)}`, "", `<button type="button" class="x" data-del="publicacoes" data-id="${esc(p.id)}" data-path="${esc(p.path)}">Excluir</button>`)), "Nada publicado.")}`;
  },
  async precos() {
    const l = (await DB.list("precos")).sort((a, b) => (a.categoria + a.servico).localeCompare(b.categoria + b.servico));
    return `<h1>Preços</h1><p class="sub">Edite o valor "a partir de" e marque o que aparece no site. Deixe vazio para "sob consulta".</p><form id="f" class="pad">
      ${lista(l.map(p => `<div class="item"><span>${esc(p.servico)}<br><small class="sub">${esc(p.categoria)}${p.unidade ? " · " + esc(p.unidade) : ""}</small></span><span class="direita"><input style="width:110px" type="text" inputmode="decimal" name="v_${esc(p.id)}" value="${U.moeda(p.valor)}" aria-label="Valor de ${esc(p.servico)}"><input type="checkbox" name="s_${esc(p.id)}" ${p.visivel ? "checked" : ""} aria-label="Mostrar ${esc(p.servico)}">${apagar("precos", p.id)}</span></div>`), "Nenhum preço.")}<button>Salvar preços</button></form>
      <h2>Novo serviço</h2><form id="fn" class="card pad"><div class="duo">${campo("Categoria", "categoria", "text", "", "required")}${campo("Unidade", "unidade", "text", "m²")}</div>${campo("Serviço", "servico", "text", "", "required")}${campo("Valor a partir de (R$)", "valor", "moeda")}<button>Adicionar</button></form>`;
  },
  async contatos() {
    const c = (await DB.list("config"))[0] || {};
    return `<h1>Contatos e redes</h1><p class="sub">O que mudar aqui passa a valer no site.</p><form id="f" class="card pad">${campo("Telefone / WhatsApp", "telefone", "tel", c.telefone, "required")}${campo("Link do Instagram", "instagram", "url", c.instagram, 'placeholder="https://instagram.com/suapagina"')}${campo("Link do Facebook", "facebook", "url", c.facebook, 'placeholder="https://facebook.com/suapagina"')}<button>Salvar contatos</button></form>`;
  }
};

const depois = {
  nova: () => ligarObra(), obra: id => { ligarObra(id); ligarPost(); }, post: () => ligarPost(),
  materiais: id => ao("#f", async d => { await DB.add("materiais", { ...d, obra_id: id, quantidade: U.quantidade(d.quantidade), valor: U.dinheiro(d.valor) }); await salvo(); }),
  valores: id => { ao("#fmao", async d => { await DB.put("obra_valores", { id, mao_obra: U.dinheiro(d.mao_obra) }); await salvo(); });
    ao("#f", async d => { await DB.add("colaboradores", { ...d, obra_id: id, valor: U.dinheiro(d.valor) }); await salvo(); }); },
  pagar: id => { ao("#fa", async d => { await DB.add("adiantamentos", { ...d, obra_id: id, valor: U.dinheiro(d.valor) }); await salvo("Adiantamento salvo."); });
    ao("#fp", async d => { await DB.add("pagamentos", { ...d, obra_id: id, valor: U.dinheiro(d.valor) }); await salvo("Pagamento salvo."); }); },
  relfin: () => {
    const t = tela.querySelector("#liq"), calc = () => {
      const base = tela.querySelector("[name=base]:checked").value, v = +t.dataset[base];
      tela.querySelector("#bl").textContent = base === "recebido" ? "Valor já recebido" : "Valor do contrato";
      tela.querySelector("#bv").textContent = brl(v);
      tela.querySelector("#tl").textContent = base === "recebido" ? "Líquido até agora" : "Líquido pelo contrato (custos lançados)";
      tela.querySelector("#tv").textContent = brl(v - +t.dataset.custo);
    };
    tela.querySelectorAll("[name=base]").forEach(r => r.onchange = calc); calc();
  },
  publicar: () => {
    const inp = tela.querySelector("[name=arquivo]");
    inp.onchange = () => { const a = inp.files[0]; if (!a) return; const el = document.createElement(a.type.startsWith("video/") ? "video" : "img"); el.className = "midia"; el.controls = true; el.alt = "Prévia"; el.src = URL.createObjectURL(a); tela.querySelector("#previa").replaceChildren(el); };
    ao("#f", async d => {
      let a = inp.files[0]; const video = a.type.startsWith("video/");
      if (video && (await U.duracao(a)) > 61) throw Error("O vídeo passa de 60 segundos.");
      if (video && a.size > 50 * 1048576) throw Error("O vídeo passa de 50 MB.");
      if (!video) a = await U.reduzir(a, 1600);
      await DB.add("publicacoes", { tipo: video ? "video" : "foto", path: await DB.upload("feed", "posts", a), legenda: d.legenda }); await salvo("Publicado.");
    });
  },
  precos: () => {
    ao("#f", async d => { for (const p of await DB.list("precos")) await DB.put("precos", { ...p, valor: d["v_" + p.id] ? U.dinheiro(d["v_" + p.id]) : null, visivel: !!d["s_" + p.id] }); await salvo("Preços salvos."); });
    ao("#fn", async d => { await DB.add("precos", { ...d, valor: d.valor ? U.dinheiro(d.valor) : null, visivel: true }); await salvo("Serviço adicionado."); });
  },
  contatos: () => ao("#f", async d => { await DB.put("config", { id: 1, ...d }); await salvo("Contatos salvos."); })
};

function topo(rota) {
  const m = [["obras", "Obras"], ["publicar", "Publicar"], ["precos", "Preços"], ["contatos", "Contatos"]];
  const ativo = m.some(x => x[0] === rota) ? rota : "obras";
  document.getElementById("topo").innerHTML = `<header><a class="marca" href="#/"><b>FDCN</b>Gerenciador</a>${eu?.admin ? '<button class="entrar" id="sair">Sair</button>' : ""}</header>
    ${eu?.admin ? `<nav aria-label="Menu do gerenciador">${m.map(([r, n]) => `<a href="#/${r}" class="${r === ativo ? "ativo" : ""}">${n}</a>`).join("")}</nav>` : ""}`;
  const s = document.getElementById("sair"); if (s) s.onclick = async () => { await DB.logout(); location.hash = "#/"; render(); };
}

let vez = 0;
async function render() {
  const n = ++vez;
  try {
    eu = await DB.user();
    let [rota, id] = location.hash.replace(/^#\/?/, "").split("/"); if (!telas[rota]) rota = "obras";
    topo(rota);
    if (!eu?.admin) {
      tela.className = "estreito";
      tela.innerHTML = `<h1>Acesso da FDCN</h1><p class="sub">Área restrita ao administrador.</p><form id="f" class="pad">${campo("E-mail", "email", "email", "", "required")}${campo("Senha", "senha", "password", "", "required")}<button>Entrar</button></form>`;
      ao("#f", async d => { await DB.login(d.email, d.senha); if (!(await DB.user())?.admin) { await DB.logout(); throw Error("Esta conta não é de administrador."); } render(); });
      return;
    }
    const html = await telas[rota](id); if (n !== vez) return;
    tela.className = ["obras", "obra"].includes(rota) ? "" : "estreito";
    tela.innerHTML = html; depois[rota]?.(id);
  } catch (e) { tela.innerHTML = `<p>Não foi possível carregar: ${esc(e.message)}</p>`; }
}
if (U.PRONTO) {
tela.addEventListener("click", async e => {
  const b = e.target.closest("[data-del]"); if (!b || !confirm("Excluir? Não dá para desfazer.")) return;
  try {
    const { del, id, path } = b.dataset;
    if (del === "obras") for (const f of await DB.list("fotos", { obra_id: id })) await DB.removeFile("obras", f.path);
    if (del === "obra_posts") for (const f of await DB.list("fotos", { post_id: id })) await DB.removeFile("obras", f.path);
    if (path) await DB.removeFile(del === "fotos" ? "obras" : "feed", path);
    await DB.del(del, id); U.aviso("Excluído.");
    if (del === "obras") location.hash = "#/obras"; else render();
  } catch (err) { U.aviso(err.message); }
});
addEventListener("hashchange", () => { scrollTo(0, 0); render(); });
render();
}
