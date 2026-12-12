/* GET /api/acesso → quem está conectado e o perfil no Modus Operandi (equipe, avancado, editor; ver apoio/acessos.json)
   Link da Triagem para colaboradores (só a aba Triagem do Caput):
     GET    /api/acesso?triagemLink=1        o link atual (só o gestor)
     POST   /api/acesso?triagem=1 {chave, nome}  confere a chave do link e abre o acesso (cookie cmt_tri, 30 dias)
     DELETE /api/acesso?triagem=1            encerra o acesso neste navegador
   Sem sessão da Ex Officio e com o cookie cmt_tri válido, GET /api/acesso responde {soTriagem: true, nome}.
   Link de consulta do Cognitio (só leitura: Triagem, Seleção Prévia e Monocráticas; ver _lib.js › cfgConsulta):
     GET    /api/acesso?consultaLink=1       o link atual (só o gestor)
     POST   /api/acesso?consulta=1 {chave, nome}  confere a chave e abre o acesso (cookie cmt_cons, apoio/acessos.json › linkConsulta.dias)
     GET    /api/acesso?consulta=1           sessão de consulta deste navegador {usuario, perfil: 'consulta', leitura: true}
     DELETE /api/acesso?consulta=1           encerra o acesso neste navegador */
const L = require('./_lib');
const SITE = 'https://www.gabinete-cmt.com';
module.exports = async (req, res) => {
  if (req.query && req.query.gh !== undefined) return require('./_gh')(req, res);
  res.setHeader('Cache-Control', 'no-store');
  try {
    /* HERO 0.83.19 · antigo pacote do desenvolvedor. Desde 0.87.1 o pacote é um só: GET /api/acesso?pacote=gestor entrega o
       mesmo ZIP do endereço público (/extensao/muta-pje.zip, copiado para site/api/_hero-gestor.zip na publicação), só para
       o atualizador das instalações antigas do gestor, que baixa por aqui; depois dele, a instalação passa ao pacote único. */
    if (req.query && req.query.pacote !== undefined) {
      const u = L.quem(req); if (!u || !L.gestor(u)) return res.status(403).json({ erro: 'O pacote do desenvolvedor é só do gestor. Entre no gabinete-cmt.com como gestor e tente de novo.' });
      if (req.query.pacote !== 'gestor') return res.status(404).json({ erro: 'pacote desconhecido' });
      const fs = require('fs'), path = require('path');
      let zip; try { zip = fs.readFileSync(path.join(__dirname, '_hero-gestor.zip')); } catch (e) { return res.status(404).json({ erro: 'Pacote do desenvolvedor ainda não publicado.' }); }
      let v = ''; try { v = JSON.parse(fs.readFileSync(path.join(__dirname, '_hero-gestor.json'), 'utf8')).versao || ''; } catch (e) {}
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="HERO18810-' + (v || 'atual') + '-desenvolvedor.zip"');
      res.setHeader('Content-Length', String(zip.length));
      return res.status(200).send(zip);
    }
    /* HERO 0.80 · Monitoramento: quem vê a aba (além do gestor) e recebe os avisos dela — apoio/acessos.json › perfis.monitoramento
       GET  /api/acesso?monitoramento=1            {nomes, equipe}  (só o gestor)
       PUT  /api/acesso?monitoramento=1 {nomes}    grava a lista      (só o gestor) */
    if (req.query && req.query.monitoramento !== undefined) {
      const u = L.quem(req); if (!u || !L.gestor(u)) return res.status(403).json({ erro: 'Só o gestor designa o Monitoramento.' });
      /* 0.81: uma só fonte — a marca "monitora" do cadastro da equipe (Coordenação › Equipe); a lista antiga de acessos.json é migrada */
      const arq = await L.lerJson('apoio/acessos.json'), d = arq.dados || {}; d.perfis = d.perfis || {};
      const eqArq = await L.lerJson('apoio/equipe.json'), eqD = eqArq.dados || {}, R = eqD.registros || [], nz = s => L.norm(s);
      const marcados = () => Array.from(new Set(R.filter(r => r.monitora === true).map(r => r.nome).concat(d.perfis.monitoramento || [])));
      if (req.method === 'GET') return res.status(200).json({ nomes: marcados(), equipe: R.map(r => r.nome).filter(Boolean) });
      if (req.method !== 'PUT') return res.status(405).json({ erro: 'método não aceito' });
      const nomes = Array.from(new Set(((req.body || {}).nomes || []).map(n => String(n || '').trim().slice(0, 40)).filter(Boolean))).slice(0, 40), quer = new Set(nomes.map(nz));
      R.forEach(r => { const on = [r.nome].concat(r.aliases || []).some(n => quer.has(nz(n))); if (on) r.monitora = true; else delete r.monitora; });
      eqD.atualizadoEm = new Date().toISOString();
      await L.gravarJson('apoio/equipe.json', eqD, eqArq.sha, 'Monitoramento da HERO (' + u + '): ' + (nomes.join(', ') || 'só o gestor'));
      if ((d.perfis.monitoramento || []).length) { d.perfis.monitoramento = []; d.atualizadoEm = eqD.atualizadoEm; await L.gravarJson('apoio/acessos.json', d, arq.sha, 'Monitoramento da HERO: lista migrada para o cadastro da equipe').catch(() => {}); }
      return res.status(200).json({ ok: true, nomes: R.filter(r => r.monitora === true).map(r => r.nome) });
    }
    if (req.query && req.query.triagemLink !== undefined) {
      const u = L.quem(req); if (!u || !L.gestor(u)) return res.status(403).json({ erro: 'Só o gestor vê o link da Triagem.' });
      const c = await L.cfgTriagem();
      return res.status(200).json({ link: SITE + '/caput/triagem?acesso=' + L.chaveTriagem(c.versao), versao: c.versao, ativo: c.ativo !== false });
    }
    if (req.query && req.query.triagem !== undefined) {
      if (req.method === 'DELETE') { L.sairTriagem(res); return res.status(200).json({ ok: true }); }
      if (req.method !== 'POST') return res.status(405).json({ erro: 'método não aceito' });
      const b = req.body || {}, c = await L.cfgTriagem();
      if (c.ativo === false || !L.confereChaveTriagem(b.chave, c.versao)) return setTimeout(() => res.status(401).json({ erro: 'Este link da Triagem não vale mais. Peça um novo ao gestor.' }), 400);
      const nome = String(b.nome || '').trim().slice(0, 40); if (!nome) return res.status(400).json({ erro: 'Informe o seu nome.' });
      L.emitirTriagem(res, nome, c.versao);
      return res.status(200).json({ ok: true, nome });
    }
    if (req.query && req.query.consultaLink !== undefined) {
      const u = L.quem(req); if (!u || !L.gestor(u)) return res.status(403).json({ erro: 'Só o gestor vê o link de consulta.' });
      const c = await L.cfgConsulta();
      return res.status(200).json({ link: SITE + '/cognitio/?consulta=' + L.chaveConsulta(c.versao) + '#mono', versao: c.versao, ativo: c.ativo !== false, dias: c.dias });
    }
    if (req.query && req.query.consulta !== undefined) {
      if (req.method === 'DELETE') { L.sairConsulta(res); return res.status(200).json({ ok: true }); }
      if (req.method === 'GET') {
        const c = await L.quemConsulta(req).catch(() => null);
        if (!c) return res.status(401).json({ erro: 'sem acesso de consulta' });
        return res.status(200).json({ usuario: c.usuario, nome: c.nome, perfil: 'consulta', leitura: true, gestor: false, desembargador: false, assessoria: false });
      }
      if (req.method !== 'POST') return res.status(405).json({ erro: 'método não aceito' });
      const b = req.body || {}, c = await L.cfgConsulta();
      if (c.ativo === false || !L.confereChaveConsulta(b.chave, c.versao)) return setTimeout(() => res.status(401).json({ erro: 'Este link de consulta não vale mais. Peça um novo ao gabinete.' }), 400);
      const nome = String(b.nome || '').trim().slice(0, 40); if (!nome) return res.status(400).json({ erro: 'Informe o seu nome.' });
      L.emitirConsulta(res, nome, c.versao, c.dias);
      /* a entrada aparece no Registro de atividades da Chefia, como os logins do Office */
      try { const reg = require('./login').registrarEntrada; if (reg) await Promise.race([reg('Consulta · ' + nome, 'Cognitio (consulta)').catch(() => {}), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
      return res.status(200).json({ ok: true, nome });
    }
    const u = L.quem(req);
    if (!u) {
      const t = await L.quemTriagem(req).catch(() => null);
      if (t) return res.status(200).json({ usuario: '', perfil: 'triagem', soTriagem: true, nome: t.nome, avancado: false, editor: false });
      return res.status(200).json({ usuario: '', perfil: 'equipe', avancado: false, editor: false });
    }
    /* no Caput, só o gestor vê todas as abas; os demais usuários do Office ficam só com a Triagem */
    const a = await L.acessos(u); res.status(200).json({ usuario: u, ...a, soTriagem: !L.gestor(u), nome: u });
  } catch (e) { res.status(500).json({ erro: e.message }); }
};
