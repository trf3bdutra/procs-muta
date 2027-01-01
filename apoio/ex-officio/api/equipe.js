const L = require('./_lib');
module.exports = (req, res) => { res.setHeader('Cache-Control', 'no-store'); res.status(200).json({ equipe: L.equipe(), entrada: L.entrada(), desembargador: L.entrada()[0] === L.DES_LOGIN ? L.DES_LOGIN : '' }); /* entrada: nomes da tela de entrada (o Desembargador primeiro) */ };
