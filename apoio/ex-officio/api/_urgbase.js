/* Urgências · regra de 11/12/2026: a urgência só integra as Notificações, e só a do processo que chega com urgência
   ativa dali em diante. As já registradas na ficha nessa data (apoio/urgencias-base.json) não avisam: sem notificação,
   alerta da lista, diligência nem entrega. A ficha continua com os dados (o prontuário mostra a urgência). */
const L = require('./_lib');
const dg = s => String(s || '').replace(/\D/g, '');
let SET = null, T = 0;
async function anteriores() {
  if (SET && Date.now() - T < 60e3) return SET;
  try { const { dados } = await L.lerJson('apoio/urgencias-base.json'); SET = new Set((dados.cnjs || []).map(dg)); }
  catch (e) { if (!SET) SET = new Set(); }
  T = Date.now(); return SET;
}
/* true quando a urgência do processo deve avisar (não está na base anterior à regra) */
async function filtro() { const S = await anteriores(); return cnj => !S.has(dg(cnj)); }
module.exports = { anteriores, filtro };
