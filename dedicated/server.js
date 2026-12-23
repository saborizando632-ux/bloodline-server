// Servidor dedicado do Blood Line: abre o jogo num Chrome invisível e mantém a sala aberta
const puppeteer = require('puppeteer');
const { createClient } = require('@supabase/supabase-js');
const { pathToFileURL } = require('url');

const KEY = process.env.SUPABASE_SERVICE_KEY;
const db = KEY ? createClient(process.env.SUPABASE_URL || 'https://zslkqcrsenvmvtmlrygm.supabase.co', KEY, { auth: { persistSession: false } }) : null;
const JOGO = process.env.JOGO || 'blood-line-v106.html';
const SALAS = (process.env.SALAS || 'SRV1').split(',');

// troca o bilhete do jogador pelo id da conta (vale 10 minutos, um uso só)
async function idDoBilhete(ticket) {
  if (!db) return null;
  const desde = new Date(Date.now() - 600000).toISOString();
  const { data } = await db.from('premier_tickets').delete().eq('ticket', ticket).gte('created', desde).select('user_id').maybeSingle();
  return data?.user_id || null;
}

async function salvarPartida(lista) {
  if (!db) return;
  const ids = lista.map(p => p.u);
  const { data, error } = await db.from('premier').select('*').in('user_id', ids);
  if (error) return console.error('Rating:', error.message);
  const atual = Object.fromEntries(ids.map(u => [u, data.find(r => r.user_id === u) || { rating: 5000, wins: 0, matches: 0, streak: 0 }]));
  const media = t => { const a = lista.filter(p => p.t === t); return a.reduce((s, p) => s + atual[p.u].rating, 0) / a.length; };
  const linhas = lista.map(p => {
    const c = atual[p.u];
    const esperado = 1 / (1 + 10 ** ((media(1 - p.t) - media(p.t)) / 5000));
    const pontos = p.r > 0 ? 1 : p.r < 0 ? 0 : 0.5;
    const streak = p.r > 0 ? Math.max(c.streak, 0) + 1 : p.r < 0 ? Math.min(c.streak, 0) - 1 : 0;
    const bonus = p.r * Math.min(100, 25 * Math.max(0, Math.abs(streak) - 1));
    return {
      user_id: p.u, name: p.n, streak,
      rating: Math.max(0, Math.round(c.rating + 400 * (pontos - esperado) + bonus)),
      wins: c.wins + (p.r > 0 ? 1 : 0), matches: c.matches + 1, updated: new Date().toISOString()
    };
  });
  const salvo = await db.from('premier').upsert(linhas);
  console.log(salvo.error ? 'Rating: ' + salvo.error.message : 'Rating salvo: ' + linhas.map(l => l.name + ' ' + l.rating).join(', '));
}

(async () => {
  if (!db) console.warn('Sem SUPABASE_SERVICE_KEY: a sala funciona, mas o rating não é salvo.');
  const navegador = await puppeteer.launch({
    headless: true, protocolTimeout: 0,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
      '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding']
  });
  for (const sala of SALAS) {
    const pagina = await navegador.newPage();
    await pagina.setViewport({ width: 640, height: 360 });
    pagina.on('dialog', d => d.dismiss());
    pagina.on('pageerror', e => console.error(sala, 'erro:', e.message));
    await pagina.exposeFunction('blPremierId', idDoBilhete);
    await pagina.exposeFunction('blPremierReport', salvarPartida);
    const url = /^https?:/.test(JOGO) ? new URL(JOGO) : pathToFileURL(JOGO);
    url.searchParams.set('servidor', sala);
    await pagina.goto(url.href, { waitUntil: 'load', timeout: 0 });
    setInterval(async () => console.log(sala + ':', await pagina.evaluate(() => window.blSrvStatus?.()).catch(e => e.message)), 30000);
  }
})();
