// Mercado Pago: chave pública para o navegador e diagnóstico real da credencial (painel admin).
// As credenciais vêm SÓ das variáveis de ambiente do Render (MP_ACCESS_TOKEN, MP_PUBLIC_KEY, MP_WEBHOOK_SECRET).
module.exports = (app, x) => {
  const { auth, envelope, limitar, mp, MP_ACCESS_TOKEN, MP_PUBLIC_KEY, MP_WEBHOOK_SECRET, APP_URL, urlPublicaHttps, getBaseUrl } = x;
  const modo = (v) => (/^TEST-/.test(v) ? "teste" : /^APP_USR-/.test(v) ? "app_usr" : v ? "desconhecido" : "ausente");

  /** Público: a Public Key é feita para ficar no navegador (tokeniza o cartão). Nada secreto aqui. */
  app.get("/config/mp", limitar({ janelaMs: 60_000, max: 60, nome: "config-mp" }), (req, res) => {
    res.json({ publicKey: MP_PUBLIC_KEY || "" });
  });

  /**
   * Admin: testa a credencial DE VERDADE (GET /users/me com o Access Token) e confere as demais variáveis.
   * A conciliação sozinha não prova nada quando ainda não há pagamentos: ela nem chega a chamar o Mercado Pago.
   */
  app.get("/admin/mp/status", limitar({ janelaMs: 60_000, max: 10, nome: "mp-status", porUsuario: true }), auth.exigir("admin"), envelope(async (req, res) => {
    const base = getBaseUrl(req);
    const r = {
      accessToken: modo(MP_ACCESS_TOKEN), publicKey: modo(MP_PUBLIC_KEY), webhookSecret: !!MP_WEBHOOK_SECRET,
      appUrlOk: urlPublicaHttps(APP_URL), webhookUrl: urlPublicaHttps(base) ? `${base}/webhookMP` : null,
      parCoerente: !MP_PUBLIC_KEY || !MP_ACCESS_TOKEN || modo(MP_PUBLIC_KEY) === modo(MP_ACCESS_TOKEN),
      conta: null, erro: null
    };
    try {
      const me = await mp("/users/me");
      const tags = Array.isArray(me.tags) ? me.tags : [];
      r.conta = { id: me.id, site: me.site_id, usuarioDeTeste: tags.includes("test_user") };
    } catch (e) { r.erro = e.message; }
    r.ok = !!r.conta && r.webhookSecret && r.appUrlOk && r.parCoerente && r.publicKey !== "ausente";
    await auth.auditar(req, "admin.mp.status", "mercadopago", { ok: r.ok });
    res.json(r);
  }));
};
