/* =====================================================
   Firebase — sincronização entre aparelhos (Paulo & Julia)
   Se a conexão falhar, o app continua funcionando 100%
   no localStorage deste navegador (modo offline).
===================================================== */
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-auth.js";
import {
  getFirestore, initializeFirestore, persistentLocalCache, persistentSingleTabManager,
  doc, getDoc, getDocs, getDocFromServer, collection,
  setDoc, updateDoc, deleteDoc, deleteField, onSnapshot, writeBatch
} from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCTKfnyVSJnU6B6mB0iir0LTYCTtljffIs",
  authDomain: "cinema-paulo-julia.firebaseapp.com",
  projectId: "cinema-paulo-julia",
  storageBucket: "cinema-paulo-julia.firebasestorage.app",
  messagingSenderId: "716131900055",
  appId: "1:716131900055:web:07203929895f20d68327d2"
};
const fbApp = initializeApp(firebaseConfig);
const fbAuth = getAuth(fbApp);
// Os dados da nuvem ficam guardados no próprio celular (IndexedDB): ao
// abrir, o app mostra o que já tem e só baixa o que mudou, em vez de
// baixar tudo (com as capas, vários MB) toda vez.
// Uma aba só (a que abriu por último manda): no celular, o modo de várias
// abas deixava a página antiga, congelada em segundo plano, segurando o
// banco, e a que estava aberta parava de mandar e receber mudanças.
let db;
try{
  db = initializeFirestore(fbApp, { localCache: persistentLocalCache({ tabManager: persistentSingleTabManager({ forceOwnership: true }) }) });
}catch(err){
  console.warn('Cache local do Firestore indisponível, seguindo sem ele.', err);
  db = getFirestore(fbApp);
}
const roletaDocRef = doc(db, 'sync', 'roleta');
const diarioColRef = collection(db, 'diario');
const watchlistColRef = collection(db, 'watchlist');
const favoritosColRef = collection(db, 'favoritos');
// Abrir com "?offline" na URL desliga a nuvem: útil pra testar mudanças
// sem mexer nos dados de verdade (tudo fica só neste navegador).
const OFFLINE_MODE = new URLSearchParams(location.search).has('offline');
// Já começa ligada: o que for feito nos primeiros segundos, antes de a
// conexão terminar de subir, entra na fila do Firestore e é enviado
// depois. Antes ficava só no aparelho e a nuvem desfazia logo em seguida
// (filme que não ia pro Diário, item que voltava pra lista).
let cloudEnabled = !OFFLINE_MODE;

/* =====================================================
   DADOS — Vencedores do Oscar (para a Roleta)
   Histórico completo mantido para preservar os IDs
   originais; o filtro pra 1970+ acontece logo abaixo.
===================================================== */
const ALL_OSCAR_WINNERS = [
  {y:"1927/28", t:"Wings"},
  {y:"1928/29", t:"The Broadway Melody"},
  {y:"1929/30", t:"All Quiet on the Western Front"},
  {y:"1930/31", t:"Cimarron"},
  {y:"1931/32", t:"Grand Hotel"},
  {y:"1932/33", t:"Cavalcade"},
  {y:"1934", t:"It Happened One Night"},
  {y:"1935", t:"Mutiny on the Bounty"},
  {y:"1936", t:"The Great Ziegfeld"},
  {y:"1937", t:"The Life of Emile Zola"},
  {y:"1938", t:"You Can't Take It with You"},
  {y:"1939", t:"Gone with the Wind"},
  {y:"1940", t:"Rebecca"},
  {y:"1941", t:"How Green Was My Valley"},
  {y:"1942", t:"Mrs. Miniver"},
  {y:"1943", t:"Casablanca"},
  {y:"1944", t:"Going My Way"},
  {y:"1945", t:"The Lost Weekend"},
  {y:"1946", t:"The Best Years of Our Lives"},
  {y:"1947", t:"Gentleman's Agreement"},
  {y:"1948", t:"Hamlet"},
  {y:"1949", t:"All the King's Men"},
  {y:"1950", t:"All About Eve"},
  {y:"1951", t:"An American in Paris"},
  {y:"1952", t:"The Greatest Show on Earth"},
  {y:"1953", t:"From Here to Eternity"},
  {y:"1954", t:"On the Waterfront"},
  {y:"1955", t:"Marty"},
  {y:"1956", t:"Around the World in 80 Days"},
  {y:"1957", t:"The Bridge on the River Kwai"},
  {y:"1958", t:"Gigi"},
  {y:"1959", t:"Ben-Hur"},
  {y:"1960", t:"The Apartment"},
  {y:"1961", t:"West Side Story"},
  {y:"1962", t:"Lawrence of Arabia"},
  {y:"1963", t:"Tom Jones"},
  {y:"1964", t:"My Fair Lady"},
  {y:"1965", t:"The Sound of Music"},
  {y:"1966", t:"A Man for All Seasons"},
  {y:"1967", t:"In the Heat of the Night"},
  {y:"1968", t:"Oliver!"},
  {y:"1969", t:"Midnight Cowboy"},
  {y:"1970", t:"Patton"},
  {y:"1971", t:"The French Connection"},
  {y:"1972", t:"The Godfather"},
  {y:"1973", t:"The Sting"},
  {y:"1974", t:"The Godfather Part II"},
  {y:"1975", t:"One Flew Over the Cuckoo's Nest"},
  {y:"1976", t:"Rocky"},
  {y:"1977", t:"Annie Hall"},
  {y:"1978", t:"The Deer Hunter"},
  {y:"1979", t:"Kramer vs. Kramer"},
  {y:"1980", t:"Ordinary People"},
  {y:"1981", t:"Chariots of Fire"},
  {y:"1982", t:"Gandhi"},
  {y:"1983", t:"Terms of Endearment"},
  {y:"1984", t:"Amadeus"},
  {y:"1985", t:"Out of Africa"},
  {y:"1986", t:"Platoon"},
  {y:"1987", t:"The Last Emperor"},
  {y:"1988", t:"Rain Man"},
  {y:"1989", t:"Driving Miss Daisy"},
  {y:"1990", t:"Dances with Wolves"},
  {y:"1991", t:"The Silence of the Lambs"},
  {y:"1992", t:"Unforgiven"},
  {y:"1993", t:"Schindler's List"},
  {y:"1994", t:"Forrest Gump"},
  {y:"1995", t:"Braveheart"},
  {y:"1996", t:"The English Patient"},
  {y:"1997", t:"Titanic"},
  {y:"1998", t:"Shakespeare in Love"},
  {y:"1999", t:"American Beauty"},
  {y:"2000", t:"Gladiator"},
  {y:"2001", t:"A Beautiful Mind"},
  {y:"2002", t:"Chicago"},
  {y:"2003", t:"The Lord of the Rings: The Return of the King"},
  {y:"2004", t:"Million Dollar Baby"},
  {y:"2005", t:"Crash"},
  {y:"2006", t:"The Departed"},
  {y:"2007", t:"No Country for Old Men"},
  {y:"2008", t:"Slumdog Millionaire"},
  {y:"2009", t:"The Hurt Locker"},
  {y:"2010", t:"The King's Speech"},
  {y:"2011", t:"The Artist"},
  {y:"2012", t:"Argo"},
  {y:"2013", t:"12 Years a Slave"},
  {y:"2014", t:"Birdman"},
  {y:"2015", t:"Spotlight"},
  {y:"2016", t:"Moonlight"},
  {y:"2017", t:"The Shape of Water"},
  {y:"2018", t:"Green Book"},
  {y:"2019", t:"Parasite"},
  {y:"2020", t:"Nomadland"},
  {y:"2021", t:"CODA"},
  {y:"2022", t:"Everything Everywhere All at Once"},
  {y:"2023", t:"Oppenheimer"},
  {y:"2024", t:"Anora"},
  {y:"2025", t:"One Battle After Another"}
].map((m,i)=>({...m, id:i}));

// A roleta só sorteia de 1970 pra frente — os IDs originais são preservados
// (mesmo índice do array histórico completo), então avaliações antigas
// salvas no navegador continuam batendo com o filme certo.
const MOVIES = ALL_OSCAR_WINNERS.filter(m => parseInt(String(m.y).slice(0,4), 10) >= 1970);

const DECADE_COLORS = {1970:'#f2b84b', 1980:'#f07ab4', 1990:'#aeacff', 2000:'#7fd3ac', 2010:'#78b8ff', 2020:'#ff9a76'};
function decadeOf(m){ return Math.floor(parseInt(String(m.y).slice(0,4),10)/10)*10; }

/* =====================================================
   Helpers gerais
===================================================== */
function escapeHtml(str){
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}
function truncate(str, max){
  if(!str) return '';
  if(str.length <= max) return str.trim();
  return str.slice(0, max).replace(/\s+\S*$/, '').trim() + '…';
}
function clampRating(v){
  if(v === '' || v === null || v === undefined) return null;
  let n = parseFloat(v);
  if(isNaN(n)) return null;
  n = Math.max(0, Math.min(10, n));
  return n;
}
function formatNum(n){
  if(n===null || n===undefined || isNaN(n)) return '—';
  const rounded = Math.round(n*100)/100;
  return String(rounded).replace('.', ',');
}
/* Aviso com "Desfazer" (remover/mover filme). Some sozinho em 6s;
   só um por vez — um novo substitui o anterior (que fica valendo). */
let undoToastTimer = null;
function showUndoToast(message, onUndo){
  let el = document.getElementById('undoToast');
  if(!el){
    el = document.createElement('div');
    el.id = 'undoToast';
    el.className = 'undo-toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.innerHTML = `
    <span class="undo-msg">${escapeHtml(message)}</span>
    <button type="button" class="undo-btn">${iconHtml('rotate-ccw')} Desfazer</button>
    <span class="undo-progress"></span>`;
  const hide = ()=>{ el.classList.remove('show'); clearTimeout(undoToastTimer); };
  el.querySelector('.undo-btn').addEventListener('click', ()=>{
    hide();
    playClick();
    onUndo();
  }, { once: true });
  clearTimeout(undoToastTimer);
  el.classList.remove('show');
  void el.offsetWidth; // reinicia a barrinha de tempo
  el.classList.add('show');
  undoToastTimer = setTimeout(hide, 6000);
}

// Dados mínimos pra buscar capa/sinopse de um registro do Diário/Watchlist
function lookupOf(e){
  return { id: e.id, t: e.title, y: e.year || '', tmdbId: e.tmdbId || null };
}
function iconHtml(name, cls){
  return `<svg class="icon${cls ? ' '+cls : ''}"><use href="#i-${name}"/></svg>`;
}
const posterPlaceholderHTML = `<div class="r-poster-placeholder">${iconHtml('clapperboard')}</div>`;

/* Capas leves. As capas que vocês enviaram ficam guardadas como texto
   (data:...base64) dentro do filme — cada uma com dezenas de KB. Colar
   esse texto na página a cada desenho das listas pesava muito. Aqui
   cada uma vira, uma vez só, um arquivo de imagem na memória (blob:),
   e a página só leva o endereço curto dele. As do TMDB usam um tamanho
   menor nas listas (a tela do filme continua com a grande). */
const blobPosterCache = new Map();
function posterSrc(src, size){
  if(!src) return src;
  src = String(src);
  if(src.startsWith('data:')){
    const comma = src.indexOf(',');
    if(comma < 0 || !/;base64$/i.test(src.slice(0, comma))) return src;
    let url = blobPosterCache.get(src);
    if(!url){
      try{
        const bin = atob(src.slice(comma + 1));
        const bytes = new Uint8Array(bin.length);
        for(let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        url = URL.createObjectURL(new Blob([bytes], { type: src.slice(5, comma).split(';')[0] || 'image/jpeg' }));
      }catch(e){ url = src; }
      blobPosterCache.set(src, url);
    }
    return url;
  }
  return size ? src.replace(/(image\.tmdb\.org\/t\/p\/)w\d+\//, `$1${size}/`) : src;
}

/* =====================================================
   Categorias de filme (usadas no Diário e na watchlist)
===================================================== */
const MOVIE_GENRES = [
  {id:'acao', icon:'swords', label:'Ação', color:'#ff3fb0'},
  {id:'aventura', icon:'compass', label:'Aventura', color:'#ff9d4d'},
  {id:'comedia', icon:'laugh', label:'Comédia', color:'#ffe14d'},
  {id:'drama', icon:'drama', label:'Drama', color:'#8b5cf6'},
  {id:'terror', icon:'ghost', label:'Terror', color:'#ff4d4d'},
  {id:'suspense', icon:'eye', label:'Suspense', color:'#a855f7'},
  {id:'ficcao', icon:'rocket', label:'Ficção Científica', color:'#2fe6d1'},
  {id:'fantasia', icon:'wand-2', label:'Fantasia', color:'#5eb8ff'},
  {id:'romance', icon:'heart', label:'Romance', color:'#ff6fa8'},
  {id:'animacao', icon:'palette', label:'Animação', color:'#4dff88'},
  {id:'documentario', icon:'camera', label:'Documentário', color:'#94a3b8'},
  {id:'musical', icon:'music', label:'Musical', color:'#ffcc4d'},
  {id:'biografia', icon:'book-open', label:'Biografia', color:'#b08968'},
  {id:'crime', icon:'fingerprint', label:'Crime', color:'#9f1239'},
  {id:'guerra', icon:'shield', label:'Guerra', color:'#7c8a4a'},
];
function genreById(id){ return MOVIE_GENRES.find(g => g.id === id) || null; }
// Lê os gêneros de um filme já normalizados em array — compatível com
// registros antigos que ainda tinham só "genre" (uma categoria só).
// Normaliza título pra comparação (ignora espaços extras, maiúsculas e acentos)
function normalizeTitle(t){
  return (t || '').trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

function entryGenres(e){
  if(!e) return [];
  if(Array.isArray(e.genres)) return e.genres.filter(Boolean);
  if(e.genre) return [e.genre];
  return [];
}
function genreChipsHtml(genreIds){
  return genreIds.map(genreById).filter(Boolean).map(g =>
    `<span class="m-genre-chip">${iconHtml(g.icon)}${escapeHtml(g.label)}</span>`
  ).join('');
}
// Gêneros como texto discreto ("Drama · Romance") nas listas
// Gêneros nas listas: ícone + nome, discretos; com 3 ou mais, só os ícones
function genreTextHtml(genreIds){
  const gs = genreIds.map(genreById).filter(Boolean);
  if(!gs.length) return '';
  const compact = gs.length > 2;
  return `<div class="m-genres-text${compact ? ' compact' : ''}">${gs.map(g =>
    `<span title="${escapeHtml(g.label)}">${iconHtml(g.icon)}${compact ? '' : escapeHtml(g.label)}</span>`).join('')}</div>`;
}
// Coluna da direita nos cards: média grande + uma barrinha de cada um
function scoreColHtml(media, p, j){
  const has = v => v !== null && v !== undefined && !isNaN(v);
  return `<div class="m-score${media === 10 ? ' perfect' : ''}${has(media) ? '' : ' empty'}">
    <strong>${has(media) ? formatNum(media) : '—'}</strong>
    <span class="m-score-bars" aria-hidden="true"><i class="p" style="--v:${has(p) ? p*10 : 0}%"></i><i class="j" style="--v:${has(j) ? j*10 : 0}%"></i></span>
  </div>`;
}
// "há 3 dias", "há 2 meses"…
const relFmt = new Intl.RelativeTimeFormat('pt-BR', { numeric:'auto' });
function relTime(ts){
  if(!ts) return '';
  const diff = (ts - Date.now()) / 1000;
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400]];
  for(const [u, sec] of units){
    if(Math.abs(diff) >= sec) return relFmt.format(Math.round(diff / sec), u);
  }
  return 'hoje';
}

// Fábrica de dropdown de categoria (usado como seletor em modais e como
// filtro em listas — funciona igual em qualquer dispositivo, sem
// depender de scroll horizontal por gesto).
function createGenreDropdown(mountEl, opts){
  const { allLabel, onSelect } = opts;
  // Texto do botão quando nada está escolhido (pode ser mais curto que a
  // opção "todos" do menu, pra caber na barra de filtros do celular).
  const buttonLabel = opts.buttonLabel || allLabel;
  mountEl.innerHTML = `
    <div class="genre-dropdown">
      <button type="button" class="genre-dropdown-btn">
        <span class="gd-label">${escapeHtml(buttonLabel)}</span>
        <span class="gd-arrow">▾</span>
      </button>
      <div class="genre-dropdown-menu"></div>
    </div>`;
  const root = mountEl.querySelector('.genre-dropdown');
  const btn = root.querySelector('.genre-dropdown-btn');
  const labelEl = root.querySelector('.gd-label');
  const menu = root.querySelector('.genre-dropdown-menu');
  let value = null;

  const allOpt = document.createElement('div');
  allOpt.className = 'gd-option';
  allOpt.dataset.genre = '';
  allOpt.textContent = allLabel;
  menu.appendChild(allOpt);
  MOVIE_GENRES.forEach(g=>{
    const opt = document.createElement('div');
    opt.className = 'gd-option';
    opt.dataset.genre = g.id;
    opt.innerHTML = `<span class="gd-name">${iconHtml(g.icon)}${escapeHtml(g.label)}</span>${iconHtml('check', 'gd-check')}`;
    menu.appendChild(opt);
  });
  allOpt.innerHTML = `${escapeHtml(allLabel)}${iconHtml('check', 'gd-check')}`;
  function setValue(v){
    value = v || null;
    const g = genreById(value);
    labelEl.innerHTML = g ? iconHtml(g.icon) + escapeHtml(g.label) : escapeHtml(buttonLabel);
    root.classList.toggle('has-value', !!g);
    [...menu.children].forEach(opt=>{
      opt.classList.toggle('active', (opt.dataset.genre || '') === (value || ''));
    });
  }
  [...menu.children].forEach(opt=>{
    opt.addEventListener('click', (ev)=>{
      ev.stopPropagation();
      setValue(opt.dataset.genre || null);
      root.classList.remove('open');
      if(onSelect) onSelect(value);
    });
  });
  btn.addEventListener('click', (ev)=>{
    ev.stopPropagation();
    document.querySelectorAll('.genre-dropdown.open').forEach(d=>{ if(d!==root) d.classList.remove('open'); });
    root.classList.toggle('open');
  });
  setValue(null);
  return { setValue, getValue: ()=>value, close: ()=> root.classList.remove('open') };
}

// Variante multi-seleção do dropdown de categoria — usada nos modais de
// adicionar/editar filme, pra poder marcar mais de um gênero (ex: Comédia
// + Romance). O menu fica aberto entre um clique e outro pra dar pra
// marcar vários de uma vez; fecha só ao clicar fora ou no botão.
function createGenreMultiPicker(mountEl){
  // Botões com ícone, de toque direto (sem menu). Marca quantos quiser.
  mountEl.innerHTML = '<div class="genre-picker"></div>';
  const wrap = mountEl.firstElementChild;
  let values = [];
  MOVIE_GENRES.forEach(g=>{
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'genre-pick';
    b.dataset.genre = g.id;
    b.innerHTML = `${iconHtml(g.icon)}<span>${escapeHtml(g.label)}</span>`;
    b.addEventListener('click', ()=>{
      const id = g.id;
      values = values.includes(id) ? values.filter(v => v !== id) : values.concat(id);
      refresh();
      playClick();
      if(navigator.vibrate) navigator.vibrate(6);
    });
    wrap.appendChild(b);
  });
  function refresh(){
    [...wrap.children].forEach(b => b.classList.toggle('active', values.includes(b.dataset.genre)));
  }
  function setValues(arr){
    values = Array.isArray(arr) ? arr.filter(Boolean) : [];
    refresh();
  }
  return { setValues, getValues: ()=> values.slice(), close: ()=>{} };
}

// Dropdown simples de opções (ex: ordenação), com o mesmo visual do de
// categoria — substitui fileiras de chips que ocupavam várias linhas.
function createOptionDropdown(mountEl, opts){
  const { options, icon, onSelect } = opts;
  mountEl.innerHTML = `
    <div class="genre-dropdown">
      <button type="button" class="genre-dropdown-btn">
        <span class="gd-label"></span>
        <span class="gd-arrow">▾</span>
      </button>
      <div class="genre-dropdown-menu"></div>
    </div>`;
  const root = mountEl.querySelector('.genre-dropdown');
  const btn = root.querySelector('.genre-dropdown-btn');
  const labelEl = root.querySelector('.gd-label');
  const menu = root.querySelector('.genre-dropdown-menu');
  let value = opts.value || options[0].id;

  options.forEach(o=>{
    const opt = document.createElement('div');
    opt.className = 'gd-option';
    opt.dataset.value = o.id;
    opt.textContent = o.label;
    opt.addEventListener('click', (ev)=>{
      ev.stopPropagation();
      setValue(o.id);
      root.classList.remove('open');
      if(onSelect) onSelect(value);
    });
    menu.appendChild(opt);
  });
  function setValue(v){
    value = v;
    const o = options.find(x => x.id === v) || options[0];
    labelEl.innerHTML = (icon ? iconHtml(icon) + ' ' : '') + escapeHtml(o.label);
    [...menu.children].forEach(el => el.classList.toggle('active', el.dataset.value === v));
  }
  btn.addEventListener('click', (ev)=>{
    ev.stopPropagation();
    document.querySelectorAll('.genre-dropdown.open').forEach(d=>{ if(d!==root) d.classList.remove('open'); });
    root.classList.toggle('open');
  });
  setValue(value);
  return { setValue, getValue: ()=>value };
}

document.addEventListener('click', ()=>{
  document.querySelectorAll('.genre-dropdown.open').forEach(d=> d.classList.remove('open'));
});
document.addEventListener('keydown', (e)=>{
  if(e.key === 'Escape'){
    document.querySelectorAll('.genre-dropdown.open').forEach(d=> d.classList.remove('open'));
  }
});

/* =====================================================
   Som (sintetizado via Web Audio — sem arquivos externos)
===================================================== */
const SOUND_KEY = 'cinema-pj-sound';
let soundOn = localStorage.getItem(SOUND_KEY) !== 'off';
let audioCtx = null;

function ensureAudioCtx(){
  const AC = window.AudioContext || window.webkitAudioContext;
  if(!AC) return null;
  if(!audioCtx) audioCtx = new AC();
  if(audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function playTone(freq, duration, opts){
  if(!soundOn) return;
  const ctx = ensureAudioCtx();
  if(!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = (opts && opts.type) || 'sine';
  o.frequency.value = freq;
  const vol = (opts && opts.vol) || 0.08;
  const now = ctx.currentTime;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(vol, now + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  o.connect(g);
  g.connect(ctx.destination);
  o.start(now);
  o.stop(now + duration + 0.03);
}
function playTick(){ playTone(1100, 0.045, {type:'square', vol:0.05}); }
function playClick(){ playTone(700, 0.05, {type:'sine', vol:0.04}); }
function playChime(){
  if(!soundOn) return;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i)=>{
    setTimeout(()=> playTone(freq, 0.35, {type:'triangle', vol:0.07}), i*90);
  });
}
// Agenda "tiques" com intervalo crescente, imitando a desaceleração da roleta.
function scheduleTicks(totalDuration){
  let elapsed = 0;
  let interval = 55;
  function tick(){
    if(elapsed >= totalDuration) return;
    playTick();
    interval *= 1.055;
    elapsed += interval;
    setTimeout(tick, interval);
  }
  setTimeout(tick, interval);
}

/* =====================================================
   Persistência da Roleta (localStorage)
===================================================== */
const STORAGE_KEY = "oscar-roleta-dados";
const OLD_STORAGE_KEY = "oscar-roleta-assistidos"; // versão anterior, só com watched

function loadData(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(raw) return JSON.parse(raw);
  }catch(e){}
  try{
    const old = JSON.parse(localStorage.getItem(OLD_STORAGE_KEY) || "[]");
    const migrated = {};
    old.forEach(id => { migrated[id] = { watched:true, paulo:null, julia:null }; });
    return migrated;
  }catch(e){ return {}; }
}
/* Guardar no aparelho NUNCA pode travar um botão. O navegador dá só uns
   5 MB pra isso, e as capas enviadas + os caches enchem rápido. Quando
   enche, a gravação dá erro — e antes o botão parava no meio (não fechava,
   não mandava pra nuvem). Agora: se não couber, apaga os caches (sinopses,
   onde assistir, detalhes — tudo baixa de novo) e tenta outra vez; se ainda
   assim não couber, segue em frente: a nuvem continua com tudo. */
var localCachesOff = false; // var: usada pelos caches antes desta linha rodar
let storageFullWarned = false;
const FREEABLE_LOCAL_KEYS = ['oscar-roleta-wiki-cache', 'cinema-pj-details', 'cinema-pj-providers', 'cinema-pj-stream-catalog'];
function storeLocal(key, value){
  try{
    localStorage.setItem(key, typeof value === 'function' ? value() : value);
    return true;
  }catch(e){}
  // Sem espaço: os caches saem (e param de ser gravados nesta visita)
  localCachesOff = true;
  FREEABLE_LOCAL_KEYS.forEach(k => { try{ localStorage.removeItem(k); }catch(e){} });
  try{
    localStorage.setItem(key, typeof value === 'function' ? value() : value);
    return true;
  }catch(e){
    if(!storageFullWarned){
      storageFullWarned = true;
      console.warn('Armazenamento do aparelho cheio — salvando só na nuvem', key, e);
    }
    return false;
  }
}

function saveData(changedId){
  storeLocal(STORAGE_KEY, ()=> JSON.stringify(data));
  if(!cloudEnabled) return;
  if(changedId === undefined){
    setDoc(roletaDocRef, { watched: data }).catch(err => logCloudError('Falha ao sincronizar roleta', err));
  } else {
    const value = data[changedId] !== undefined ? data[changedId] : deleteField();
    updateDoc(roletaDocRef, { [`watched.${changedId}`]: value }).catch(err => logCloudError('Falha ao sincronizar filme', err));
  }
}
let data = loadData();

function isWatched(id){ return !!(data[id] && data[id].watched); }
function getRating(id, who){ return data[id] ? data[id][who] : null; }
function watchedCount(){ return MOVIES.filter(m => isWatched(m.id)).length; }

/* =====================================================
   TMDB — busca de filmes, capas, sinopses e onde assistir.
   A chave é colada pelo casal na tela de Configurações e fica
   guardada na nuvem (config/app), fora do código público.
   Aceita tanto a "Chave da API" (v3) quanto o "Token de
   leitura" (v4, começa com eyJ). Sem chave, tudo continua
   funcionando pela Wikipédia como antes.
===================================================== */
const TMDB_KEY_STORAGE = 'cinema-pj-tmdb-key';
const TMDB_IMG = 'https://image.tmdb.org/t/p/';
let tmdbKey = localStorage.getItem(TMDB_KEY_STORAGE) || '';
const configDocRef = doc(db, 'config', 'app');

function tmdbEnabled(){ return !!tmdbKey; }

async function tmdbFetch(path, params, keyOverride){
  const key = keyOverride || tmdbKey;
  const url = new URL('https://api.themoviedb.org/3' + path);
  Object.entries(params || {}).forEach(([k,v])=>{ if(v !== undefined && v !== null && v !== '') url.searchParams.set(k, v); });
  const headers = { accept: 'application/json' };
  if(key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
  else url.searchParams.set('api_key', key);
  const res = await fetch(url, { headers });
  if(!res.ok) throw new Error('TMDB ' + res.status);
  return res.json();
}

function tmdbPoster(path, size){ return path ? TMDB_IMG + (size || 'w500') + path : null; }
function tmdbYear(r){ return (r && r.release_date || '').slice(0,4); }

// Gêneros do TMDB → categorias do app (os que não têm par ficam de fora)
const TMDB_GENRE_MAP = {
  28:'acao', 12:'aventura', 16:'animacao', 35:'comedia', 80:'crime',
  99:'documentario', 18:'drama', 14:'fantasia', 27:'terror', 10402:'musical',
  9648:'suspense', 53:'suspense', 10749:'romance', 878:'ficcao', 10752:'guerra',
};
function mapTmdbGenres(ids){
  return [...new Set((ids || []).map(id => TMDB_GENRE_MAP[id]).filter(Boolean))];
}

// Sinopse curta: só o enredo. Tira frases "sobre o filme" (quem dirige,
// quem atua, prêmios…) e corta em até ~2 frases.
const ABOUT_FILM_RE = /(é|foi) (um|uma) (filme|longa|curta|comédia|drama|animação|thriller|documentário|musical|filme)|dirigid[oa] por|estrelad[oa] por|protagonizad[oa] por|escrit[oa] e dirigid|roteiro de|atua(m|ção|ções)|interpreta(do|da|m)? por|no papel de|elenco|bilheteria|indicad[oa]s? ao|vencedor(a)? d[oe]|premiad[oa]|aclamad[oa]|magistral|com (direção|atuações)|longa-metragem/i;
function shortSynopsis(text, max){
  max = max || 240;
  let t = String(text || '').replace(/\s+/g, ' ').trim();
  if(!t) return '';
  const sentences = (t.match(/[^.!?…]+(?:[.!?…]+["”’»)]*|$)/g) || [t]).map(x => x.trim()).filter(Boolean);
  const plot = sentences.filter(x => !ABOUT_FILM_RE.test(x));
  if(!plot.length) return '';
  let out = '';
  for(const x of plot){
    if(out && (out + ' ' + x).length > max) break;
    out = out ? out + ' ' + x : x;
  }
  if(out.length > max + 60) out = out.slice(0, max).replace(/[\s,;:]+\S*$/, '') + '…';
  return out;
}

// Escolhe o resultado certo da busca (antes ia sempre o primeiro, e às
// vezes vinha outro filme). Nome igual e ano batendo valem mais.
function normTmdb(t){ return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
// Compara sem artigo no começo ("A Odisseia" = "Odisseia", "The Batman" = "Batman")
function cmpTitle(t){ return normTmdb(t).replace(/^(a|o|as|os|um|uma|the|an|el|la|los|las|le|les)\s+/, ''); }
function bestTmdbMatch(results, title, year){
  const want = cmpTitle(title);
  const list = (results || []).slice(0, 12);
  const isExact = r => [cmpTitle(r.title), cmpTitle(r.original_title)].includes(want);
  let best = null, bestScore = -1;
  list.forEach((r, i)=>{
    const names = [cmpTitle(r.title), cmpTitle(r.original_title)];
    const y = parseInt(tmdbYear(r), 10);
    let score = 0;
    if(names.includes(want)) score += 4;
    else if(names.some(n => n && (n.startsWith(want) || want.startsWith(n)))) score += 1.5;
    if(year && y){
      const d = Math.abs(y - parseInt(year, 10));
      score += d === 0 ? 2.5 : d === 1 ? 1.5 : 0;
    }
    if(r.poster_path) score += .4;
    // Sem ano pra desempatar, o filme mais conhecido pesa bem mais
    score += Math.min(year ? 1 : 2.5, Math.log10(1 + (r.vote_count || 0)) / (year ? 4 : 1.6));
    score -= i * .05;
    if(score > bestScore){ bestScore = score; best = r; }
  });
  if(!best) return null;
  const exact = isExact(best);
  let confident = exact || bestScore >= 4;
  if(!year && exact){
    // Sem ano: só confia se nenhum outro filme com o mesmo nome for mais conhecido
    const rival = list.some(r => r !== best && isExact(r) && (r.vote_count || 0) >= (best.vote_count || 0) * .5);
    if(rival) confident = false;
  }
  return { r: best, confident };
}

async function tmdbSearch(query, year){
  const params = { query, language:'pt-BR', region:'BR', include_adult:'false' };
  let json = await tmdbFetch('/search/movie', year ? { ...params, year } : params);
  if(year && !(json.results || []).length) json = await tmdbFetch('/search/movie', params);
  return json.results || [];
}

// Onde assistir no Brasil (dados do JustWatch via TMDB). Guarda por 12h
// pra não buscar de novo a cada abertura.
const PROVIDERS_CACHE_KEY = 'cinema-pj-providers';
const PROVIDERS_TTL = 12 * 3600 * 1000;
let providersCache = {};
try{ providersCache = JSON.parse(localStorage.getItem(PROVIDERS_CACHE_KEY) || '{}'); }catch(e){ providersCache = {}; }

async function tmdbProviders(tmdbId){
  const hit = providersCache[tmdbId];
  if(hit && Date.now() - hit.at < PROVIDERS_TTL) return hit.data;
  const json = await tmdbFetch(`/movie/${tmdbId}/watch/providers`);
  const data = (json.results && json.results.BR) || null;
  providersCache[tmdbId] = { at: Date.now(), data };
  if(!localCachesOff) try{ localStorage.setItem(PROVIDERS_CACHE_KEY, JSON.stringify(providersCache)); }catch(e){}
  return data;
}

// Detalhes extras do TMDB pra tela do filme (imagem larga, duração e
// slogan). Guarda por 30 dias — isso quase nunca muda.
const DETAILS_CACHE_KEY = 'cinema-pj-details';
const DETAILS_TTL = 30 * 24 * 3600 * 1000;
let detailsCache = {};
try{ detailsCache = JSON.parse(localStorage.getItem(DETAILS_CACHE_KEY) || '{}'); }catch(e){ detailsCache = {}; }

async function tmdbDetails(tmdbId){
  const hit = detailsCache[tmdbId];
  if(hit && Date.now() - hit.at < DETAILS_TTL) return hit.data;
  const r = await tmdbFetch(`/movie/${tmdbId}`, { language:'pt-BR' });
  const data = { backdrop: r.backdrop_path || null, runtime: r.runtime || null, tagline: r.tagline || null };
  detailsCache[tmdbId] = { at: Date.now(), data };
  if(!localCachesOff) try{ localStorage.setItem(DETAILS_CACHE_KEY, JSON.stringify(detailsCache)); }catch(e){}
  return data;
}
function formatRuntime(min){
  if(!min) return '';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}h${m ? ' ' + String(m).padStart(2, '0') + 'min' : ''}` : `${m}min`;
}

// Descobre o id do TMDB de um filme (direto, se já tiver; senão pela busca
// que também alimenta capa/sinopse) e desenha "onde assistir" no container.
// wrapperEl (opcional) é o bloco inteiro que some quando não há o que mostrar.
async function renderProviders(container, movieLike, wrapperEl){
  const wrap = wrapperEl || container;
  const show = (on)=>{ wrap.style.display = on ? '' : 'none'; };
  if(!tmdbEnabled()){ container.innerHTML = ''; show(false); return; }
  show(true);
  container.innerHTML = '<div class="prov-loading"><div class="skeleton-line" style="width:60%"></div><div class="skeleton-line" style="width:40%"></div></div>';
  const token = (container._provToken = {});
  try{
    let tmdbId = movieLike.tmdbId;
    if(!tmdbId){
      const info = await getMovieInfo(movieLike);
      tmdbId = info && info.tmdbId;
    }
    if(container._provToken !== token) return;
    if(!tmdbId){ container.innerHTML = ''; show(false); return; }
    const data = await tmdbProviders(tmdbId);
    if(container._provToken !== token) return;
    container.innerHTML = providersHtml(data);
  }catch(err){
    if(container._provToken !== token) return;
    container.innerHTML = '<p class="prov-empty">Não deu pra consultar onde assistir agora.</p>';
  }
}

function providersHtml(data){
  const groups = [
    ['flatrate', 'No streaming'],
    ['free', 'Grátis'],
    ['ads', 'Grátis com anúncios'],
    ['rent', 'Aluguel'],
    ['buy', 'Compra'],
  ];
  const seen = new Set();
  const rows = [];
  groups.forEach(([key, label])=>{
    const list = ((data && data[key]) || [])
      .sort((a,b) => a.display_priority - b.display_priority)
      .filter(p => { const k = key + p.provider_id; if(seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, 6);
    if(!list.length) return;
    rows.push(`
      <div class="prov-group">
        <span class="prov-label">${label}</span>
        <div class="prov-list">${list.map(p => `
          <span class="prov-chip" title="${escapeHtml(p.provider_name)}">
            <img src="${TMDB_IMG}w92${p.logo_path}" alt="" loading="lazy">${escapeHtml(p.provider_name)}
          </span>`).join('')}
        </div>
      </div>`);
  });
  if(!rows.length){
    return '<p class="prov-empty">Não está em nenhum streaming no Brasil agora.</p>';
  }
  const link = data && data.link ? `<a class="prov-link" href="${data.link}" target="_blank" rel="noopener">Ver links ↗</a>` : '';
  return rows.join('') + `<div class="prov-credit">Dados do JustWatch ${link}</div>`;
}

/* =====================================================
   Cor da capa — tira a cor mais marcante do pôster pra tingir
   a tela do filme e o resultado da roleta. Se a imagem não
   deixar ler os pixels (CORS) ou for quase cinza, fica o
   visual padrão.
===================================================== */
const posterColorCache = new Map();
const posterColorDone = new Map(); // cores já calculadas (dá pra usar na hora)

// A cor é a mesma em qualquer tamanho da capa do TMDB: guarda por uma
// chave sem o tamanho e calcula a partir da menor (carrega mais rápido)
function colorKey(src){ return src ? String(src).replace(/(image\.tmdb\.org\/t\/p\/)w\d+\//, '$1w185/') : src; }
function posterColor(src){
  if(!src) return Promise.resolve(null);
  src = colorKey(src);
  if(posterColorCache.has(src)) return posterColorCache.get(src);
  const job = new Promise((resolve)=>{
    const img = new Image();
    if(!src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = ()=>{
      try{
        const w = 24, h = 36;
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, w, h);
        const px = ctx.getImageData(0, 0, w, h).data;
        // Agrupa por faixa de matiz e pontua por saturação (cores vivas e
        // nem muito escuras nem muito claras pesam mais)
        const buckets = new Map();
        for(let i = 0; i < px.length; i += 4){
          const [hh, s, l] = rgbToHsl(px[i], px[i+1], px[i+2]);
          if(l < .12 || l > .9 || s < .18) continue;
          const score = s * (1 - Math.abs(l - .5) * 1.4);
          const key = Math.round(hh * 18) % 18;
          const b = buckets.get(key) || { score:0, r:0, g:0, b:0 };
          b.score += score; b.r += px[i]*score; b.g += px[i+1]*score; b.b += px[i+2]*score;
          buckets.set(key, b);
        }
        let best = null;
        buckets.forEach(b => { if(!best || b.score > best.score) best = b; });
        if(!best || best.score < 1.5){ resolve(null); return; }
        const [hh, s] = rgbToHsl(best.r/best.score, best.g/best.score, best.b/best.score);
        const hue = Math.round(hh * 360);
        const sat = Math.round(Math.min(.9, Math.max(.5, s)) * 100);
        resolve({
          accent: `hsl(${hue} ${sat}% 66%)`,
          deep: `hsl(${hue} ${Math.round(sat*.75)}% 17%)`,
          glow: `hsl(${hue} ${sat}% 55% / .45)`,
        });
      }catch(e){ resolve(null); } // imagem sem permissão de leitura
    };
    img.onerror = ()=> resolve(null);
    img.src = src;
  });
  posterColorCache.set(src, job);
  job.then(c => posterColorDone.set(src, c));
  return job;
}

function rgbToHsl(r, g, b){
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if(max === min) return [0, 0, l];
  const d = max - min;
  const s = l > .5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if(max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if(max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

// Pinta um elemento com a cor da capa (variáveis --tint, --tint-deep, --tint-glow)
function applyTint(el, src){
  if(!el) return;
  const token = (el._tintToken = {});
  if(!src){ clearTint(el); return; }
  const paint = c => {
    if(el._tintToken !== token) return;
    if(!c){ clearTint(el); return; }
    el.style.setProperty('--tint', c.accent);
    el.style.setProperty('--tint-deep', c.deep);
    el.style.setProperty('--tint-glow', c.glow);
    el.classList.add('tinted');
  };
  if(posterColorDone.has(colorKey(src))) paint(posterColorDone.get(colorKey(src)));
  else posterColor(src).then(paint);
}
function clearTint(el){
  el.classList.remove('tinted');
  el.style.removeProperty('--tint');
  el.style.removeProperty('--tint-deep');
  el.style.removeProperty('--tint-glow');
}

/* =====================================================
   Sugestões enquanto digita o nome do filme: filmes que já
   estão no Diário (quando faz sentido) + resultados do TMDB,
   com capa e ano pra não ter dúvida de qual é qual.
===================================================== */
function attachMovieSuggest(inputEl, listEl, opts){
  const { localItems, onPickLocal, onPickTmdb, onInput } = opts;
  let timer = null;
  let seq = 0;

  function hide(){
    clearTimeout(timer);
    seq++;
    listEl.innerHTML = '';
    listEl.classList.remove('open');
  }

  function addHeader(text){
    const h = document.createElement('div');
    h.className = 'suggest-head';
    h.textContent = text;
    listEl.appendChild(h);
  }
  function addItem({ thumb, title, sub, badge, onPick }){
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'suggest-item';
    item.innerHTML = `
      <span class="suggest-thumb">${thumb ? `<img src="${thumb}" alt="" loading="lazy" onerror="this.remove()">` : iconHtml('clapperboard')}</span>
      <span class="suggest-text">
        <span class="suggest-title">${escapeHtml(title)}</span>
        ${sub ? `<span class="suggest-sub">${escapeHtml(sub)}</span>` : ''}
      </span>
      ${badge ? `<span class="suggest-media">${badge}</span>` : ''}`;
    item.addEventListener('click', (ev)=>{
      ev.stopPropagation();
      hide();
      onPick();
    });
    listEl.appendChild(item);
  }

  function render(locals, results, loading){
    listEl.innerHTML = '';
    if(locals.length){
      addHeader('No nosso diário');
      locals.forEach(e => addItem({
        thumb: e.poster || null,
        title: e.title,
        sub: e.year || '',
        badge: computeMedia(e) != null ? formatNum(computeMedia(e)) : '',
        onPick: ()=> onPickLocal(e),
      }));
    }
    if(results.length){
      addHeader('Do TMDB');
      results.forEach(r => {
        const year = tmdbYear(r);
        const original = r.original_title && r.original_title !== r.title ? r.original_title : '';
        addItem({
          thumb: tmdbPoster(r.poster_path, 'w92'),
          title: r.title,
          sub: [year, original].filter(Boolean).join(' · '),
          onPick: ()=> onPickTmdb(r),
        });
      });
    }
    if(loading){
      const l = document.createElement('div');
      l.className = 'suggest-loading';
      l.textContent = 'Buscando no TMDB…';
      listEl.appendChild(l);
    }
    listEl.classList.toggle('open', listEl.children.length > 0);
  }

  function update(){
    const raw = inputEl.value.trim();
    const q = normalizeTitle(raw);
    const locals = (localItems && q) ? localItems(q) : [];
    clearTimeout(timer);
    const my = ++seq;
    if(!tmdbEnabled() || raw.length < 2){ render(locals, [], false); return; }
    render(locals, [], true);
    timer = setTimeout(async ()=>{
      try{
        const results = (await tmdbSearch(raw)).slice(0, 6);
        if(my === seq) render(locals, results, false);
      }catch(e){
        if(my === seq) render(locals, [], false);
      }
    }, 320);
  }

  inputEl.addEventListener('input', ()=>{
    if(onInput) onInput();
    update();
  });
  const overlay = inputEl.closest('.modal-overlay');
  if(overlay) overlay.addEventListener('click', (e)=>{ if(!e.target.closest('.suggest-wrap')) hide(); });
  return { hide };
}

// Texto de ajuda embaixo do nome do filme nos formulários
function updateTmdbHints(){
  document.querySelectorAll('.tmdb-hint').forEach(el=>{
    el.innerHTML = tmdbEnabled()
      ? 'Digite e escolha uma sugestão pra puxar capa, ano e sinopse.'
      : 'Quer sugestões com capa automática? <button type="button" class="link-btn" data-open-settings>Ative o TMDB</button>.';
  });
}

/* =====================================================
   Cache de capas/sinopses via Wikipédia (compartilhado
   pela Roleta e pelo Diário)
===================================================== */
const WIKI_CACHE_KEY = "oscar-roleta-wiki-cache";
let wikiCache = {};
try{ wikiCache = JSON.parse(localStorage.getItem(WIKI_CACHE_KEY) || "{}"); }catch(e){ wikiCache = {}; }
function saveWikiCache(){
  if(localCachesOff) return;
  try{ localStorage.setItem(WIKI_CACHE_KEY, JSON.stringify(wikiCache)); }catch(e){}
}

// Nomes de seção onde a Wikipédia costuma colocar o enredo de verdade
// (o resumo da história), diferente do parágrafo de abertura do artigo
// que só fala nacionalidade/direção/elenco/lançamento.
const WIKI_PLOT_SECTION_NAMES = {
  pt: /^(sinopse|enredo|trama|premissa)$/i,
  en: /^(plot|synopsis|premise)$/i,
};

// Busca a seção de enredo/sinopse de uma página já resolvida e devolve
// só o texto puro (sem links, notas de rodapé, links de "editar" etc).
async function fetchWikiPlot(lang, pageTitle){
  try{
    const secUrl = `https://${lang}.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(pageTitle)}&prop=sections&format=json&origin=*`;
    const secRes = await fetch(secUrl);
    if(!secRes.ok) return null;
    const secJson = await secRes.json();
    const sections = (secJson.parse && secJson.parse.sections) || [];
    const pattern = WIKI_PLOT_SECTION_NAMES[lang] || WIKI_PLOT_SECTION_NAMES.en;
    const match = sections.find(s => pattern.test((s.line || '').replace(/<[^>]+>/g, '').trim()));
    if(!match) return null;

    const textUrl = `https://${lang}.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(pageTitle)}&section=${match.index}&prop=text&format=json&origin=*`;
    const textRes = await fetch(textUrl);
    if(!textRes.ok) return null;
    const textJson = await textRes.json();
    const html = textJson.parse && textJson.parse.text && textJson.parse.text['*'];
    if(!html) return null;

    const div = document.createElement('div');
    div.innerHTML = html;
    div.querySelectorAll('.mw-editsection, .mw-heading, h2, h3, h4, table, sup, style, script').forEach(el => el.remove());
    const plot = (div.textContent || '').replace(/\s+/g, ' ').trim();
    return plot.length > 20 ? plot : null;
  }catch(e){
    return null;
  }
}

async function fetchFromWiki(lang, title, year){
  const query = year ? `${title} ${year}` : title;
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=1&prop=extracts%7Cpageimages&exintro=1&explaintext=1&exchars=500&piprop=original&format=json&origin=*`;
  const res = await fetch(url);
  if(!res.ok) throw new Error('wiki http error');
  const json = await res.json();
  const pages = json.query && json.query.pages;
  if(!pages) return null;
  const page = Object.values(pages)[0];
  if(!page || !page.extract || page.extract.length < 20) return null;

  // O parágrafo de abertura (page.extract) só serve aqui pra confirmar que
  // achamos a página certa — o que mostramos de fato é o enredo/sinopse.
  const plot = await fetchWikiPlot(lang, page.title);

  return {
    found:true,
    title: page.title,
    extract: plot,
    image: page.original ? page.original.source : null,
    lang
  };
}

async function getMovieInfo(movie){
  // Série da linha do tempo da Marvel: sinopse da temporada, não de um filme
  const mcuInfo = await mcuSeriesInfo(movie);
  if(mcuInfo) return mcuInfo;
  // Só confia no cache quando ele já tem capa E sinopse de verdade — uma
  // busca que falhou ou não achou algum dos dois não deve ficar presa em
  // cache pra sempre, senão o filme nunca mais mostra isso depois de um
  // primeiro tropeço (rede lenta, página errada casada na Wikipédia, etc).
  const cached = wikiCache[movie.id];
  // Título com ano grudado ("Soul - 2020", "Duna (2021)"): separa os dois
  const tailYear = String(movie.t || '').match(/\s*(?:[-–]|\(|\[)\s*((?:19|20)\d{2})\s*[)\]]?\s*$/);
  const cleanTitle = tailYear && tailYear.index > 0 ? movie.t.slice(0, tailYear.index).trim() : movie.t;
  const yearMatch = String(movie.y || '').match(/\d{4}/);
  const searchYear = yearMatch ? yearMatch[0] : (tailYear && tailYear.index > 0 ? tailYear[1] : '');

  // Com o TMDB ativado ele tem prioridade (capa oficial, sinopse em PT e o
  // id pra "onde assistir"). Resultados antigos da Wikipédia no cache são
  // trocados na primeira vez que o filme aparece.
  if(tmdbEnabled()){
    if(cached && cached.source === 'tmdb' && cached.v === 3 && (!movie.tmdbId || cached.tmdbId === movie.tmdbId)) return cached;
    try{
      let r = null, confident = true;
      if(movie.tmdbId){
        r = await tmdbFetch(`/movie/${movie.tmdbId}`, { language:'pt-BR' });
      } else {
        const m = bestTmdbMatch(await tmdbSearch(cleanTitle, searchYear), cleanTitle, searchYear);
        if(m){ r = m.r; confident = m.confident; }
      }
      if(r){
        const info = {
          v: 3,
          found: true,
          source: 'tmdb',
          title: r.title,
          extract: r.overview || null,
          image: tmdbPoster(r.poster_path),
          tmdbId: r.id,
          year: tmdbYear(r),
          genres: mapTmdbGenres(r.genre_ids || (r.genres || []).map(g => g.id)),
          confident,
          lang: 'tmdb',
        };
        wikiCache[movie.id] = info;
        saveWikiCache();
        return info;
      }
    }catch(e){ /* cai pra Wikipédia */ }
  }

  if(cached && cached.image && cached.extract) return cached;
  let info = null;
  try{ info = await fetchFromWiki('pt', movie.t, searchYear); }catch(e){ info = null; }
  if(!info){
    try{ info = await fetchFromWiki('en', movie.t, searchYear); }catch(e){ info = null; }
  }
  const result = info || { found:false };
  wikiCache[movie.id] = result;
  saveWikiCache();
  return result;
}

function handlePosterError(imgEl){
  imgEl.outerHTML = posterPlaceholderHTML;
}
// exposto no escopo global porque é chamado via atributo onerror="" inline
window.handlePosterError = handlePosterError;

// Carrega o pôster de forma preguiçosa (só busca quando o card entra na tela)
function lazyLoadPoster(wrapEl, movieLike, imgClass){
  const obs = new IntersectionObserver((entries, o)=>{
    entries.forEach(en=>{
      if(!en.isIntersecting) return;
      o.unobserve(en.target);
      getMovieInfo(movieLike).then(info=>{
        if(info && info.found && info.image){
          wrapEl.innerHTML = `<img class="${imgClass}" src="${posterSrc(info.image, imgClass === 'm-poster-img' ? 'w185' : 'w342')}" decoding="async" alt="${escapeHtml(movieLike.t)}" loading="lazy" onerror="handlePosterError(this)">`;
        } else {
          wrapEl.innerHTML = posterPlaceholderHTML;
        }
      }).catch(()=>{ wrapEl.innerHTML = posterPlaceholderHTML; });
    });
  }, {rootMargin:'200px'});
  obs.observe(wrapEl);
}

/* =====================================================
   ROLETA DE PÔSTERES — componente único das duas roletas.
   Uma fileira de capas passa pela moldura central e vai
   desacelerando até parar no sorteado. O do meio fica em
   destaque e os vizinhos diminuem conforme se afastam.
   Dá pra arrastar com o dedo pra espiar; um arremesso
   forte gira de verdade. Tudo com transform/opacity.
===================================================== */
const N = MOVIES.length;

function createReel(root, opts){
  root.innerHTML = `
    <div class="reel-glow"></div>
    <div class="reel-window"><div class="reel-strip"></div></div>
    <div class="reel-frame"><span></span></div>`;
  const win = root.querySelector('.reel-window');
  const strip = root.querySelector('.reel-strip');
  let items = [], cells = [], x = 0, cellW = 140, raf = null, busy = false;
  let lastTickIdx = null, lastTickAt = 0;

  function measure(){
    const first = cells[0];
    if(first && first.offsetWidth) cellW = first.offsetWidth;
  }
  function offsetFor(i){ return win.clientWidth / 2 - (i * cellW + cellW / 2); }
  function centerIndex(){ return Math.round((win.clientWidth / 2 - x - cellW / 2) / cellW); }

  function paint(){
    strip.style.transform = `translate3d(${x}px,0,0)`;
    const mid = win.clientWidth / 2;
    for(let i = 0; i < cells.length; i++){
      const c = i * cellW + cellW / 2 + x;
      const d = Math.abs(c - mid) / cellW;
      if(d > 3.2){ cells[i].style.opacity = '0'; continue; }
      const dd = Math.min(d, 2.6);
      cells[i].style.transform = `scale(${(1 - dd * .15).toFixed(4)})`;
      cells[i].style.opacity = (1 - Math.min(d, 2.6) * .3).toFixed(3);
    }
    const idx = centerIndex();
    if(busy && idx !== lastTickIdx){
      lastTickIdx = idx;
      const now = performance.now();
      if(now - lastTickAt > 45){ lastTickAt = now; playTick(); }
    }
  }

  function build(list){
    items = list;
    strip.innerHTML = '';
    cells = list.map(item=>{
      const cell = document.createElement('div');
      cell.className = 'reel-cell';
      const badge = opts.badgeOf ? opts.badgeOf(item) : '';
      cell.innerHTML = `
        <div class="reel-poster">
          <span class="reel-ph">${escapeHtml(opts.titleOf(item))}</span>
        </div>
        ${badge ? `<div class="reel-badge">${badge}</div>` : ''}`;
      strip.appendChild(cell);
      const posterEl = cell.querySelector('.reel-poster');
      opts.posterOf(item).then(src=>{
        if(src) posterEl.insertAdjacentHTML('beforeend', `<img src="${src}" alt="" draggable="false" onerror="this.remove()">`);
      }).catch(()=>{});
      return cell;
    });
    measure();
  }

  function setWinner(i){
    root.classList.toggle('has-winner', i != null);
    cells.forEach((c, k) => c.classList.toggle('winner', k === i));
  }

  // Fileira parada, com o item `center` na moldura
  function idle(list, center, winner){
    if(raf){ cancelAnimationFrame(raf); raf = null; }
    busy = false;
    build(list);
    x = offsetFor(center);
    paint();
    setWinner(winner ? center : null);
  }
  function relayout(){
    if(busy || !cells.length) return;
    measure();
    x = offsetFor(Math.max(0, Math.min(cells.length - 1, centerIndex())));
    paint();
  }

  // Anima x até `to` (com passadinha e volta), devolve uma Promise
  function animateTo(to, duration){
    return new Promise(resolve=>{
      if(duration < 50){ x = to; paint(); resolve(); return; }
      const from = x;
      const dir = Math.sign(to - from) || -1;
      const over = to + dir * cellW * (.18 + Math.random() * .22); // passa um pouquinho
      const t1 = duration * .86, t2 = duration - t1;
      const start = performance.now();
      const easeOut = t => 1 - Math.pow(1 - t, 4.2);
      const easeInOut = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;
      const step = (now)=>{
        const e = now - start;
        if(e < t1) x = from + (over - from) * easeOut(e / t1);
        else if(e < duration) x = over + (to - over) * easeInOut((e - t1) / t2);
        else x = to;
        paint();
        if(e < duration) raf = requestAnimationFrame(step);
        else { raf = null; resolve(); }
      };
      raf = requestAnimationFrame(step);
    });
  }

  // Gira: começa pelas capas que já estão na tela e para no sorteado
  async function spin(pool, picked, pickFiller){
    if(busy) return null;
    busy = true;
    root.classList.add('spinning');
    setWinner(null);
    const cur = Math.max(0, Math.min(cells.length - 1, centerIndex()));
    const lead = [];
    for(let i = cur - 2; i <= cur + 2; i++) lead.push(items[i] || pickFiller());
    const RUN = 26 + Math.floor(Math.random() * 6);
    const middle = Array.from({ length: RUN }, pickFiller);
    const tail = Array.from({ length: 4 }, pickFiller);
    const list = lead.concat(middle, [picked], tail);
    const winIndex = lead.length + RUN;
    build(list);
    x = offsetFor(2);
    paint();
    lastTickIdx = centerIndex();
    await animateTo(offsetFor(winIndex), 5200);
    busy = false;
    root.classList.remove('spinning');
    setWinner(winIndex);
    return cells[winIndex];
  }

  // Arrastar com o dedo (ou mouse): espia a fileira; arremesso forte gira
  let drag = null;
  win.addEventListener('pointerdown', (e)=>{
    if(busy || !cells.length || e.button > 0) return;
    if(raf){ cancelAnimationFrame(raf); raf = null; }
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: x, moved: false, hist: [[e.timeStamp, e.clientX]] };
  });
  win.addEventListener('pointermove', (e)=>{
    if(!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if(!drag.moved){
      if(Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8){ drag = null; return; }
      if(Math.abs(dx) < 6) return;
      drag.moved = true;
      root.classList.add('dragging');
      try{ win.setPointerCapture(e.pointerId); }catch(err){}
    }
    const minX = offsetFor(cells.length - 1), maxX = offsetFor(0);
    let nx = drag.x0 + dx;
    if(nx > maxX) nx = maxX + (nx - maxX) * .35;
    if(nx < minX) nx = minX + (nx - minX) * .35;
    x = nx;
    paint();
    drag.hist.push([e.timeStamp, e.clientX]);
    if(drag.hist.length > 6) drag.hist.shift();
  });
  const endDrag = (e)=>{
    if(!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    root.classList.remove('dragging');
    if(!d.moved) return;
    const h = d.hist, a = h[0], b = h[h.length - 1];
    const v = (b[1] - a[1]) / Math.max(1, b[0] - a[0]); // px/ms
    if(Math.abs(v) > 1.1 && opts.onFling){ opts.onFling(); return; }
    // encaixa no mais próximo, levando a inércia em conta
    const target = Math.max(0, Math.min(cells.length - 1, Math.round((win.clientWidth / 2 - (x + v * 160) - cellW / 2) / cellW)));
    const from = x, to = offsetFor(target), start = performance.now(), dur = 420;
    const step = (now)=>{
      const t = Math.min(1, (now - start) / dur);
      x = from + (to - from) * (1 - Math.pow(1 - t, 3));
      paint();
      if(t < 1) raf = requestAnimationFrame(step); else raf = null;
    };
    raf = requestAnimationFrame(step);
  };
  win.addEventListener('pointerup', endDrag);
  win.addEventListener('pointercancel', endDrag);
  // toque num pôster de lado traz ele pro centro
  win.addEventListener('click', (e)=>{
    const cell = e.target.closest('.reel-cell');
    if(!cell || busy) return;
    const i = cells.indexOf(cell);
    if(i < 0 || i === centerIndex()) return;
    const from = x, to = offsetFor(i), start = performance.now();
    const step = (now)=>{
      const t = Math.min(1, (now - start) / 380);
      x = from + (to - from) * (1 - Math.pow(1 - t, 3));
      paint();
      if(t < 1) raf = requestAnimationFrame(step); else raf = null;
    };
    raf = requestAnimationFrame(step);
  });

  if('ResizeObserver' in window) new ResizeObserver(relayout).observe(win);
  else window.addEventListener('resize', relayout);

  return { idle, spin, relayout, clearWinner: ()=> setWinner(null), isBusy: ()=> busy, hasItems: ()=> cells.length > 0, frame: root.querySelector('.reel-frame') };
}

// Capa de um vencedor do Oscar (a enviada no Diário tem prioridade)
function oscarPosterOf(m){
  const linked = diario.find(e => e.oscarId === m.id && e.poster);
  if(linked) return Promise.resolve(posterSrc(linked.poster));
  return getMovieInfo(m).then(info => info && info.found && info.image ? info.image : null).catch(()=> null);
}
const oscarReel = createReel(document.getElementById('oscarReel'), {
  titleOf: m => m.t,
  posterOf: oscarPosterOf,
  badgeOf: m => isWatched(m.id) ? iconHtml('check') : '',
  onFling: ()=> spin(),
});
function renderOscarReelIdle(){
  if(spinning) return;
  const pool = MOVIES.slice().sort(()=> Math.random() - .5).slice(0, 13);
  const center = 6;
  let winner = false;
  if(currentPick){
    const k = pool.findIndex(m => m.id === currentPick.id);
    if(k > -1) pool.splice(k, 1);
    pool.splice(center, 0, currentPick);
    winner = true;
  }
  oscarReel.idle(pool, center, winner);
}

/* =====================================================
   Confete no resultado
===================================================== */
const CONFETTI_COLORS = ['#7976f0','#aeacff','#7fd3ac','#f2b84b','#f07ab4','#ffffff'];
function burstConfetti(originEl, colors){
  const palette = colors || CONFETTI_COLORS;
  const rect = originEl.getBoundingClientRect();
  const cx = rect.left + rect.width/2;
  const cy = rect.top + rect.height/2;
  for(let i=0;i<26;i++){
    const p = document.createElement('div');
    p.className = 'confetti-piece';
    const angle = Math.random()*Math.PI*2;
    const dist = 90 + Math.random()*140;
    p.style.left = cx+'px';
    p.style.top = cy+'px';
    p.style.background = palette[i % palette.length];
    p.style.setProperty('--dx', Math.cos(angle)*dist + 'px');
    p.style.setProperty('--dy', Math.sin(angle)*dist + 'px');
    p.style.setProperty('--rot', (Math.random()*520-260) + 'deg');
    document.body.appendChild(p);
    setTimeout(()=> p.remove(), 950);
  }
}

function flareBurst(originEl){
  const rect = originEl.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'flare-burst';
  el.style.left = (rect.left + rect.width/2) + 'px';
  el.style.top = (rect.top + rect.height/2) + 'px';
  document.body.appendChild(el);
  setTimeout(()=> el.remove(), 700);
}

// Partículas da tela de abertura
(function initSplashParticles(){
  const container = document.getElementById('splashParticles');
  if(!container) return;
  const colors = ['#aeacff', '#7976f0', '#ffffff', '#7fd3ac'];
  for(let i=0;i<10;i++){
    const p = document.createElement('div');
    p.className = 'hero-particle';
    const angle = Math.random()*Math.PI*2;
    const dist = 34 + Math.random()*46;
    p.style.left = (50 + Math.cos(angle)*18) + '%';
    p.style.top = (50 + Math.sin(angle)*18) + '%';
    p.style.setProperty('--px', Math.cos(angle)*dist + 'px');
    p.style.setProperty('--py', Math.sin(angle)*dist + 'px');
    p.style.color = colors[i % colors.length];
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = (Math.random()*3) + 's';
    p.style.animationDuration = (2.4 + Math.random()*1.8) + 's';
    container.appendChild(p);
  }
})();

// Esconde a tela de abertura depois que a página carregar de verdade,
// com um tempo mínimo pra animação não "piscar" em conexões rápidas.
(function initSplashScreen(){
  const splash = document.getElementById('splashScreen');
  if(!splash) return;
  const MIN_SPLASH_MS = 2000; // tempo pra animação da foto respirar antes de sumir

  const startedAt = Date.now();
  let hidden = false;
  function hideSplash(){
    if(hidden) return;
    hidden = true;
    const elapsed = Date.now() - startedAt;
    const wait = Math.max(0, MIN_SPLASH_MS - elapsed);
    setTimeout(()=>{
      splash.classList.add('hide');
      setTimeout(()=> splash.remove(), 750);
    }, wait);
  }
  if(document.readyState === 'complete'){
    hideSplash();
  } else {
    window.addEventListener('load', hideSplash);
    setTimeout(hideSplash, 5000); // segurança: nunca trava mais que isso
  }
})();

/* =====================================================
   Lógica de giro
===================================================== */
let spinning = false;
const spinBtn = document.getElementById('spinBtn');
const resultCard = document.getElementById('resultCard');
const rYear = document.getElementById('rYear');
const rTitle = document.getElementById('rTitle');
const rTag = document.getElementById('rTag');
const rActions = document.getElementById('rActions');
const rMark = document.getElementById('rMark');
const onlyPendingToggle = document.getElementById('onlyPendingToggle');
const pendingHint = document.getElementById('pendingHint');
const THEME_CONFETTI = {
  oscar: ['#f2b84b', '#ffd68a', '#fff3d6', '#ffffff', '#e0a43a'],
  lista: ['#7976f0', '#aeacff', '#d9d8ff', '#ffffff', '#5f5ce3'],
};

let currentPick = null;

async function spin(){
  if(spinning || revealState) return;
  spinning = true;
  spinBtn.disabled = true;
  resultCard.classList.remove('show');

  const notVetoed = m => !isVetoed('o:' + m.id);
  const pending = MOVIES.filter(m => !isWatched(m.id) && notVetoed(m));
  const usePending = onlyPendingToggle.checked && pending.length > 0;
  pendingHint.style.display = (onlyPendingToggle.checked && pending.length === 0) ? 'block' : 'none';
  const allowed = MOVIES.filter(notVetoed);
  let pool = usePending ? pending : (allowed.length ? allowed : MOVIES);

  // Só nos nossos streamings: confere (com cache) e filtra
  if(streamFilterOn('oscar')){
    const label = spinBtn.innerHTML;
    spinBtn.innerHTML = '<span class="stream-checking"></span> Conferindo…';
    await ensureStreams(pool.map(oscarStreamEntry), (d, t)=> setStreamHint('oscar', `<span class="stream-checking"></span> Conferindo onde cada filme está… ${d}/${t}`));
    spinBtn.innerHTML = label;
    syncStreamToggles();
    const onStreams = pool.filter(m => streamOk('o' + m.id));
    if(!onStreams.length){
      setStreamHint('oscar', 'Nenhum desses está nos seus streamings agora.');
      spinning = false; spinBtn.disabled = false;
      return;
    }
    pool = onStreams;
  }

  const picked = pool[Math.floor(Math.random()*pool.length)];
  const targetIndex = MOVIES.findIndex(m => m.id === picked.id);

  const winCell = await oscarReel.spin(pool, picked, ()=> pool[Math.floor(Math.random()*pool.length)]);
  spinning = false;
  spinBtn.disabled = false;
  const m = MOVIES[targetIndex];
  const done = isWatched(m.id);
  const p = getRating(m.id, 'paulo'), j = getRating(m.id, 'julia');
  const meta = [`<span>${iconHtml('trophy')} Melhor Filme</span>`];
  if(done) meta.push(`<span>${iconHtml('check')} Vocês já viram${p != null || j != null ? ` · ${p ?? '—'} / ${j ?? '—'}` : ''}</span>`);
  else meta.push(`<span>${iconHtml('sparkles')} Inédito pra vocês</span>`);
  openReveal({
    theme: 'oscar',
    eyebrow: 'Oscar ' + m.y,
    title: m.t,
    metaHtml: meta.join(''),
    src: revealSrcOf(winCell),
    fromEl: winCell && winCell.querySelector('.reel-poster'),
    lookup: m,
    vetoKey: 'o:' + m.id,
    onWatch: ()=>{
      showResult(targetIndex);
      setTimeout(()=> resultCard.scrollIntoView({ behavior:'smooth', block:'start' }), 260);
    },
    onLater: ()=>{ currentPick = null; oscarReel.clearWinner(); renderVetoUi(); },
    onVeto: (who)=>{ addVeto(who, 'o:' + m.id, m.t); setTimeout(spin, 380); },
  });
}

function showResult(idx, opts){
  const withMedia = !opts || opts.withMedia !== false;
  const m = MOVIES[idx];
  currentPick = m;
  rYear.textContent = 'Oscar ' + m.y;
  rTitle.textContent = m.t;
  const done = isWatched(m.id);
  if(done){
    const p = getRating(m.id,'paulo');
    const j = getRating(m.id,'julia');
    const pTxt = p===null || p===undefined ? '—' : p;
    const jTxt = j===null || j===undefined ? '—' : j;
    rTag.textContent = `Já assistido — Paulo ${pTxt} · Julia ${jTxt}`;
  } else {
    rTag.textContent = 'Ainda não assistido — bora marcar a sessão?';
  }
  rActions.style.display = 'flex';
  rMark.classList.toggle('is-done', done);
  rMark.textContent = done ? 'Editar avaliação' : 'Marcar como assistido';
  requestAnimationFrame(()=> resultCard.classList.add('show'));
  if(withMedia) renderMedia(m);
  renderVetoUi();
}

spinBtn.addEventListener('click', spin);

rMark.addEventListener('click', ()=>{
  if(!currentPick) return;
  openRatingForOscarMovie(currentPick.id);
});

/* =====================================================
   FAB flutuante (mobile): rola pro topo e gira de novo
===================================================== */
const fabSpin = document.getElementById('fabSpin');
// Roleta visível agora (Oscar ou "Nossa lista") — o botão gira a que está na tela
function activeWheelArea(){
  if(rouletteMode === 'duo' || rouletteMode === 'marvel') return null;
  return document.getElementById(rouletteMode === 'watchlist' ? 'listReel' : 'oscarReel');
}
window.addEventListener('scroll', ()=>{
  const wheel = activeTab === 'roleta' ? activeWheelArea() : null;
  if(!wheel || !wheel.offsetParent){ fabSpin.classList.remove('visible'); return; }
  fabSpin.classList.toggle('visible', wheel.getBoundingClientRect().bottom < 0);
}, {passive:true});
fabSpin.addEventListener('click', ()=>{
  playClick();
  const wheel = activeWheelArea();
  if(!wheel) return;
  window.scrollTo({ top: Math.max(0, wheel.getBoundingClientRect().top + window.scrollY - 90), behavior:'smooth' });
  setTimeout(()=>{
    if(rouletteMode === 'watchlist') spinWatchlistWheel();
    else if(!spinning) spin();
  }, 450);
});

/* =====================================================
   Chips de década (lista da Roleta)
===================================================== */
const decadeRow = document.getElementById('decadeRow');
let activeDecade = null;
Object.keys(DECADE_COLORS).forEach(dec=>{
  const chip = document.createElement('div');
  chip.className = 'decade-chip';
  chip.textContent = dec + 's';
  chip.dataset.decade = dec;
  chip.addEventListener('click', ()=>{
    activeDecade = activeDecade === dec ? null : dec;
    updateDecadeChips();
    renderGrid();
  });
  decadeRow.appendChild(chip);
});
function updateDecadeChips(){
  [...decadeRow.children].forEach(chip=>{
    const on = chip.dataset.decade === activeDecade;
    chip.classList.toggle('active', on);
  });
}

/* =====================================================
   Lista completa da Roleta
===================================================== */
const grid = document.getElementById('movieGrid');
const emptyState = document.getElementById('emptyState');
const searchInput = document.getElementById('searchInput');
const filterPending = document.getElementById('filterPending');
const filterDone = document.getElementById('filterDone');
let activeFilter = null; // null | 'pending' | 'done'

function renderGrid(){
  const q = searchInput.value.trim().toLowerCase();
  grid.innerHTML = '';
  let shown = 0;

  MOVIES.forEach(m=>{
    const done = isWatched(m.id);
    if(activeFilter === 'pending' && done) return;
    if(activeFilter === 'done' && !done) return;
    if(activeDecade && String(decadeOf(m)) !== activeDecade) return;
    if(q && !(m.t.toLowerCase().includes(q) || m.y.includes(q))) return;

    shown++;
    const p = getRating(m.id,'paulo');
    const j = getRating(m.id,'julia');
    const pv = (p === null || p === undefined) ? null : Number(p);
    const jv = (j === null || j === undefined) ? null : Number(j);
    const both = [pv, jv].filter(v => v !== null && !isNaN(v));
    const chips = done ? scoreColHtml(both.length ? both.reduce((a,b)=>a+b,0)/both.length : null, pv, jv) : '';

    const card = document.createElement('div');
    card.className = 'movie-card' + (done ? ' done' : '');
    card.innerHTML = `
      <div class="m-poster"><div class="skeleton-poster"></div></div>
      <div class="m-info">
        <div class="m-title">${escapeHtml(m.t)}</div>
        <div class="m-line">${m.y}${done ? `<span class="m-done-tag">${iconHtml('check')} Visto</span>` : ''}</div>
      </div>
      ${chips}
    `;
    card.addEventListener('click', ()=> openRatingForOscarMovie(m.id, card));
    grid.appendChild(card);
    const posterEl = card.querySelector('.m-poster');
    const linkedEntry = diario.find(e => e.oscarId === m.id && e.poster);
    if(linkedEntry){
      posterEl.innerHTML = `<img class="m-poster-img" src="${posterSrc(linkedEntry.poster, 'w185')}" decoding="async" alt="${escapeHtml(m.t)}" loading="lazy">`;
    } else {
      lazyLoadPoster(posterEl, m, 'm-poster-img');
    }
  });

  emptyState.style.display = shown===0 ? 'block' : 'none';
}

function updateProgress(){
  queueAchCheck();
  const count = watchedCount();
  document.getElementById('prog-count').textContent = count;
  document.getElementById('prog-total-num').textContent = N;
  const pct = (count / N) * 100;
  document.getElementById('prog-fill').style.width = pct + '%';
  document.getElementById('prog-pct').textContent = Math.round(pct) + '%';
}

/* =====================================================
   Avaliar filme do Oscar — abre o mesmo modal do Diário, com
   nota, opinião e categoria, em vez do antigo modal simplificado.
   Se já existe um registro do Diário ligado a esse filme, edita
   ele; senão cria um novo já com título e capa preenchidos.
===================================================== */
function openRatingForOscarMovie(movieId, originEl){
  const movie = ALL_OSCAR_WINNERS[movieId];
  const existingEntry = diario.find(e => e.oscarId === movieId);
  if(existingEntry){
    openMovieView(existingEntry, 'diario', originEl);
  } else {
    const existingRating = data[movieId] || {};
    openDiarioModal(null, {
      title: movie.t,
      oscarId: movieId,
      y: movie.y,
      notaPaulo: existingRating.paulo,
      notaJulia: existingRating.julia
    });
  }
}

const skeletonHTML = `
  <div class="r-poster-wrap"><div class="skeleton-poster"></div></div>
  <div class="r-synopsis">
    <div class="skeleton-line" style="width:96%"></div>
    <div class="skeleton-line" style="width:88%"></div>
    <div class="skeleton-line" style="width:64%"></div>
  </div>`;

function renderMedia(movie){
  const wrap = document.getElementById('rMedia');
  wrap.innerHTML = skeletonHTML;
  renderProviders(document.getElementById('rProviders'), movie);

  // Se já existe um registro no Diário pra esse filme com capa enviada
  // à mão, ela sempre tem prioridade sobre a busca automática — assim a
  // capa nunca some mesmo se a Wikipédia falhar.
  const linkedEntry = diario.find(e => e.oscarId === movie.id && e.poster);
  const customPoster = linkedEntry ? linkedEntry.poster : null;
  const posterHtml = customPoster
    ? `<img class="r-poster" src="${customPoster}" alt="${escapeHtml(movie.t)}" loading="lazy" onerror="handlePosterError(this)">`
    : null;

  getMovieInfo(movie).then(info=>{
    if(!currentPick || currentPick.id !== movie.id) return;

    const finalPosterHtml = posterHtml || ((info && info.found && info.image)
      ? `<img class="r-poster" src="${info.image}" alt="${escapeHtml(movie.t)}" loading="lazy" onerror="handlePosterError(this)">`
      : posterPlaceholderHTML);

    if(info && info.found && info.extract){
      wrap.innerHTML = `
        <div class="r-poster-wrap">${finalPosterHtml}</div>
        <div class="r-synopsis">
          <p>${escapeHtml(shortSynopsis(info.extract) || truncate(info.extract, 240))}</p>
          <span class="r-wiki-credit">${info.source === 'tmdb' ? 'Sinopse via TMDB' : `Sinopse via Wikipédia (${info.lang === 'pt' ? 'PT' : 'EN'})`}</span>
        </div>`;
    } else {
      const q = encodeURIComponent(movie.t + ' ' + movie.y + ' filme sinopse');
      wrap.innerHTML = `
        <div class="r-poster-wrap">${finalPosterHtml}</div>
        <div class="r-synopsis">
          <p class="r-no-info">Não encontramos a sinopse automaticamente dessa vez.</p>
          <a class="r-wiki-link" href="https://www.google.com/search?q=${q}" target="_blank" rel="noopener">Buscar "${escapeHtml(movie.t)}"</a>
        </div>`;
    }
  }).catch(()=>{
    if(!currentPick || currentPick.id !== movie.id) return;
    const q = encodeURIComponent(movie.t + ' ' + movie.y + ' filme sinopse');
    wrap.innerHTML = `
      <div class="r-poster-wrap">${posterHtml || posterPlaceholderHTML}</div>
      <div class="r-synopsis">
        <p class="r-no-info">Sem conexão pra buscar a sinopse agora. Confira a lista de qualquer forma!</p>
        <a class="r-wiki-link" href="https://www.google.com/search?q=${q}" target="_blank" rel="noopener">Buscar "${escapeHtml(movie.t)}"</a>
      </div>`;
  });
}

searchInput.addEventListener('input', renderGrid);
filterPending.addEventListener('click', ()=>{
  activeFilter = activeFilter === 'pending' ? null : 'pending';
  filterPending.classList.toggle('active', activeFilter==='pending');
  filterDone.classList.remove('active');
  renderGrid();
});
filterDone.addEventListener('click', ()=>{
  activeFilter = activeFilter === 'done' ? null : 'done';
  filterDone.classList.toggle('active', activeFilter==='done');
  filterPending.classList.remove('active');
  renderGrid();
});

/* =====================================================
   DIÁRIO — dados iniciais (importados da planilha)
===================================================== */
const SEED_DIARIO = [
  {id:'d1', title:'A Empregada', where:'Cinema', notaPaulo:8, notaJulia:8, obs:'Primeiro filme que assistimos juntos no cinema. Muito legal, ótimo filme, porém nada espetacular.', addedAt:1},
  {id:'d2', title:'POV: Presença Maligna', where:'Cinema', notaPaulo:3, notaJulia:2, obs:'Filme bem ruim, dava vontade de sair da sala de cinema.', addedAt:2},
  {id:'d3', title:'Devoradores de Estrelas', where:'Cinema', notaPaulo:9, notaJulia:10, obs:'Filme muito bom e muito bem feito, leve. A Julia chorou. Muito legal.', addedAt:3},
  {id:'d4', title:'Obsessão', where:'Cinema', notaPaulo:9.5, notaJulia:10, obs:'Filme de terror excelente, incrível — nos surpreendemos muito e ficamos aterrorizados. Quase perfeito.', addedAt:4},
  {id:'d5', title:'A Hora do Mal', where:'Casa', notaPaulo:7.5, notaJulia:null, obs:'Julia dormiu no meio do filme e não se lembra, por isso não deu nota. Para o Paulo: filme bom e interessante, mas nada de mais — não aterrorizou e o plot era muito previsível.', addedAt:5},
  {id:'d6', title:'Acompanhante Perfeita', where:'Casa', notaPaulo:7.5, notaJulia:7, obs:'Filme legal, interessante e diferente, porém bem previsível — depois do meio já se sabe o que vai acontecer. Nada muito surpreendente.', addedAt:6},
  {id:'d7', title:'Refém do Medo', where:'Casa', notaPaulo:6.5, notaJulia:6.5, obs:'Filme legalzinho, mas muito parado e nada assustador. Um filme bem ok.', addedAt:7},
  {id:'d8', title:'Talk to Me', where:'Casa', notaPaulo:8, notaJulia:7.5, obs:'Filme de terror bom, aterroriza e tem cenas fortes, mas os personagens não são muito interessantes e não têm muito desenvolvimento. Um filme ok.', addedAt:8},
  {id:'d9', title:'Michael', where:'Cinema', notaPaulo:8.5, notaJulia:8.5, obs:'Filme bom, bonito e bem atuado, porém não retrata a história com muita fidelidade.', addedAt:9},
  {id:'d10', title:'Eternidade', where:'Casa', notaPaulo:null, notaJulia:8, obs:'Paulo dormiu o filme inteiro, então não deu nota. Julia: filme bom e leve de assistir, não é romance água-com-açúcar de adolescente — achou diferente e legal, mas o final ficou meio sem sentido (opinião pessoal dela).', addedAt:10},
  {id:'d11', title:'A Origem', where:'Casa', notaPaulo:9.5, notaJulia:10, obs:'Filme muito bom, muito maluco e muito bem dirigido. Parece confuso, mas no final tudo se encaixa. História muito boa.', addedAt:11},
  {id:'d12', title:'Odisseia', where:'Cinema', notaPaulo:10, notaJulia:10, obs:'Filme perfeito: história muito boa, muito bem dirigido, muito bem filmado e bonito, efeitos sonoros incríveis, trilha sonora incrível, roteiro perfeito, personagens bons e o protagonista muito bom. Filme foda.', addedAt:12},
  {id:'d13', title:'Cisne Negro', where:null, notaPaulo:8.5, notaJulia:9, obs:'Ótimo filme, brinca com a realidade — você não sabe o que é real ou não. Atuação muito boa, trilha sonora boa, muito bonito e gostoso de assistir.', addedAt:13},
  {id:'d14', title:'A Lista de Schindler', where:null, notaPaulo:9, notaJulia:8.5, obs:'Filme muito triste e pesado, mas bonito ao mesmo tempo. Retrata bem a história real. Por ser antigo e longo, acaba ficando meio parado em boa parte do filme.', addedAt:14}
];

const DIARIO_STORAGE_KEY = "cinema-pj-diario";

function loadDiario(){
  try{
    const raw = localStorage.getItem(DIARIO_STORAGE_KEY);
    if(raw) return JSON.parse(raw);
  }catch(e){}
  const seeded = SEED_DIARIO.map(e=>({...e}));
  try{ localStorage.setItem(DIARIO_STORAGE_KEY, JSON.stringify(seeded)); }catch(e){}
  return seeded;
}
function saveDiarioLocal(){
  storeLocal(DIARIO_STORAGE_KEY, ()=> JSON.stringify(diario));
}
let diario = loadDiario();

function findDuplicateDiario(title, excludeId){
  const norm = normalizeTitle(title);
  if(!norm) return null;
  return diario.find(e => e.id !== excludeId && normalizeTitle(e.title) === norm) || null;
}

function computeMedia(e){
  const p = e.notaPaulo, j = e.notaJulia;
  if(p!=null && j!=null) return (p+j)/2;
  if(p!=null) return p;
  if(j!=null) return j;
  return null;
}

function sortDiario(list, mode){
  const arr = [...list];
  switch(mode){
    case 'recent': arr.sort((a,b)=> b.addedAt - a.addedAt); break;
    case 'oldest': arr.sort((a,b)=> a.addedAt - b.addedAt); break;
    case 'best': arr.sort((a,b)=> (computeMedia(b) === null ? -1 : computeMedia(b)) - (computeMedia(a) === null ? -1 : computeMedia(a))); break;
    case 'worst': arr.sort((a,b)=> (computeMedia(a) === null ? 11 : computeMedia(a)) - (computeMedia(b) === null ? 11 : computeMedia(b))); break;
    case 'custom': arr.sort((a,b)=> (b.order ?? b.addedAt) - (a.order ?? a.addedAt)); break;
  }
  return arr;
}

/* =====================================================
   Reordenar por arraste (usado no Diário e na Watchlist) —
   segura a alça: o card acompanha o dedo/mouse (só visual, via
   transform) enquanto arrasta, e a posição final só é decidida
   e aplicada no DOM quando solta. Evita reordenar o DOM a cada
   pixel durante o arraste, que é o que deixava tudo instável.
===================================================== */
function makeReorderable(gridEl, onDrop){
  let dragEl = null;
  let pointerId = null;
  let startY = 0;
  let lastPointerY = 0;
  let scrollRAF = null;

  function getCards(){
    return [...gridEl.children].filter(c => c.classList.contains('movie-card'));
  }

  function clearDropHints(){
    getCards().forEach(c => c.classList.remove('drop-before', 'drop-after'));
  }

  function findDropTarget(pointerY){
    const cards = getCards().filter(c => c !== dragEl);
    for(const c of cards){
      const r = c.getBoundingClientRect();
      if(pointerY < r.top + r.height/2) return { before: c };
    }
    return { after: cards[cards.length-1] || null };
  }

  function updateDragVisual(){
    if(!dragEl) return;
    dragEl.style.transform = `translateY(${lastPointerY - startY}px)`;
    clearDropHints();
    const target = findDropTarget(lastPointerY);
    if(target.before) target.before.classList.add('drop-before');
    else if(target.after) target.after.classList.add('drop-after');
  }

  // Enquanto arrasta perto do topo ou do rodapé da tela, rola a página
  // sozinha — sem isso, dava pra reordenar só entre os filmes que já
  // cabiam na tela, sem alcançar o resto da lista.
  function autoScrollTick(){
    if(!dragEl){ scrollRAF = null; return; }
    const vh = window.innerHeight;
    const margin = 100;
    const maxSpeed = 16;
    let speed = 0;
    if(lastPointerY < margin){
      speed = -maxSpeed * (1 - Math.max(0, lastPointerY)/margin);
    } else if(lastPointerY > vh - margin){
      speed = maxSpeed * (1 - Math.max(0, vh - lastPointerY)/margin);
    }
    if(speed !== 0){
      window.scrollBy(0, speed);
      updateDragVisual();
    }
    scrollRAF = requestAnimationFrame(autoScrollTick);
  }

  function onMove(e){
    if(!dragEl) return;
    lastPointerY = e.clientY;
    updateDragVisual();
  }

  function onUp(e){
    if(!dragEl) return;
    try{ dragEl.releasePointerCapture(pointerId); }catch(err){}

    const target = findDropTarget(e.clientY);
    if(target.before) gridEl.insertBefore(dragEl, target.before);
    else if(target.after) gridEl.insertBefore(dragEl, target.after.nextSibling);

    clearDropHints();
    dragEl.classList.remove('dragging');
    dragEl.style.transform = '';
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
    if(scrollRAF){ cancelAnimationFrame(scrollRAF); scrollRAF = null; }
    const orderedIds = getCards().map(c => c.dataset.entryId);
    dragEl = null;
    onDrop(orderedIds);
  }

  gridEl.addEventListener('pointerdown', (e)=>{
    const handle = e.target.closest('.drag-handle');
    if(!handle) return;
    const card = handle.closest('.movie-card');
    if(!card) return;
    e.preventDefault();
    dragEl = card;
    pointerId = e.pointerId;
    try{ dragEl.setPointerCapture(pointerId); }catch(err){}
    dragEl.classList.add('dragging');
    startY = e.clientY;
    lastPointerY = e.clientY;
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    scrollRAF = requestAnimationFrame(autoScrollTick);
  });
}

/* =====================================================
   Renderização do Diário
===================================================== */
const diarioGrid = document.getElementById('diarioGrid');
const diarioEmpty = document.getElementById('diarioEmpty');
const diarioSearch = document.getElementById('diarioSearch');
let activeDiarioSort = 'recent';

const DIARIO_VIEW_KEY = 'cinema-pj-diario-view';
// Capas (mural) é o padrão. Uma vez só, a escolha antiga é trocada pelas
// capas; depois disso vale o que vocês escolherem nos botões.
const VIEW_DEFAULT_FLAG = 'cinema-pj-view-default-capas';
if(!localStorage.getItem(VIEW_DEFAULT_FLAG)){
  try{
    try{
      localStorage.setItem('cinema-pj-diario-view', 'mural');
      localStorage.setItem('cinema-pj-watchlist-view', 'mural');
      localStorage.setItem(VIEW_DEFAULT_FLAG, '1');
    }catch(e){}
  }catch(e){}
}
let diarioView = localStorage.getItem(DIARIO_VIEW_KEY) || 'mural';
let diarioReorderMode = false;

function primaryGenreColor(e){
  const gs = entryGenres(e).map(genreById).filter(Boolean);
  return gs.length ? gs[0].color : null;
}

function renderDiario(){
  queueAchCheck();
  if(marvelReady) queueMarvelRender();
  if(diarioReorderMode){
    const sorted = sortDiario(diario, 'custom');
    diarioGrid.className = 'movie-grid';
    diarioGrid.innerHTML = '';
    sorted.forEach(e=>{
      const media = computeMedia(e);
      const card = document.createElement('div');
      card.className = 'movie-card reorder-item';
      card.dataset.entryId = e.id;
      card.innerHTML = `
        <div class="drag-handle">${iconHtml('grip-vertical')}</div>
        <div class="m-poster">${e.poster ? '' : '<div class="skeleton-poster"></div>'}</div>
        <div class="m-info">
          <div class="m-title">${escapeHtml(e.title)}</div>
        </div>
        ${scoreColHtml(media, e.notaPaulo, e.notaJulia)}
      `;
      diarioGrid.appendChild(card);
      const posterEl = card.querySelector('.m-poster');
      if(e.poster){
        posterEl.innerHTML = `<img class="m-poster-img" src="${posterSrc(e.poster, 'w185')}" decoding="async" alt="${escapeHtml(e.title)}" loading="lazy">`;
      } else {
        lazyLoadPoster(posterEl, lookupOf(e), 'm-poster-img');
      }
    });
    diarioEmpty.style.display = sorted.length===0 ? 'block' : 'none';
    return;
  }

  const q = diarioSearch.value.trim().toLowerCase();
  const genreFilter = diarioGenreFilter.getValue();
  const filtered = diario
    .filter(e => !q || e.title.toLowerCase().includes(q))
    .filter(e => !genreFilter || entryGenres(e).includes(genreFilter));
  const sorted = sortDiario(filtered, activeDiarioSort);
  renderDiarioRecent(!q && !genreFilter);
  diarioGrid.className = diarioView === 'mural' ? 'diario-mural' : 'movie-grid';
  diarioGrid.innerHTML = '';

  sorted.forEach(e=>{
    const media = computeMedia(e);
    const card = document.createElement('div');

    const isPerfect = media === 10;
    // Borda: dourada brilhante na nota 10, verde de 9 pra cima
    const scoreCls = isPerfect ? ' perfect-score' : (media != null && media >= 9 ? ' high-score' : '');

    if(diarioView === 'mural'){
      card.className = 'mural-card' + scoreCls;
      card.innerHTML = `
        <div class="mural-poster"><div class="skeleton-poster"></div></div>
        ${media!=null ? `<div class="mural-media-badge${isPerfect ? ' perfect' : ''}">${isPerfect ? iconHtml('star')+' ' : ''}${formatNum(media)}</div>` : ''}
        <div class="mural-overlay">${escapeHtml(e.title)}</div>
      `;
      card.addEventListener('click', ()=> openMovieView(e, 'diario', card));
      diarioGrid.appendChild(card);
      const muralPosterEl = card.querySelector('.mural-poster');
      if(e.poster){
        muralPosterEl.innerHTML = `<img src="${posterSrc(e.poster, 'w342')}" decoding="async" alt="${escapeHtml(e.title)}" loading="lazy">`;
      } else {
        lazyLoadPoster(muralPosterEl, lookupOf(e), '');
      }
      return;
    }

    card.className = 'movie-card' + scoreCls;
    const lineParts = [];
    if(e.year) lineParts.push(escapeHtml(String(e.year)));
    if(e.where) lineParts.push(`${iconHtml(e.where === 'Cinema' ? 'clapperboard' : 'sofa')}${e.where === 'Cinema' ? 'Cinema' : 'Em casa'}`);
    card.innerHTML = `
      <div class="m-poster">${e.poster ? '' : '<div class="skeleton-poster"></div>'}</div>
      <div class="m-info">
        <div class="m-title">${escapeHtml(e.title)}</div>
        ${lineParts.length ? `<div class="m-line">${lineParts.map(x => `<span>${x}</span>`).join('')}</div>` : ''}
        ${genreTextHtml(entryGenres(e))}
      </div>
      ${scoreColHtml(media, e.notaPaulo, e.notaJulia)}
    `;
    card.addEventListener('click', ()=> openMovieView(e, 'diario', card));
    diarioGrid.appendChild(card);
    const posterEl = card.querySelector('.m-poster');
    if(e.poster){
      posterEl.innerHTML = `<img class="m-poster-img" src="${posterSrc(e.poster, 'w185')}" decoding="async" alt="${escapeHtml(e.title)}" loading="lazy">`;
    } else {
      lazyLoadPoster(posterEl, lookupOf(e), 'm-poster-img');
    }
  });

  diarioEmpty.style.display = sorted.length===0 ? 'block' : 'none';
}

/* "Vistos por último": carrossel que encaixa no centro; os vizinhos
   diminuem e apagam conforme se afastam do meio (só transform/opacity) */
const diarioRecentBlock = document.getElementById('diarioRecentBlock');
const diarioRecentRail = document.getElementById('diarioRecentRail');
let recentRailKey = '';
function renderDiarioRecent(show){
  const list = show && diario.length >= 3 ? sortDiario(diario, 'recent').slice(0, 8) : [];
  diarioRecentBlock.hidden = !list.length;
  if(!list.length){ recentRailKey = ''; return; }
  const key = list.map(e => [e.id, e.title, e.poster || '', computeMedia(e), e.addedAt].join('|')).join(';');
  if(key === recentRailKey){ layoutRecentRail(); return; }
  recentRailKey = key;
  diarioRecentRail.innerHTML = '';
  list.forEach(e=>{
    const media = computeMedia(e);
    const card = document.createElement('div');
    card.className = 'recent-card';
    card.innerHTML = `
      <div class="recent-poster"><div class="skeleton-poster"></div></div>
      <div class="recent-cap">
        <div class="recent-title">${escapeHtml(e.title)}</div>
        <div class="recent-sub">${media != null ? `<b class="${media === 10 ? 'perfect' : ''}">${formatNum(media)}</b>` : ''}<span>${relTime(e.addedAt)}</span></div>
      </div>`;
    card.addEventListener('click', ()=>{
      // card de lado: primeiro traz pro centro; o do centro abre
      if(parseFloat(card.style.getPropertyValue('--d') || '0') > .35){
        diarioRecentRail.scrollTo({ left: card.offsetLeft + card.offsetWidth/2 - diarioRecentRail.clientWidth/2, behavior: 'smooth' });
        return;
      }
      openMovieView(e, 'diario', card);
    });
    diarioRecentRail.appendChild(card);
    const posterEl = card.querySelector('.recent-poster');
    if(e.poster) posterEl.innerHTML = `<img src="${posterSrc(e.poster, 'w342')}" decoding="async" alt="${escapeHtml(e.title)}" loading="lazy">`;
    else lazyLoadPoster(posterEl, lookupOf(e), '');
  });
  diarioRecentRail.scrollLeft = 0;
  layoutRecentRail();
}
function layoutRecentRail(){
  const first = diarioRecentRail.firstElementChild;
  if(!first || diarioRecentBlock.hidden) return;
  const pad = Math.max(0, (diarioRecentRail.clientWidth - first.offsetWidth) / 2);
  diarioRecentRail.style.paddingLeft = pad + 'px';
  diarioRecentRail.style.paddingRight = pad + 'px';
  updateRecentRail();
}
let recentRailRAF = null;
function updateRecentRail(){
  recentRailRAF = null;
  const mid = diarioRecentRail.scrollLeft + diarioRecentRail.clientWidth / 2;
  [...diarioRecentRail.children].forEach(card=>{
    const c = card.offsetLeft + card.offsetWidth / 2;
    const d = Math.min(1, Math.abs(c - mid) / (card.offsetWidth * 1.05));
    card.style.setProperty('--d', d.toFixed(3));
  });
}
diarioRecentRail.addEventListener('scroll', ()=>{
  if(!recentRailRAF) recentRailRAF = requestAnimationFrame(updateRecentRail);
}, { passive: true });
// recalcula quando o carrossel ganha largura (aba aberta, tela girada…)
if('ResizeObserver' in window) new ResizeObserver(()=> layoutRecentRail()).observe(diarioRecentRail);
else window.addEventListener('resize', layoutRecentRail);

function finishDiarioReorder(orderedIds){
  const base = Date.now();
  orderedIds.forEach((id, idx)=>{
    const entry = diario.find(x => x.id === id);
    if(entry) entry.order = base - idx;
  });
  saveDiarioLocal();
  if(cloudEnabled){
    orderedIds.forEach(id=>{
      const entry = diario.find(x => x.id === id);
      if(entry) updateDoc(doc(diarioColRef, id), { order: entry.order }).catch(err => logCloudError('Falha ao sincronizar ordem do diário', err));
    });
  }
  activeDiarioSort = 'custom';
  diarioSortDropdown.setValue('custom');
  renderDiario();
}
makeReorderable(diarioGrid, finishDiarioReorder);

const diarioReorderBtn = document.getElementById('diarioReorderBtn');
const diarioReorderHint = document.getElementById('diarioReorderHint');
diarioReorderBtn.addEventListener('click', ()=>{
  playClick();
  diarioReorderMode = !diarioReorderMode;
  diarioReorderBtn.classList.toggle('active', diarioReorderMode);
  diarioReorderBtn.querySelector('span').textContent = diarioReorderMode ? 'Concluir' : 'Ordem';
  diarioReorderHint.classList.toggle('show', diarioReorderMode);
  document.getElementById('diarioSearchWrap').style.display = diarioReorderMode ? 'none' : '';
  document.querySelector('#panel-diario .toolbar-filters').style.visibility = diarioReorderMode ? 'hidden' : '';
  document.getElementById('diarioViewToggle').style.display = diarioReorderMode ? 'none' : '';
  if(diarioReorderMode) diarioRecentBlock.hidden = true;
  renderDiario();
});

const diarioViewToggle = document.getElementById('diarioViewToggle');
function updateDiarioViewToggle(){
  [...diarioViewToggle.children].forEach(btn=>{
    btn.classList.toggle('active', btn.dataset.view === diarioView);
  });
}
diarioViewToggle.addEventListener('click', (ev)=>{
  const btn = ev.target.closest('.view-toggle-btn');
  if(!btn) return;
  playClick();
  diarioView = btn.dataset.view;
  try{ localStorage.setItem(DIARIO_VIEW_KEY, diarioView); }catch(e){}
  updateDiarioViewToggle();
  renderDiario();
});
updateDiarioViewToggle();

function updateDiarioStats(){
  document.getElementById('dTotal').textContent = diario.length;
  const pRatings = diario.map(e=>e.notaPaulo).filter(n=>n!=null);
  const jRatings = diario.map(e=>e.notaJulia).filter(n=>n!=null);
  const avgP = pRatings.length ? pRatings.reduce((a,b)=>a+b,0)/pRatings.length : null;
  const avgJ = jRatings.length ? jRatings.reduce((a,b)=>a+b,0)/jRatings.length : null;
  document.getElementById('dAvgPaulo').textContent = formatNum(avgP);
  document.getElementById('dAvgJulia').textContent = formatNum(avgJ);
}

const diarioSortDropdown = createOptionDropdown(document.getElementById('diarioSortRow'), {
  icon: 'sort',
  options: [
    {id:'recent', label:'Recentes'},
    {id:'oldest', label:'Mais antigos'},
    {id:'best', label:'Melhores notas'},
    {id:'worst', label:'Piores notas'},
    {id:'custom', label:'Minha ordem'},
  ],
  value: activeDiarioSort,
  onSelect: (v)=>{ activeDiarioSort = v; renderDiario(); }
});
diarioSearch.addEventListener('input', renderDiario);

const diarioGenreFilter = createGenreDropdown(document.getElementById('diarioGenreFilterRow'), {
  allLabel: 'Todos os gêneros',
  buttonLabel: 'Gêneros',
  onSelect: ()=> renderDiario()
});

/* =====================================================
   Modal de adicionar/editar filme do Diário
===================================================== */
const diarioModalOverlay = document.getElementById('diarioModalOverlay');
const diarioModalEyebrow = document.getElementById('diarioModalEyebrow');
const diarioTitleInput = document.getElementById('diarioTitleInput');
const diarioDupWarning = document.getElementById('diarioDupWarning');
const whereCinemaChip = document.getElementById('whereCinema');
const whereCasaChip = document.getElementById('whereCasa');
const diarioRatePaulo = document.getElementById('diarioRatePaulo');
const diarioRateJulia = document.getElementById('diarioRateJulia');

/* Nota com arraste: o controle desliza de décimo em décimo (dá 9,6); o número
   grande acompanha, o tom do clique sobe com a nota e o celular dá
   um toquinho. Dá pra digitar direto no número também. */
function setupRateSlider(card){
  const num = card.querySelector('.rate-input');
  const range = card.querySelector('.rate-range');
  const clear = card.querySelector('.rate-clear');
  let last = null;
  const paint = ()=>{
    const v = clampRating(num.value);
    card.classList.toggle('empty', v == null);
    range.value = v == null ? 0 : v;
    card.style.setProperty('--pct', ((v == null ? 0 : v) * 10) + '%');
  };
  range.addEventListener('input', ()=>{
    num.value = range.value;
    paint();
    if(range.value !== last){
      last = range.value;
      const v = parseFloat(range.value);
      // Desliza de décimo em décimo (9,6); o toque mais forte marca os meios pontos
      const half = Math.abs(v * 2 - Math.round(v * 2)) < .01;
      playTone(420 + v * 60, .03, { type:'sine', vol: half ? .035 : .015 });
      if(half && navigator.vibrate) navigator.vibrate(4);
    }
  });
  range.addEventListener('pointerdown', ()=> card.classList.add('dragging'));
  ['pointerup','pointercancel','blur','change'].forEach(ev => range.addEventListener(ev, ()=> card.classList.remove('dragging')));
  num.addEventListener('input', paint);
  clear.addEventListener('click', ()=>{ num.value = ''; last = null; paint(); playClick(); });
  return paint;
}
const rateSliderPainters = [...document.querySelectorAll('#diarioModalOverlay .rate-card')].map(setupRateSlider);
function syncRateSliders(){ rateSliderPainters.forEach(f => f()); }
const diarioObsInput = document.getElementById('diarioObsInput');
const diarioModalSave = document.getElementById('diarioModalSave');
const diarioModalRemove = document.getElementById('diarioModalRemove');
const diarioModalClose = document.getElementById('diarioModalClose');
const addMovieBtn = document.getElementById('addMovieBtn');
const diarioPosterPreview = document.getElementById('diarioPosterPreview');
const diarioPosterFile = document.getElementById('diarioPosterFile');
const diarioPosterClear = document.getElementById('diarioPosterClear');

let diarioEditId = null;
let selectedWhere = null;
let convertingWatchlistId = null; // id do item da watchlist sendo convertido pro Diário, se houver
let currentDiarioOscarId = null; // id do filme do Oscar (0-97) sendo avaliado, se houver
let currentDiarioMarvelId = null; // item da linha do tempo da Marvel sendo avaliado, se houver
let currentDiarioMedia = null;    // 'tv' quando é série (não é filme no TMDB)

// Redimensiona e comprime a imagem escolhida antes de guardar (evita
// estourar o limite de tamanho de documento do Firestore).
function readAndCompressImage(file){
  return new Promise((resolve, reject)=>{
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const maxDim = 640;
        let { width, height } = img;
        if(width > height && width > maxDim){ height = Math.round(height * maxDim/width); width = maxDim; }
        else if(height >= width && height > maxDim){ width = Math.round(width * maxDim/height); height = maxDim; }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// Fábrica reutilizável de "escolher/trocar capa" (usada no Diário e na watchlist)
function setupPosterPicker(previewEl, fileInputEl, clearBtnEl){
  const state = { pending: undefined };
  function render(entry){
    previewEl.innerHTML = '<div class="skeleton-poster"></div>';
    if(entry && entry.poster){
      previewEl.innerHTML = `<img src="${entry.poster}" alt="">`;
      clearBtnEl.style.display = 'block';
    } else if(entry){
      clearBtnEl.style.display = 'none';
      lazyLoadPoster(previewEl, {id:entry.id, t:entry.title, y:entry.y || entry.year || '', tmdbId:entry.tmdbId || null}, '');
    } else {
      previewEl.innerHTML = posterPlaceholderHTML;
      clearBtnEl.style.display = 'none';
    }
  }
  fileInputEl.addEventListener('change', async ()=>{
    const file = fileInputEl.files && fileInputEl.files[0];
    if(!file) return;
    try{
      const dataUrl = await readAndCompressImage(file);
      state.pending = dataUrl;
      previewEl.innerHTML = `<img src="${dataUrl}" alt="">`;
      clearBtnEl.style.display = 'block';
    }catch(err){
      console.warn('Falha ao processar imagem:', err);
    }
    fileInputEl.value = '';
  });
  clearBtnEl.addEventListener('click', ()=>{
    state.pending = null;
    previewEl.innerHTML = posterPlaceholderHTML;
    clearBtnEl.style.display = 'none';
  });
  return { render, state };
}
const diarioPoster = setupPosterPicker(diarioPosterPreview, diarioPosterFile, diarioPosterClear);

function updateWhereChips(){
  whereCinemaChip.classList.toggle('active', selectedWhere === 'Cinema');
  whereCasaChip.classList.toggle('active', selectedWhere === 'Casa');
}
whereCinemaChip.addEventListener('click', ()=>{ selectedWhere = selectedWhere === 'Cinema' ? null : 'Cinema'; updateWhereChips(); });
whereCasaChip.addEventListener('click', ()=>{ selectedWhere = selectedWhere === 'Casa' ? null : 'Casa'; updateWhereChips(); });

const diarioGenrePicker = createGenreMultiPicker(document.getElementById('diarioGenreRow'), {
  emptyLabel: 'Sem categoria'
});

// Decide quais dados do TMDB salvar: os da sugestão escolhida (se o nome
// ainda é o dela), os que o registro já tinha (se o nome não mudou) ou nada.
function resolveTmdbFields(pick, entry, title){
  if(pick && pick.title === title) return { tmdbId: pick.tmdbId ?? null, year: pick.year ?? null, overview: pick.overview ?? null };
  if(entry && entry.title === title) return { tmdbId: entry.tmdbId ?? null, year: entry.year ?? null, overview: entry.overview ?? null };
  return { tmdbId: null, year: null, overview: null };
}
function tmdbPickOf(r){
  return { title: r.title, tmdbId: r.id, year: tmdbYear(r) || null, overview: r.overview || null };
}

let diarioTmdbPick = null;
const diarioSuggest = attachMovieSuggest(diarioTitleInput, document.getElementById('diarioSuggest'), {
  onPickTmdb: (r)=>{
    diarioTitleInput.value = r.title;
    updateDiarioDupWarning();
    diarioTmdbPick = tmdbPickOf(r);
    const poster = tmdbPoster(r.poster_path);
    if(poster){
      diarioPoster.state.pending = poster;
      diarioPoster.render({ poster });
    }
    if(!diarioGenrePicker.getValues().length) diarioGenrePicker.setValues(mapTmdbGenres(r.genre_ids));
  },
});

function openDiarioModal(entry, prefill){
  diarioEditId = entry ? entry.id : null;
  diarioTmdbPick = (!entry && prefill && prefill.tmdb && prefill.tmdb.tmdbId) ? { ...prefill.tmdb, title: prefill.title } : null;
  diarioSuggest.hide();
  currentDiarioOscarId = entry ? (entry.oscarId ?? null) : ((prefill && prefill.oscarId != null) ? prefill.oscarId : null);
  currentDiarioMarvelId = entry ? (entry.marvelId ?? null) : ((prefill && prefill.marvelId) || null);
  currentDiarioMedia = entry ? (entry.media ?? null) : ((prefill && prefill.media) || null);
  diarioModalEyebrow.textContent = entry ? 'Editar filme' : 'Novo filme';
  diarioTitleInput.value = entry ? entry.title : ((prefill && prefill.title) || '');
  updateDiarioDupWarning();
  selectedWhere = entry ? entry.where : null;
  updateWhereChips();
  diarioGenrePicker.setValues(entry ? entryGenres(entry) : ((prefill && prefill.genres) || []));
  diarioRatePaulo.value = (entry && entry.notaPaulo!=null) ? entry.notaPaulo : ((prefill && prefill.notaPaulo!=null) ? prefill.notaPaulo : '');
  diarioRateJulia.value = (entry && entry.notaJulia!=null) ? entry.notaJulia : ((prefill && prefill.notaJulia!=null) ? prefill.notaJulia : '');
  syncRateSliders();
  diarioObsInput.value = entry ? (entry.obs || '') : '';
  diarioModalRemove.style.display = entry ? 'block' : 'none';
  diarioModalOverlay.classList.add('open');
  if(entry){
    diarioPoster.state.pending = undefined;
    diarioPoster.render(entry);
  } else if(prefill && prefill.poster){
    diarioPoster.state.pending = prefill.poster;
    diarioPoster.render({ poster: prefill.poster });
  } else if(prefill && prefill.oscarId != null){
    // Sem capa própria ainda: tenta reaproveitar a capa já buscada pela
    // roleta pra esse mesmo filme (mesmo id no cache da Wikipédia).
    diarioPoster.state.pending = undefined;
    diarioPoster.render({ id: prefill.oscarId, title: prefill.title, y: prefill.y || '' });
  } else {
    diarioPoster.state.pending = undefined;
    diarioPoster.render(null);
  }
  setTimeout(()=> diarioTitleInput.focus(), 150);
}
function closeDiarioModal(){
  diarioModalOverlay.classList.remove('open');
  diarioEditId = null;
  convertingWatchlistId = null;
  currentDiarioOscarId = null;
  currentDiarioMarvelId = null;
  currentDiarioMedia = null;
}

function updateDiarioDupWarning(){
  const dup = findDuplicateDiario(diarioTitleInput.value, diarioEditId);
  diarioDupWarning.style.display = dup ? 'block' : 'none';
}
diarioTitleInput.addEventListener('input', updateDiarioDupWarning);

addMovieBtn.addEventListener('click', ()=>{ playClick(); openDiarioModal(null); });

diarioModalSave.addEventListener('click', ()=>{
  const title = diarioTitleInput.value.trim();
  if(!title){ diarioTitleInput.focus(); return; }
  playClick();
  const p = clampRating(diarioRatePaulo.value);
  const j = clampRating(diarioRateJulia.value);
  const obs = diarioObsInput.value.trim();
  const genres = diarioGenrePicker.getValues();
  const wasNewEntry = !diarioEditId;

  let entryId = diarioEditId;
  let addedAt = Date.now();
  const pendingPoster = diarioPoster.state.pending;
  let poster = pendingPoster !== undefined ? pendingPoster : null;
  const existingEntry = entryId ? diario.find(e => e.id === entryId) : null;
  const tmdbFields = resolveTmdbFields(diarioTmdbPick, existingEntry, title);
  // Só grava esses campos quando existem (os filmes de antes ficam iguais)
  const marvelFields = {
    ...(currentDiarioMarvelId ? { marvelId: currentDiarioMarvelId } : {}),
    ...(currentDiarioMedia ? { media: currentDiarioMedia } : {}),
  };
  if(entryId){
    const entry = existingEntry;
    addedAt = entry ? entry.addedAt : Date.now();
    if(pendingPoster === undefined) poster = entry ? (entry.poster || null) : null;
    if(entry && (entry.title !== title || (entry.tmdbId ?? null) !== tmdbFields.tmdbId)){
      delete wikiCache[entry.id];
      saveWikiCache();
    }
    Object.assign(entry, { title, where:selectedWhere, notaPaulo:p, notaJulia:j, obs, poster, genres, oscarId:currentDiarioOscarId, ...tmdbFields, ...marvelFields });
  } else {
    entryId = 'd'+Date.now();
    diario.push({ id:entryId, title, where:selectedWhere, notaPaulo:p, notaJulia:j, obs, addedAt, poster, genres, oscarId:currentDiarioOscarId, ...tmdbFields, ...marvelFields });
  }
  saveDiarioLocal();

  if(wasNewEntry){
    burstConfetti(diarioModalSave);
    flareBurst(diarioModalSave);
    playChime();
    if(navigator.vibrate) navigator.vibrate([30,40,70]);
  }

  // Veio do "Já assisti" ou foi cadastrado direto no Diário: se o filme
  // estava no "Quero ver", sai de lá do mesmo jeito.
  let finishedConvertingId = convertingWatchlistId;
  if(!finishedConvertingId && wasNewEntry){
    const match = findWatchlistMatch(title, tmdbFields.tmdbId);
    if(match) finishedConvertingId = match.id;
  }
  const linkedOscarId = currentDiarioOscarId;
  closeDiarioModal();
  renderDiario();
  updateDiarioStats();

  if(cloudEnabled){
    // merge: preserva campos que não são editados aqui (ex: a ordem personalizada)
    setDoc(doc(diarioColRef, entryId), { title, where:selectedWhere, notaPaulo:p, notaJulia:j, obs, addedAt, poster, genres, oscarId:linkedOscarId, ...tmdbFields, ...marvelFields }, { merge:true })
      .catch(err => logCloudError('Falha ao sincronizar filme do diário', err));
  }

  if(finishedConvertingId){
    const moved = removeWatchlistEntry(finishedConvertingId);
    const createdId = entryId;
    if(moved){
      showUndoToast(`"${title}" foi pro Diário`, ()=>{
        removeDiarioEntry(createdId);
        restoreWatchlistEntry(moved);
      });
    }
  }

  // Filme do Oscar avaliado por aqui: mantém a Roleta em sincronia
  // (progresso, lista de assistidos, "só pendentes").
  if(linkedOscarId != null){
    data[linkedOscarId] = { watched:true, paulo:p, julia:j };
    saveData(linkedOscarId);
    renderGrid();
    updateProgress();
    if(currentPick && currentPick.id === linkedOscarId){
      showResult(MOVIES.findIndex(m => m.id === linkedOscarId), {withMedia:false});
    }
  }
});

// Tira um filme do Diário (e, se for do Oscar, da contagem da roleta).
// Devolve o que foi removido, pra dar pra desfazer.
function removeDiarioEntry(removedId){
  const removedEntry = diario.find(e => e.id === removedId);
  if(!removedEntry) return null;
  const removedOscarId = removedEntry.oscarId ?? null;
  const oscarData = removedOscarId != null && data[removedOscarId] ? { ...data[removedOscarId] } : null;
  diario = diario.filter(e => e.id !== removedId);
  saveDiarioLocal();
  renderDiario();
  updateDiarioStats();

  if(cloudEnabled){
    deleteDoc(doc(diarioColRef, removedId)).catch(err => logCloudError('Falha ao remover filme no servidor', err));
  }
  if(removedOscarId != null){
    delete data[removedOscarId];
    saveData(removedOscarId);
    refreshOscarAfterChange(removedOscarId);
  }
  return { entry: { ...removedEntry }, oscarData };
}

function restoreDiarioEntry(removed){
  const { entry, oscarData } = removed;
  diario = diario.filter(e => e.id !== entry.id).concat([entry]);
  saveDiarioLocal();
  renderDiario();
  updateDiarioStats();
  if(cloudEnabled){
    const { id, ...rest } = entry;
    setDoc(doc(diarioColRef, id), rest).catch(err => logCloudError('Falha ao restaurar filme do diário', err));
  }
  if(entry.oscarId != null && oscarData){
    data[entry.oscarId] = oscarData;
    saveData(entry.oscarId);
    refreshOscarAfterChange(entry.oscarId);
  }
}

function refreshOscarAfterChange(oscarId){
  renderGrid();
  updateProgress();
  if(currentPick && currentPick.id === oscarId){
    showResult(MOVIES.findIndex(m => m.id === oscarId), {withMedia:false});
  }
}

diarioModalRemove.addEventListener('click', ()=>{
  if(!diarioEditId) return;
  const removed = removeDiarioEntry(diarioEditId);
  closeDiarioModal();
  if(removed){
    showUndoToast(`"${removed.entry.title}" saiu do Diário`, ()=> restoreDiarioEntry(removed));
  }
});

diarioModalClose.addEventListener('click', closeDiarioModal);
diarioModalOverlay.addEventListener('click', (e)=>{ if(e.target === diarioModalOverlay) closeDiarioModal(); });

/* =====================================================
   QUERO VER — filmes indicados que ainda não assistiram
===================================================== */
const WATCHLIST_STORAGE_KEY = 'cinema-pj-watchlist';

function loadWatchlist(){
  try{
    const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if(raw) return JSON.parse(raw);
  }catch(e){}
  return [];
}
function saveWatchlistLocal(){
  storeLocal(WATCHLIST_STORAGE_KEY, ()=> JSON.stringify(watchlist));
}
let watchlist = loadWatchlist();

function findDuplicateWatchlist(title, excludeId){
  const norm = normalizeTitle(title);
  if(!norm) return null;
  return watchlist.find(e => e.id !== excludeId && normalizeTitle(e.title) === norm) || null;
}

// O mesmo filme no "Quero ver" (mesmo id do TMDB ou mesmo nome)
function sameMovie(a, b){
  if(a.tmdbId && b.tmdbId) return String(a.tmdbId) === String(b.tmdbId);
  const na = normalizeTitle(a.title);
  return !!na && na === normalizeTitle(b.title);
}
function findWatchlistMatch(title, tmdbId){
  return watchlist.find(e => sameMovie(e, { title, tmdbId })) || null;
}

/* Faxina: filme que já foi pro Diário depois de entrar no "Quero ver"
   mas ficou nos dois (por causa do bug antigo de sincronização) sai da
   lista. Quem entrou na lista depois de já estar no Diário (pra rever)
   fica. Roda uma vez por abertura, depois que a nuvem respondeu. */
const SWEEP_KEEP_KEY = 'cinema-pj-sweep-keep';
let sweepDone = false;
function sweepWatchedFromWatchlist(){
  if(sweepDone) return;
  sweepDone = true;
  let keep = [];
  try{ keep = JSON.parse(localStorage.getItem(SWEEP_KEEP_KEY) || '[]') || []; }catch(e){ keep = []; }
  const stale = watchlist.filter(w => !keep.includes(w.id) &&
    diario.some(d => sameMovie(w, d) && (d.addedAt || 0) >= (w.addedAt || 0)));
  if(!stale.length) return;
  const removed = stale.map(w => removeWatchlistEntry(w.id)).filter(Boolean);
  if(!removed.length) return;
  const msg = removed.length === 1
    ? `"${removed[0].title}" já estava no Diário e saiu da lista`
    : `${removed.length} filmes que já estavam no Diário saíram da lista`;
  showUndoToast(msg, ()=>{
    removed.forEach(restoreWatchlistEntry);
    // Desfez: esses ficam na lista de propósito, a faxina não mexe mais neles
    try{ localStorage.setItem(SWEEP_KEEP_KEY, JSON.stringify(keep.concat(removed.map(r => r.id)))); }catch(e){}
  });
}

const WATCHLIST_VIEW_KEY = 'cinema-pj-watchlist-view';
let watchlistView = localStorage.getItem(WATCHLIST_VIEW_KEY) || 'mural';
let watchlistReorderMode = false;

const watchlistGrid = document.getElementById('watchlistGrid');
const watchlistEmpty = document.getElementById('watchlistEmpty');
const watchlistSearch = document.getElementById('watchlistSearch');
const addWatchlistBtn = document.getElementById('addWatchlistBtn');
const watchlistModalOverlay = document.getElementById('watchlistModalOverlay');
const watchlistModalEyebrow = document.getElementById('watchlistModalEyebrow');
const watchlistTitleInput = document.getElementById('watchlistTitleInput');
const watchlistDupWarning = document.getElementById('watchlistDupWarning');
const watchlistDescInput = document.getElementById('watchlistDescInput');
const watchlistModalSave = document.getElementById('watchlistModalSave');
const watchlistModalRemove = document.getElementById('watchlistModalRemove');
const watchlistModalClose = document.getElementById('watchlistModalClose');
const watchlistMarkWatched = document.getElementById('watchlistMarkWatched');
const watchlistPosterPreview = document.getElementById('watchlistPosterPreview');
const watchlistPosterFile = document.getElementById('watchlistPosterFile');
const watchlistPosterClear = document.getElementById('watchlistPosterClear');
const watchlistPoster = setupPosterPicker(watchlistPosterPreview, watchlistPosterFile, watchlistPosterClear);
const watchlistGenreRow = document.getElementById('watchlistGenreRow');
const watchlistGenreFilterRow = document.getElementById('watchlistGenreFilterRow');

let watchlistEditId = null;

// Seletor de categoria dentro do modal (múltipla escolha, opcional)
const watchlistGenrePicker = createGenreMultiPicker(watchlistGenreRow, {
  emptyLabel: 'Sem categoria'
});

// Dropdown de filtro por categoria na lista ("mood do dia")
const watchlistGenreFilter = createGenreDropdown(watchlistGenreFilterRow, {
  allLabel: 'Todos os gêneros',
  buttonLabel: 'Gêneros',
  onSelect: ()=> renderWatchlist()
});

function renderWatchlist(){
  queueAchCheck();
  if(watchlistReorderMode){
    const sorted = [...watchlist].sort((a,b)=> (b.order ?? b.addedAt) - (a.order ?? a.addedAt));
    watchlistGrid.className = 'movie-grid';
    watchlistGrid.innerHTML = '';
    sorted.forEach(e=>{
      const card = document.createElement('div');
      card.className = 'movie-card reorder-item';
      card.dataset.entryId = e.id;
      card.innerHTML = `
        <div class="drag-handle">${iconHtml('grip-vertical')}</div>
        <div class="m-poster">${e.poster ? '' : '<div class="skeleton-poster"></div>'}</div>
        <div class="m-info">
          <div class="m-title">${escapeHtml(e.title)}</div>
          ${genreTextHtml(entryGenres(e))}
        </div>
      `;
      watchlistGrid.appendChild(card);
      const posterEl = card.querySelector('.m-poster');
      if(e.poster){
        posterEl.innerHTML = `<img class="m-poster-img" src="${posterSrc(e.poster, 'w185')}" decoding="async" alt="${escapeHtml(e.title)}" loading="lazy">`;
      } else {
        lazyLoadPoster(posterEl, lookupOf(e), 'm-poster-img');
      }
    });
    watchlistEmpty.style.display = sorted.length===0 ? 'block' : 'none';
    return;
  }

  const q = watchlistSearch.value.trim().toLowerCase();
  const filtered = watchlist
    .filter(e => !q || e.title.toLowerCase().includes(q))
    .filter(e => { const g = watchlistGenreFilter.getValue(); return !g || entryGenres(e).includes(g); })
    .sort((a,b) => (b.order ?? b.addedAt) - (a.order ?? a.addedAt));
  watchlistGrid.className = watchlistView === 'mural' ? 'diario-mural' : 'movie-grid';
  watchlistGrid.innerHTML = '';

  filtered.forEach(e=>{
    const card = document.createElement('div');

    if(watchlistView === 'mural'){
      card.className = 'mural-card';
      const hype = hypeHtml(e);
      card.innerHTML = `
        <div class="mural-poster"><div class="skeleton-poster"></div></div>
        ${hype ? `<div class="mural-hype">${hype}</div>` : ''}
        <div class="mural-overlay">
          <div>${escapeHtml(e.title)}</div>
        </div>
      `;
      card.addEventListener('click', ()=> openMovieView(e, 'watchlist', card));
      watchlistGrid.appendChild(card);
      const muralPosterEl = card.querySelector('.mural-poster');
      if(e.poster){
        muralPosterEl.innerHTML = `<img src="${posterSrc(e.poster, 'w342')}" decoding="async" alt="${escapeHtml(e.title)}" loading="lazy">`;
      } else {
        lazyLoadPoster(muralPosterEl, lookupOf(e), '');
      }
      return;
    }

    card.className = 'movie-card';
    const hypers = [e.wantPaulo && 'Paulo', e.wantJulia && 'Julia'].filter(Boolean);
    const lineParts = [];
    if(e.year) lineParts.push(`<span>${escapeHtml(String(e.year))}</span>`);
    if(hypers.length) lineParts.push(`<span class="m-hype">${iconHtml('flame')}${hypers.join(' e ')}</span>`);
    card.innerHTML = `
      <div class="m-poster">${e.poster ? '' : '<div class="skeleton-poster"></div>'}</div>
      <div class="m-info">
        <div class="m-title">${escapeHtml(e.title)}</div>
        ${lineParts.length ? `<div class="m-line">${lineParts.join('')}</div>` : ''}
        ${genreTextHtml(entryGenres(e))}
        ${e.description ? `<div class="m-desc">${escapeHtml(truncate(e.description, 90))}</div>` : ''}
      </div>
      <span class="m-chev">${iconHtml('chevron-right')}</span>
    `;
    card.addEventListener('click', ()=> openMovieView(e, 'watchlist', card));
    watchlistGrid.appendChild(card);
    const posterEl = card.querySelector('.m-poster');
    if(e.poster){
      posterEl.innerHTML = `<img class="m-poster-img" src="${posterSrc(e.poster, 'w185')}" decoding="async" alt="${escapeHtml(e.title)}" loading="lazy">`;
    } else {
      lazyLoadPoster(posterEl, lookupOf(e), 'm-poster-img');
    }
  });

  watchlistEmpty.style.display = filtered.length===0 ? 'block' : 'none';
  if(typeof rouletteMode !== 'undefined' && rouletteMode === 'watchlist'){ renderWatchlistRoulette(); }
}
function updateWatchlistStats(){
  document.getElementById('wTotal').textContent = watchlist.length;
}

function finishWatchlistReorder(orderedIds){
  const base = Date.now();
  orderedIds.forEach((id, idx)=>{
    const entry = watchlist.find(x => x.id === id);
    if(entry) entry.order = base - idx;
  });
  saveWatchlistLocal();
  if(cloudEnabled){
    orderedIds.forEach(id=>{
      const entry = watchlist.find(x => x.id === id);
      if(entry) updateDoc(doc(watchlistColRef, id), { order: entry.order }).catch(err => logCloudError('Falha ao sincronizar ordem da watchlist', err));
    });
  }
  renderWatchlist();
}
makeReorderable(watchlistGrid, finishWatchlistReorder);

const watchlistReorderBtn = document.getElementById('watchlistReorderBtn');
const watchlistReorderHint = document.getElementById('watchlistReorderHint');
watchlistReorderBtn.addEventListener('click', ()=>{
  playClick();
  watchlistReorderMode = !watchlistReorderMode;
  watchlistReorderBtn.classList.toggle('active', watchlistReorderMode);
  watchlistReorderBtn.querySelector('span').textContent = watchlistReorderMode ? 'Concluir' : 'Ordem';
  watchlistReorderHint.classList.toggle('show', watchlistReorderMode);
  document.getElementById('watchlistSearchWrap').style.display = watchlistReorderMode ? 'none' : '';
  document.querySelector('#panel-watchlist .toolbar-filters').style.visibility = watchlistReorderMode ? 'hidden' : '';
  document.getElementById('watchlistViewToggle').style.display = watchlistReorderMode ? 'none' : '';
  renderWatchlist();
});

const watchlistViewToggle = document.getElementById('watchlistViewToggle');
function updateWatchlistViewToggle(){
  [...watchlistViewToggle.children].forEach(btn=>{
    btn.classList.toggle('active', btn.dataset.view === watchlistView);
  });
}
watchlistViewToggle.addEventListener('click', (ev)=>{
  const btn = ev.target.closest('.view-toggle-btn');
  if(!btn) return;
  playClick();
  watchlistView = btn.dataset.view;
  try{ localStorage.setItem(WATCHLIST_VIEW_KEY, watchlistView); }catch(e){}
  updateWatchlistViewToggle();
  renderWatchlist();
});
updateWatchlistViewToggle();

// "Quer muito ver": cada um pode marcar — aumenta a chance na roleta
const watchlistWantBtns = {
  paulo: document.getElementById('watchlistWantPaulo'),
  julia: document.getElementById('watchlistWantJulia'),
};
let watchlistWant = { paulo:false, julia:false };
function updateWantButtons(){
  Object.entries(watchlistWantBtns).forEach(([who, btn]) => btn.classList.toggle('active', !!watchlistWant[who]));
}
Object.entries(watchlistWantBtns).forEach(([who, btn])=>{
  btn.addEventListener('click', ()=>{
    playClick();
    watchlistWant[who] = !watchlistWant[who];
    updateWantButtons();
  });
});
function hypeWeight(e){ return 1 + (e.wantPaulo ? 1 : 0) + (e.wantJulia ? 1 : 0); }
function hypeHtml(e){
  return (e.wantPaulo ? `<span class="hype-chip p" title="Paulo quer muito">${iconHtml('flame')}</span>` : '')
       + (e.wantJulia ? `<span class="hype-chip j" title="Julia quer muito">${iconHtml('flame')}</span>` : '');
}

// Dados que passam da watchlist pro Diário quando marcam "já assisti"
function watchlistToDiarioPrefill(entry){
  return {
    title: entry.title,
    poster: entry.poster,
    genres: entryGenres(entry),
    tmdb: entry.tmdbId ? { tmdbId: entry.tmdbId, year: entry.year ?? null, overview: entry.overview ?? null } : null,
  };
}

let watchlistTmdbPick = null;
const watchlistSuggest = attachMovieSuggest(watchlistTitleInput, document.getElementById('watchlistSuggest'), {
  onPickTmdb: (r)=>{
    watchlistTitleInput.value = r.title;
    updateWatchlistDupWarning();
    watchlistTmdbPick = tmdbPickOf(r);
    const poster = tmdbPoster(r.poster_path);
    if(poster){
      watchlistPoster.state.pending = poster;
      watchlistPoster.render({ poster });
    }
    if(!watchlistGenrePicker.getValues().length) watchlistGenrePicker.setValues(mapTmdbGenres(r.genre_ids));
    if(!watchlistDescInput.value.trim() && r.overview) watchlistDescInput.value = r.overview;
  },
});

function openWatchlistModal(entry){
  watchlistEditId = entry ? entry.id : null;
  watchlistTmdbPick = null;
  watchlistSuggest.hide();
  watchlistWant = { paulo: !!(entry && entry.wantPaulo), julia: !!(entry && entry.wantJulia) };
  updateWantButtons();
  watchlistModalEyebrow.textContent = entry ? 'Editar item' : 'Novo filme pra ver';
  watchlistTitleInput.value = entry ? entry.title : '';
  updateWatchlistDupWarning();
  watchlistDescInput.value = entry ? (entry.description || '') : '';
  watchlistGenrePicker.setValues(entry ? entryGenres(entry) : []);
  watchlistModalRemove.style.display = entry ? 'block' : 'none';
  watchlistMarkWatched.style.display = entry ? 'block' : 'none';
  watchlistModalOverlay.classList.add('open');
  watchlistPoster.state.pending = undefined;
  watchlistPoster.render(entry);
  setTimeout(()=> watchlistTitleInput.focus(), 150);
}
function closeWatchlistModal(){
  watchlistModalOverlay.classList.remove('open');
  watchlistEditId = null;
}

function updateWatchlistDupWarning(){
  const dup = findDuplicateWatchlist(watchlistTitleInput.value, watchlistEditId);
  watchlistDupWarning.style.display = dup ? 'block' : 'none';
}
watchlistTitleInput.addEventListener('input', updateWatchlistDupWarning);

addWatchlistBtn.addEventListener('click', ()=>{ playClick(); openWatchlistModal(null); });

watchlistModalSave.addEventListener('click', ()=>{
  const title = watchlistTitleInput.value.trim();
  if(!title){ watchlistTitleInput.focus(); return; }
  playClick();
  const description = watchlistDescInput.value.trim();
  const genres = watchlistGenrePicker.getValues();

  let entryId = watchlistEditId;
  let addedAt = Date.now();
  const pendingPoster = watchlistPoster.state.pending;
  let poster = pendingPoster !== undefined ? pendingPoster : null;
  const existingEntry = entryId ? watchlist.find(e => e.id === entryId) : null;
  const tmdbFields = resolveTmdbFields(watchlistTmdbPick, existingEntry, title);
  const want = { wantPaulo: !!watchlistWant.paulo, wantJulia: !!watchlistWant.julia };
  if(entryId){
    const entry = existingEntry;
    addedAt = entry ? entry.addedAt : Date.now();
    if(pendingPoster === undefined) poster = entry ? (entry.poster || null) : null;
    if(entry && (entry.title !== title || (entry.tmdbId ?? null) !== tmdbFields.tmdbId)){
      delete wikiCache[entry.id];
      saveWikiCache();
    }
    Object.assign(entry, { title, description, poster, genres, ...tmdbFields, ...want });
  } else {
    entryId = 'w'+Date.now();
    watchlist.push({ id:entryId, title, description, addedAt, poster, genres, ...tmdbFields, ...want });
  }
  saveWatchlistLocal();
  closeWatchlistModal();
  renderWatchlist();
  updateWatchlistStats();

  if(cloudEnabled){
    // merge: preserva campos que não são editados aqui (ex: a ordem personalizada)
    setDoc(doc(watchlistColRef, entryId), { title, description, addedAt, poster, genres, ...tmdbFields, ...want }, { merge:true })
      .catch(err => logCloudError('Falha ao sincronizar item da watchlist', err));
  }
});

// Devolve uma cópia do item removido (pra dar pra desfazer)
function removeWatchlistEntry(id){
  const removed = watchlist.find(e => e.id === id);
  watchlist = watchlist.filter(e => e.id !== id);
  saveWatchlistLocal();
  renderWatchlist();
  updateWatchlistStats();
  if(cloudEnabled){
    deleteDoc(doc(watchlistColRef, id)).catch(err => logCloudError('Falha ao remover item no servidor', err));
  }
  return removed ? { ...removed } : null;
}

function restoreWatchlistEntry(entry){
  watchlist = watchlist.filter(e => e.id !== entry.id).concat([entry]);
  saveWatchlistLocal();
  renderWatchlist();
  updateWatchlistStats();
  if(cloudEnabled){
    const { id, ...rest } = entry;
    setDoc(doc(watchlistColRef, id), rest).catch(err => logCloudError('Falha ao restaurar item da watchlist', err));
  }
}

/* Confirmação ("Deseja mesmo…?") por cima de qualquer janela.
   Devolve uma promessa: true no "Sim", false em cancelar/fora/Esc. */
function askConfirm({ title, text, confirmLabel, cancelLabel }){
  return new Promise((resolve)=>{
    const ov = document.createElement('div');
    ov.className = 'confirm-ov';
    ov.setAttribute('role', 'alertdialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = `
      <div class="confirm-card">
        <div class="confirm-icon">${iconHtml('trash-2')}</div>
        <h3 class="confirm-title">${escapeHtml(title)}</h3>
        ${text ? `<p class="confirm-text">${escapeHtml(text)}</p>` : ''}
        <div class="confirm-actions">
          <button type="button" class="confirm-btn danger" data-ans="yes">${escapeHtml(confirmLabel || 'Sim, remover')}</button>
          <button type="button" class="confirm-btn" data-ans="no">${escapeHtml(cancelLabel || 'Cancelar')}</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    void ov.offsetWidth;
    ov.classList.add('in');
    let done = false;
    const finish = (ans)=>{
      if(done) return;
      done = true;
      document.removeEventListener('keydown', onKey, true);
      ov.classList.remove('in');
      setTimeout(()=> ov.remove(), 220);
      resolve(ans);
    };
    const onKey = (e)=>{ if(e.key === 'Escape'){ e.stopPropagation(); finish(false); } };
    document.addEventListener('keydown', onKey, true);
    ov.addEventListener('click', (e)=>{
      const b = e.target.closest('[data-ans]');
      if(b){ playClick(); finish(b.dataset.ans === 'yes'); }
      else if(e.target === ov) finish(false);
    });
  });
}

watchlistModalRemove.addEventListener('click', async ()=>{
  const id = watchlistEditId;
  if(!id) return;
  const entry = watchlist.find(e => e.id === id);
  if(!entry) return;
  playClick();
  const ok = await askConfirm({
    title: 'Deseja mesmo remover?',
    text: `"${entry.title}" vai sair da lista "Quero ver".`,
    confirmLabel: 'Sim, remover',
  });
  if(!ok) return;
  const removed = removeWatchlistEntry(id);
  closeWatchlistModal();
  if(removed){
    showUndoToast(`"${removed.title}" saiu da lista`, ()=> restoreWatchlistEntry(removed));
  }
});

watchlistMarkWatched.addEventListener('click', ()=>{
  if(!watchlistEditId) return;
  const entry = watchlist.find(e => e.id === watchlistEditId);
  if(!entry) return;
  playClick();
  convertingWatchlistId = entry.id;
  closeWatchlistModal();
  openDiarioModal(null, watchlistToDiarioPrefill(entry));
});

watchlistModalClose.addEventListener('click', closeWatchlistModal);
watchlistModalOverlay.addEventListener('click', (e)=>{ if(e.target === watchlistModalOverlay) closeWatchlistModal(); });
watchlistSearch.addEventListener('input', renderWatchlist);

/* =====================================================
   TELA DE LEITURA — abre ao clicar num filme do Diário ou
   da Watchlist, com pôster, gêneros, nota (Diário) ou
   sinopse (Watchlist). A edição só acontece explicitamente
   pelo botão "Editar".
===================================================== */
const movieViewOverlay = document.getElementById('movieViewOverlay');
const movieViewClose = document.getElementById('movieViewClose');
const movieViewPhoto = document.getElementById('movieViewPhoto');
const movieViewGenres = document.getElementById('movieViewGenres');
const movieViewTitle = document.getElementById('movieViewTitle');
const movieViewMeta = document.getElementById('movieViewMeta');
const movieViewRating = document.getElementById('movieViewRating');
const movieViewRatingPaulo = document.getElementById('movieViewRatingPaulo');
const movieViewRatingJulia = document.getElementById('movieViewRatingJulia');
const movieViewObsSection = document.getElementById('movieViewObsSection');
const movieViewObsTitle = document.getElementById('movieViewObsTitle');
const movieViewObsText = document.getElementById('movieViewObsText');
const movieViewEditBtn = document.getElementById('movieViewEditBtn');
const movieViewMarkWatchedBtn = document.getElementById('movieViewMarkWatchedBtn');

const movieViewCard = movieViewOverlay.querySelector('.view-card');
const movieViewOverviewSection = document.getElementById('movieViewOverviewSection');
const movieViewOverviewText = document.getElementById('movieViewOverviewText');
const movieViewProvidersSection = document.getElementById('movieViewProvidersSection');
const movieViewProviders = document.getElementById('movieViewProviders');
const movieViewEyebrow = document.getElementById('movieViewEyebrow');
const movieViewTagline = document.getElementById('movieViewTagline');
const movieViewMedia = document.getElementById('movieViewMedia');
const movieViewBarPaulo = document.getElementById('movieViewBarPaulo');
const movieViewBarJulia = document.getElementById('movieViewBarJulia');
const movieViewScoreNote = document.getElementById('movieViewScoreNote');
const movieViewHype = document.getElementById('movieViewHype');
const movieViewOverviewMore = document.getElementById('movieViewOverviewMore');

let viewingMovieEntry = null;
let viewingMovieKind = null; // 'diario' | 'watchlist' | 'favorito'

function setMovieViewImage(src, title){
  movieViewPhoto.innerHTML = src
    ? `<img src="${posterSrc(src)}" alt="${escapeHtml(title)}" onerror="handlePosterError(this)">`
    : posterPlaceholderHTML;
  applyTint(movieViewCard, posterSrc(src));
}

/* "Capa que voa": ao abrir um filme, o pôster do card viaja até a tela
   de leitura (e volta ao fechar).
   Técnica FLIP feita à mão: uma cópia da capa (já carregada, tamanho
   grande) é animada só com transform/opacity via Web Animations — isso
   roda no compositor (GPU), sem redesenhar a página a cada quadro.
   A folha do filme sobe junto, também só com transform/opacity. */
// As animações são parte do app (pedido do Paulo e da Julia): ficam ligadas
// mesmo com "reduzir movimento" no sistema. Pra desligar, é só trocar por
// window.matchMedia('(prefers-reduced-motion: reduce)').
const reducedMotionQuery = { matches: false };
// Mola amortecida escrita como easing linear(): o movimento acelera,
// passa um tiquinho do ponto e assenta — como iOS. Sem suporte, cai
// numa curva parecida.
function springEase(zeta, w, fallback){
  try{ if(!CSS.supports('animation-timing-function', 'linear(0, 1)')) return fallback; }catch(e){ return fallback; }
  const wd = w * Math.sqrt(1 - zeta * zeta);
  const pts = [];
  for(let i = 0; i <= 56; i++){
    const t = i / 56;
    const v = i === 56 ? 1 : 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + (zeta * w / wd) * Math.sin(wd * t));
    pts.push(+v.toFixed(4));
  }
  return `linear(${pts.join(', ')})`;
}
const SPRING_OPEN = springEase(.76, 11.5, 'cubic-bezier(.22,1,.36,1)');
const SPRING_CLOSE = springEase(.95, 10.5, 'cubic-bezier(.4,0,.2,1)');
let viewOriginPoster = null;
let flyCleanup = null; // conclui na hora uma animação em andamento

function flyEnabled(){
  return !reducedMotionQuery.matches && typeof Element.prototype.animate === 'function';
}
function finishFlight(){
  if(!flyCleanup) return;
  const f = flyCleanup;
  flyCleanup = null;
  f();
}
// Posição inicial da folha (de baixo no celular, leve zoom no computador)
function sheetFromTransform(){
  return window.matchMedia('(min-width:640px)').matches ? 'translateY(14px) scale(.96)' : 'translateY(72px)';
}
/* Abrir/fechar o filme — "capa compartilhada".
   A capa do card vira a capa do topo da página numa peça só: uma moldura
   (o recorte 4:5 da página) e o pôster inteiro dentro dela, os dois
   movidos só por transform. A cada quadro a conta é feita pra moldura
   e pôster ficarem exatos, sem esticar a imagem. O degradê da página
   vem junto, dentro da moldura. A página sobe inteira por baixo com um
   fade. Nada de recorte animado (clip-path): só transform e opacity,
   que o celular faz na placa de vídeo, liso. */
function springSamples(zeta, w, n){
  const wd = w * Math.sqrt(1 - zeta * zeta);
  const out = [];
  for(let i = 0; i <= n; i++){
    const t = i / n;
    out.push(i === n ? 1 : 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + (zeta * w / wd) * Math.sin(wd * t)));
  }
  return out;
}
const VIEW_OPEN_CURVE = springSamples(.9, 10, 36);
const VIEW_CLOSE_CURVE = springSamples(1 - 1e-6, 11, 36);
const VIEW_OPEN_MS = 620;
const VIEW_CLOSE_MS = 460;
const lerp = (a, b, p) => a + (b - a) * p;
const lerpRect = (a, b, p) => ({ left: lerp(a.left, b.left, p), top: lerp(a.top, b.top, p), width: lerp(a.width, b.width, p), height: lerp(a.height, b.height, p) });

// Monta a capa que voa, já no lugar e tamanho da capa da página
function makeCoverFlyer(src, cover){
  const fullH = cover.width * 1.5;
  const crop = (fullH - cover.height) / 2;
  const wrap = document.createElement('div');
  wrap.className = 'fly-cover';
  const radius = parseFloat(getComputedStyle(movieViewCard).borderTopLeftRadius) || 0;
  Object.assign(wrap.style, { left: cover.left + 'px', top: cover.top + 'px', width: cover.width + 'px', height: cover.height + 'px', borderRadius: radius + 'px' });
  const img = document.createElement('img');
  img.alt = ''; img.decoding = 'sync'; img.src = src;
  Object.assign(img.style, { top: -crop + 'px', width: cover.width + 'px', height: fullH + 'px' });
  const fade = document.createElement('div');
  fade.className = 'fly-fade';
  const pageFade = movieViewCard.querySelector('.view-cover-fade');
  if(pageFade) fade.style.backgroundImage = getComputedStyle(pageFade).backgroundImage;
  wrap.append(img, fade);
  document.body.appendChild(wrap);
  // Pôster inteiro (2:3) quando a capa está no lugar final
  const full = { left: cover.left, top: cover.top - crop, width: cover.width, height: fullH };
  return { wrap, img, fade, full, crop };
}
// Quadros-chave da moldura e do pôster: de `poster` (card) até a capa da página.
// `curve` dá o progresso em cada quadro (0 = no card, 1 = na página).
function flyerFrames(f, cover, poster, curve){
  const wrapK = [], imgK = [];
  const n = curve.length - 1;
  curve.forEach((p, i)=>{
    const V = lerpRect(poster, cover, p);        // janela visível
    const I = lerpRect(poster, f.full, p);       // pôster inteiro
    const sx = V.width / cover.width, sy = V.height / cover.height;
    wrapK.push({ offset: i / n, transform: `translate3d(${(V.left - cover.left).toFixed(2)}px, ${(V.top - cover.top).toFixed(2)}px, 0) scale(${sx.toFixed(5)}, ${sy.toFixed(5)})` });
    const lx = (I.left - V.left) / sx, ly = (I.top - V.top) / sy;
    const lw = I.width / sx, lh = I.height / sy;
    imgK.push({ offset: i / n, transform: `translate3d(${lx.toFixed(2)}px, ${(ly + f.crop).toFixed(2)}px, 0) scale(${(lw / cover.width).toFixed(5)}, ${(lh / f.full.height).toFixed(5)})` });
  });
  return { wrapK, imgK };
}

// Palco do voo: a capa voa POR BAIXO do texto da página (o nome do filme
// fica em cima da capa). Pra isso, durante o voo a folha fica sem fundo
// e uma cópia lisa do fundo dela vai por baixo da capa; o escurecido da
// tela também vira uma camada própria (o overlay em si não pode apagar,
// senão apagaria a capa junto).
function makeFlightStage(){
  const dim = document.createElement('div');
  dim.className = 'fly-dim';
  const sheet = document.createElement('div');
  sheet.className = 'fly-sheet';
  const r = movieViewCard.getBoundingClientRect();
  const cs = getComputedStyle(movieViewCard);
  Object.assign(sheet.style, {
    left: r.left + 'px', top: r.top + 'px', width: r.width + 'px',
    height: Math.max(0, Math.min(r.bottom, window.innerHeight + 80) - r.top) + 'px',
    backgroundColor: cs.backgroundColor, backgroundImage: cs.backgroundImage,
    borderRadius: cs.borderRadius,
  });
  movieViewOverlay.insertBefore(sheet, movieViewOverlay.firstChild);
  movieViewOverlay.insertBefore(dim, sheet);
  movieViewOverlay.classList.add('flying');
  movieViewCard.classList.add('flying');
  return {
    dim, sheet,
    put(el){ movieViewOverlay.insertBefore(el, movieViewCard); },
    remove(){
      dim.remove(); sheet.remove();
      movieViewOverlay.classList.remove('flying');
      movieViewCard.classList.remove('flying');
    },
  };
}

function animateViewOpen(fromPoster, src){
  finishFlight();
  const poster = fromPoster.getBoundingClientRect();
  movieViewOverlay.classList.add('no-anim', 'open');
  movieViewCard.classList.add('cover-settled', 'calm');
  const cover = movieViewPhoto.getBoundingClientRect();
  const stage = makeFlightStage();
  const f = makeCoverFlyer(src, cover);
  stage.put(f.wrap);
  const { wrapK, imgK } = flyerFrames(f, cover, poster, VIEW_OPEN_CURVE);
  movieViewPhoto.style.visibility = 'hidden';
  fromPoster.style.visibility = 'hidden';

  const sheetIn = [{ opacity: 0, transform: 'translate3d(0, 34px, 0)' }, { opacity: 1, transform: 'none' }];
  const sheetOpts = { duration: 520, delay: 70, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' };
  const anims = [
    f.wrap.animate(wrapK, { duration: VIEW_OPEN_MS, easing: 'linear' }),
    f.img.animate(imgK, { duration: VIEW_OPEN_MS, easing: 'linear' }),
    f.fade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: VIEW_OPEN_MS * .8, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'backwards' }),
    stage.dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.7,.3,1)' }),
    movieViewCard.animate(sheetIn, sheetOpts),
    stage.sheet.animate(sheetIn, sheetOpts),
  ];
  const done = ()=>{
    anims.forEach(a => a.cancel());
    f.wrap.remove();
    stage.remove();
    movieViewPhoto.style.visibility = '';
    fromPoster.style.visibility = '';
    movieViewOverlay.classList.remove('no-anim');
  };
  // Só troca a cópia pela capa de verdade quando a de verdade já está pintável
  const realImg = movieViewPhoto.querySelector('img');
  const ready = realImg && realImg.decode ? realImg.decode().catch(()=>{}) : Promise.resolve();
  flyCleanup = done;
  const end = ()=>{ if(flyCleanup === done){ flyCleanup = null; done(); } };
  Promise.all([anims[0].finished.catch(()=>{}), ready]).then(end);
  setTimeout(end, VIEW_OPEN_MS + 900);
}

// Termina a animação quando ela acabar — ou, por segurança, depois do
// tempo dela (se o navegador pausar os quadros, a tela não fica presa)
function settleFlight(done, anim, ms){
  flyCleanup = done;
  const end = ()=>{ if(flyCleanup === done){ flyCleanup = null; done(); } };
  anim.finished.then(end).catch(()=>{});
  setTimeout(end, ms + 250);
}

/* Fechar: o contrário. A página desce e some rápido; a capa volta pro
   card perdendo o degradê no caminho. */
function animateViewClose(back){
  finishFlight();
  const photoImg = movieViewPhoto.querySelector('img');
  const src = photoImg && photoImg.complete && photoImg.naturalWidth ? (photoImg.currentSrc || photoImg.src) : null;
  const canFly = src && back && back.isConnected && isOnScreen(back);
  const dragged = movieViewCard.style.transform;
  movieViewOverlay.classList.add('no-anim');

  let anims, flyer = null, stage = null;
  if(canFly){
    const target = back.getBoundingClientRect();
    const cover = movieViewPhoto.getBoundingClientRect();
    // mede o fundo sem o deslocamento do arraste (ele é reaplicado na animação)
    movieViewCard.style.transform = '';
    stage = makeFlightStage();
    movieViewCard.style.transform = dragged;
    flyer = makeCoverFlyer(src, cover);
    stage.put(flyer.wrap);
    const { wrapK, imgK } = flyerFrames(flyer, cover, target, VIEW_CLOSE_CURVE.map(p => 1 - p));
    movieViewPhoto.style.visibility = 'hidden';
    back.style.visibility = 'hidden';
    // Arrastada pra baixo, a folha continua de onde o dedo largou
    const sheetOut = [{ opacity: 1, transform: dragged || 'none' }, { opacity: 0, transform: `translate3d(0, ${dragged ? movieViewCard.offsetHeight * .4 : 30}px, 0)` }];
    const sheetOpts = { duration: 220, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' };
    if(dragged) stage.sheet.style.transform = dragged;
    anims = [
      flyer.wrap.animate(wrapK, { duration: VIEW_CLOSE_MS, easing: 'linear', fill: 'forwards' }),
      flyer.img.animate(imgK, { duration: VIEW_CLOSE_MS, easing: 'linear', fill: 'forwards' }),
      flyer.fade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: VIEW_CLOSE_MS * .6, easing: 'ease-out', fill: 'forwards' }),
      movieViewCard.animate(sheetOut, sheetOpts),
      stage.sheet.animate(sheetOut, sheetOpts),
      stage.dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: VIEW_CLOSE_MS, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' }),
    ];
  } else {
    // Sem card pra pousar: a folha desce (continuando o arraste, se houver)
    const cardTo = dragged ? `translate3d(0, ${movieViewCard.offsetHeight}px, 0)` : sheetFromTransform();
    anims = [
      movieViewCard.animate(
        [{ transform: dragged || 'none', opacity: 1 }, { transform: cardTo, opacity: dragged ? 1 : 0 }],
        { duration: dragged ? 320 : 280, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }
      ),
      movieViewOverlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'ease-in', fill: 'forwards' }),
    ];
  }
  const done = ()=>{
    movieViewOverlay.classList.remove('open');
    void movieViewOverlay.offsetWidth; // aplica o "fechado" antes de religar as transições do CSS
    anims.forEach(a => a.cancel());
    if(flyer) flyer.wrap.remove();
    if(stage) stage.remove();
    movieViewPhoto.style.visibility = '';
    if(canFly) back.style.visibility = '';
    movieViewCard.style.transform = '';
    movieViewCard.classList.remove('calm');
    movieViewOverlay.style.backgroundColor = '';
    movieViewOverlay.classList.remove('no-anim');
  };
  settleFlight(done, anims[0], canFly ? VIEW_CLOSE_MS : 320);
}

// Aquece a cor da capa assim que o dedo encosta no card (o clique vem
// ~100ms depois), pra tela já abrir na cor certa sem repintar no meio.
document.addEventListener('pointerdown', (ev)=>{
  const poster = ev.target.closest && ev.target.closest('.movie-card, .mural-card, .fav-slot, .recent-card');
  const src = loadedImgSrc(originPosterOf(poster));
  if(src) posterColor(src);
}, { passive: true });

function originPosterOf(el){
  if(!el) return null;
  const sel = '.m-poster, .mural-poster, .fav-poster, .recent-poster';
  return el.matches(sel) ? el : el.querySelector(sel);
}
function loadedImgSrc(posterEl){
  const img = posterEl && posterEl.querySelector('img');
  return img && img.complete && img.naturalWidth ? (img.currentSrc || img.src) : null;
}
function isOnScreen(el){
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;
}

function openMovieView(entry, kind, originEl){
  viewingMovieEntry = entry;
  viewingMovieKind = kind;
  const fromPoster = originPosterOf(originEl);
  viewOriginPoster = fromPoster;

  movieViewPhoto.innerHTML = '<div class="skeleton-poster"></div>';
  // A capa que já está carregada no card serve na hora (e é ela que "voa")
  const knownPoster = (kind === 'favorito' ? favoritePoster(entry) : entry.poster) || loadedImgSrc(fromPoster);
  if(knownPoster){
    setMovieViewImage(knownPoster, entry.title);
  } else {
    const lookupId = kind === 'favorito' ? (entry.diarioId || entry.id) : entry.id;
    getMovieInfo({ id: lookupId, t: entry.title, y: entry.year || '', tmdbId: entry.tmdbId || null }).then(info=>{
      if(viewingMovieEntry !== entry) return;
      setMovieViewImage((info && info.found && info.image) ? info.image : null, entry.title);
    }).catch(()=>{
      if(viewingMovieEntry === entry) setMovieViewImage(null, entry.title);
    });
  }

  const eyebrows = {
    diario: 'No nosso diário',
    watchlist: 'Na lista pra ver',
    favorito: entry.who === 'julia' ? 'Favorito da Julia' : 'Favorito do Paulo',
  };
  movieViewEyebrow.textContent = eyebrows[kind] || '';
  movieViewEyebrow.className = 'view-eyebrow' + (kind === 'favorito' ? ' who-' + entry.who : '');

  const genresHtml = kind === 'favorito' ? '' : genreChipsHtml(entryGenres(entry));
  movieViewGenres.innerHTML = genresHtml;
  movieViewGenres.style.display = genresHtml ? 'flex' : 'none';

  movieViewTitle.textContent = entry.title;
  movieViewTagline.hidden = true;
  movieViewTagline.textContent = '';
  renderViewMeta(entry, kind, null);

  // Notas: anel com a média do casal + barra de cada um
  movieViewCard.classList.remove('view-in');
  if(kind === 'diario'){
    const media = computeMedia(entry);
    const p = entry.notaPaulo, j = entry.notaJulia;
    movieViewRating.style.display = 'grid';
    movieViewRating.classList.toggle('perfect', media === 10);
    movieViewMedia.textContent = media != null ? formatNum(media) : '—';
    movieViewCard.style.setProperty('--ring-off', String(100 - (media != null ? media * 10 : 0)));
    movieViewRatingPaulo.textContent = p != null ? formatNum(p) : '—';
    movieViewRatingJulia.textContent = j != null ? formatNum(j) : '—';
    movieViewBarPaulo.style.setProperty('--w', (p != null ? p * 10 : 0) + '%');
    movieViewBarJulia.style.setProperty('--w', (j != null ? j * 10 : 0) + '%');
    movieViewScoreNote.textContent = scoreNote(p, j, media);
  } else {
    movieViewRating.style.display = 'none';
  }

  // Quem quer ver (lista "Quero ver")
  const hypers = kind === 'watchlist' ? [entry.wantPaulo && 'Paulo', entry.wantJulia && 'Julia'].filter(Boolean) : [];
  movieViewHype.hidden = !hypers.length;
  movieViewHype.innerHTML = hypers.map(n => `<span>${iconHtml('flame')} ${n} quer muito</span>`).join('');

  const obsContent = kind === 'diario' ? entry.obs : entry.description;
  movieViewObsTitle.textContent = { diario:'Nossa resenha', watchlist:'Por que guardamos', favorito:'Por que é favorito' }[kind];
  if(obsContent){
    movieViewObsSection.style.display = 'block';
    movieViewObsText.textContent = obsContent;
  } else {
    movieViewObsSection.style.display = 'none';
  }

  // Sinopse oficial (do TMDB), quando não é o mesmo texto já mostrado acima
  const overview = entry.overview && entry.overview !== obsContent ? shortSynopsis(entry.overview) : '';
  movieViewOverviewSection.style.display = overview ? 'block' : 'none';
  movieViewOverviewText.textContent = overview;
  if(!entry.overview && tmdbEnabled()){
    getMovieInfo(viewLookup(entry, kind)).then(info=>{
      if(viewingMovieEntry !== entry || !info || info.source !== 'tmdb' || !info.extract) return;
      const syn = shortSynopsis(info.extract);
      if(!syn || syn === obsContent) return;
      movieViewOverviewText.textContent = syn;
      movieViewOverviewSection.style.display = 'block';
      movieViewOverviewSection.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'ease-out' });
    }).catch(()=>{});
  }
  movieViewOverviewText.classList.add('clamped');
  movieViewOverviewMore.hidden = true;

  // Onde assistir: faz sentido pra quem ainda vai ver (watchlist) e pros favoritos
  if(tmdbEnabled() && (kind === 'watchlist' || kind === 'favorito')){
    movieViewProvidersSection.style.display = 'block';
    renderProviders(movieViewProviders, viewLookup(entry, kind), movieViewProvidersSection);
  } else {
    movieViewProvidersSection.style.display = 'none';
    movieViewProviders._provToken = null;
  }

  // Duração e slogan (TMDB): se já estão guardados entram junto com a
  // página; senão chegam depois, com um fade
  peekViewDetails(entry, kind);
  loadViewDetails(entry, kind);

  movieViewMarkWatchedBtn.style.display = kind === 'watchlist' ? 'flex' : 'none';

  movieViewOverlay.scrollTop = 0;
  const flySrc = loadedImgSrc(fromPoster);
  const canFly = flyEnabled() && fromPoster && flySrc && isOnScreen(fromPoster);
  const start = ()=>{
    if(viewingMovieEntry !== entry) return;
    if(canFly){
      animateViewOpen(fromPoster, flySrc);
      movieViewCard.classList.add('view-in');  // anel e barras enchem enquanto a capa pousa
    } else {
      finishFlight();
      movieViewCard.classList.add('cover-settled');
      movieViewCard.classList.remove('calm');
      movieViewOverlay.classList.add('open');
      requestAnimationFrame(()=>{
        if(viewingMovieEntry !== entry) return;
        void movieViewCard.offsetWidth;
        movieViewCard.classList.add('view-in');
      });
    }
    requestAnimationFrame(()=>{
      movieViewOverviewMore.hidden = !(movieViewOverviewText.scrollHeight > movieViewOverviewText.clientHeight + 2);
    });
  };
  // A cor da página sai da capa: espera ela (no máximo um instante) pra
  // não trocar o fundo no meio da animação
  const tintSrc = (movieViewPhoto.querySelector('img') || {}).getAttribute ? movieViewPhoto.querySelector('img').getAttribute('src') : null;
  if(canFly && tintSrc && !posterColorDone.has(colorKey(tintSrc))){
    let started = false;
    const go = ()=>{ if(!started){ started = true; start(); } };
    posterColor(tintSrc).then(go);
    setTimeout(go, 160);
  } else {
    start();
  }
}

function viewLookup(entry, kind){
  return kind === 'favorito'
    ? { id: entry.diarioId || entry.id, t: entry.title, y: entry.year || '', tmdbId: entry.tmdbId || null }
    : lookupOf(entry);
}

// Linha de informações: ano · duração · onde assistiram
function renderViewMeta(entry, kind, details){
  const parts = [];
  if(entry.year) parts.push(`<span>${escapeHtml(String(entry.year))}</span>`);
  if(details && details.runtime) parts.push(`<span>${formatRuntime(details.runtime)}</span>`);
  if(kind === 'diario' && entry.where){
    const whereIcon = entry.where === 'Cinema' ? 'clapperboard' : 'sofa';
    parts.push(`<span>${iconHtml(whereIcon)} ${escapeHtml(entry.where === 'Cinema' ? 'No cinema' : 'Em casa')}</span>`);
  }
  movieViewMeta.innerHTML = parts.join('');
  movieViewMeta.style.display = parts.length ? 'flex' : 'none';
}

// Uma frase sobre as notas dos dois
function scoreNote(p, j, media){
  if(media === 10) return 'Nota máxima dos dois. Clássico do casal.';
  if(p == null || j == null){
    if(p == null && j == null) return 'Ainda sem nota.';
    return p == null ? 'Só a Julia deu nota.' : 'Só o Paulo deu nota.';
  }
  const diff = Math.abs(p - j);
  if(diff < 0.05) return 'Mesma nota. Concordaram em tudo.';
  if(diff <= 1) return 'Quase a mesma nota.';
  return `${p > j ? 'Paulo' : 'Julia'} gostou mais (+${formatNum(diff)}).`;
}

function peekViewDetails(entry, kind){
  if(!tmdbEnabled()) return;
  const lookup = viewLookup(entry, kind);
  const c = wikiCache[lookup.id];
  const id = lookup.tmdbId || (c && c.source === 'tmdb' && c.tmdbId);
  const hit = id && detailsCache[id];
  if(!hit || Date.now() - hit.at >= DETAILS_TTL || !hit.data) return;
  renderViewMeta(entry, kind, hit.data);
  if(hit.data.tagline){
    movieViewTagline.textContent = hit.data.tagline;
    movieViewTagline.hidden = false;
  }
}

async function loadViewDetails(entry, kind){
  if(!tmdbEnabled()) return;
  try{
    const lookup = viewLookup(entry, kind);
    let tmdbId = lookup.tmdbId;
    if(!tmdbId){
      const info = await getMovieInfo(lookup);
      tmdbId = info && info.tmdbId;
    }
    if(!tmdbId || viewingMovieEntry !== entry) return;
    const d = await tmdbDetails(tmdbId);
    if(viewingMovieEntry !== entry || !d) return;
    const fresh = d.tagline && movieViewTagline.hidden;
    renderViewMeta(entry, kind, d);
    if(d.tagline){
      movieViewTagline.textContent = d.tagline;
      movieViewTagline.hidden = false;
      if(fresh) movieViewTagline.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
    }
  }catch(e){ /* sem detalhes extras, a tela continua completa */ }
}

movieViewOverviewMore.addEventListener('click', ()=>{
  movieViewOverviewText.classList.remove('clamped');
  movieViewOverviewMore.hidden = true;
});
// instant=true quando a tela fecha pra abrir outra (editar, mover pro Diário):
// aí a capa não volta voando pro card.
function closeMovieView(instant){
  const back = instant === true ? null : viewOriginPoster;
  viewOriginPoster = null;
  viewingMovieEntry = null;
  viewingMovieKind = null;
  if(!movieViewOverlay.classList.contains('open')) return;
  if(instant === true || !flyEnabled()){
    finishFlight();
    movieViewOverlay.classList.remove('open');
    return;
  }
  animateViewClose(back);
}
movieViewClose.addEventListener('click', closeMovieView);
movieViewOverlay.addEventListener('click', (e)=>{ if(e.target === movieViewOverlay) closeMovieView(); });

movieViewEditBtn.addEventListener('click', ()=>{
  const entry = viewingMovieEntry, kind = viewingMovieKind;
  closeMovieView(true);
  if(kind === 'diario') openDiarioModal(entry);
  else if(kind === 'favorito') openFavModal(entry.who, entry.slot);
  else openWatchlistModal(entry);
});
movieViewMarkWatchedBtn.addEventListener('click', ()=>{
  if(!viewingMovieEntry) return;
  const entry = viewingMovieEntry;
  playClick();
  closeMovieView(true);
  convertingWatchlistId = entry.id;
  openDiarioModal(null, watchlistToDiarioPrefill(entry));
});

/* =====================================================
   Folhas arrastáveis: no celular, puxar a janela pra baixo
   (com ela rolada no topo) fecha. A folha segue o dedo; se
   soltar antes do ponto, volta com uma molinha.
===================================================== */
const sheetDesktopQuery = window.matchMedia('(min-width:640px)');
const SHEET_DRAG_IGNORE = 'input, textarea, select, .genre-dropdown-menu, .suggest-list, .drag-handle, canvas, .rating-chart';

function dismissSheet(overlay, closeFn){
  const card = overlay.querySelector('.modal-card');
  const from = card.style.transform || 'none';
  if(typeof card.animate !== 'function'){
    closeFn(); card.style.transform = ''; overlay.style.backgroundColor = ''; return;
  }
  const anims = [
    card.animate([{ transform: from }, { transform: `translate3d(0, ${card.offsetHeight + 40}px, 0)` }],
      { duration: 280, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }),
    overlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'ease-in', fill: 'forwards' }),
  ];
  let done = false;
  const finish = ()=>{
    if(done) return; done = true;
    overlay.classList.add('no-anim');
    closeFn();
    void overlay.offsetWidth;
    anims.forEach(a => a.cancel());
    card.style.transform = '';
    overlay.style.backgroundColor = '';
    overlay.classList.remove('no-anim');
  };
  anims[0].finished.then(finish).catch(()=>{});
  setTimeout(finish, 520);
}

function enableSheetDrag(overlay, onDismiss){
  const card = overlay.querySelector('.modal-card');
  if(!card) return;
  let st = null, dy = 0, dragging = false, lastY = 0, lastT = 0, vel = 0;
  card.addEventListener('touchstart', (e)=>{
    st = null;
    if(e.touches.length !== 1 || sheetDesktopQuery.matches) return;
    if(e.target.closest(SHEET_DRAG_IGNORE)) return;
    if(overlay.scrollTop > 2 || card.getAnimations && card.getAnimations().length) return;
    const t = e.touches[0];
    st = { x: t.clientX, y: t.clientY };
    dy = 0; dragging = false; vel = 0; lastY = t.clientY; lastT = e.timeStamp;
  }, { passive: true });
  card.addEventListener('touchmove', (e)=>{
    if(!st) return;
    const t = e.touches[0];
    const d = t.clientY - st.y, dx = t.clientX - st.x;
    if(!dragging){
      if(Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(d)){ st = null; return; }
      if(d < -4 || overlay.scrollTop > 2){ st = null; return; }
      if(d < 8) return;
      dragging = true;
      card.classList.add('sheet-dragging');
    }
    e.preventDefault();
    dy = Math.max(0, d - 8);
    const dt = e.timeStamp - lastT;
    if(dt > 0) vel = vel * .4 + ((t.clientY - lastY) / dt) * .6;
    lastY = t.clientY; lastT = e.timeStamp;
    card.style.transform = `translate3d(0, ${dy}px, 0)`;
    const fade = 1 - Math.min(1, dy / (card.offsetHeight || 600));
    overlay.style.backgroundColor = `rgba(2,2,4,${(.78 * fade).toFixed(3)})`;
  }, { passive: false });
  const end = ()=>{
    if(!st) return;
    st = null;
    if(!dragging) return;
    dragging = false;
    card.classList.remove('sheet-dragging');
    if(dy > Math.min(150, card.offsetHeight * .28) || (vel > .5 && dy > 30)){
      onDismiss();
    } else {
      const from = card.style.transform;
      card.style.transform = '';
      overlay.style.backgroundColor = '';
      if(typeof card.animate === 'function'){
        card.animate([{ transform: from }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.34,1.35,.64,1)' });
      }
    }
  };
  card.addEventListener('touchend', end);
  card.addEventListener('touchcancel', end);
}

document.addEventListener('keydown', (e)=>{
  if(e.key !== 'Escape') return;
  if(diarioModalOverlay.classList.contains('open')) closeDiarioModal();
  if(watchlistModalOverlay.classList.contains('open')) closeWatchlistModal();
  if(movieViewOverlay.classList.contains('open')) closeMovieView();
  if(favModalOverlay.classList.contains('open')) closeFavModal();
  if(settingsOverlay.classList.contains('open')) closeSettings();
  if(memoryOverlay.classList.contains('open')) closeMemory();
});

/* =====================================================
   ROLETA — alternância entre modo Oscar e modo "Nossa lista"
===================================================== */
const rouletteModeBtns = document.querySelectorAll('#rouletteModeSwitch .mode-btn');
const oscarRouletteMode = document.getElementById('oscarRouletteMode');
const watchlistRouletteMode = document.getElementById('watchlistRouletteMode');
let rouletteMode = 'oscar';

function setRouletteMode(mode){
  rouletteMode = mode;
  rouletteModeBtns.forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  oscarRouletteMode.hidden = mode !== 'oscar';
  watchlistRouletteMode.hidden = mode !== 'watchlist';
  document.getElementById('duoRouletteMode').hidden = mode !== 'duo';
  document.getElementById('marvelRouletteMode').hidden = mode !== 'marvel';
  document.getElementById('rouletteModeSwitch').dataset.active = mode;
  if(mode === 'marvel'){
    if(marvelReady) renderMarvel();
  } else if(mode === 'duo'){
    if(typeof renderDuo === 'function') try{ renderDuo(); }catch(e){}
  } else if(mode === 'watchlist'){
    renderWatchlistRoulette();
  } else if(!oscarReel.hasItems()){
    renderOscarReelIdle();
  } else {
    requestAnimationFrame(()=> oscarReel.relayout());
  }
}
rouletteModeBtns.forEach(b => b.addEventListener('click', ()=>{ playClick(); setRouletteMode(b.dataset.mode); }));
setRouletteMode('oscar');

/* =====================================================
   MARVEL — todos os filmes e séries do MCU na ordem
   cronológica oficial da Marvel (linha do tempo completa
   do Disney+, publicada pela Marvel em 22/10/2026), com as
   temporadas separadas. Capas e nomes em português vêm do
   TMDB. Assistido = tem nota no Diário com o marvelId do
   item, então sincroniza entre os dois celulares junto com
   o Diário.
===================================================== */
var marvelReady = false;   // var: o Diário chama antes desta parte existir
const MCU_TIMELINE = [
  {"t":"Olhos de Wakanda","o":"Eyes of Wakanda","k":"s","y":2025,"id":241388,"p":"/fcK54YvKdMTAugHOsBBK4kfrjb4.jpg","s":1},
  {"t":"Capitão América: O Primeiro Vingador","o":"Captain America: The First Avenger","k":"f","y":2011,"id":1771,"p":"/19wxfSXHhuJBRbbfUweCsfXFhpv.jpg"},
  {"t":"Agente Carter","o":"Agent Carter","k":"c","y":2013,"id":211387,"p":"/xg3uoTrWIWqZNHTNakxo2SGs5nE.jpg"},
  {"t":"Capitã Marvel","o":"Captain Marvel","k":"f","y":2019,"id":299537,"p":"/n3BisLdTMceUWcdP1ooP5VwN9JF.jpg"},
  {"t":"Homem de Ferro","o":"Iron Man","k":"f","y":2008,"id":1726,"p":"/mqN7RxojEiPoh3FTSTwOtwg7KAu.jpg"},
  {"t":"Homem de Ferro 2","o":"Iron Man 2","k":"f","y":2010,"id":10138,"p":"/vzROjQbgKWMVf2EldXipCcjpuBL.jpg"},
  {"t":"O Incrível Hulk","o":"The Incredible Hulk","k":"f","y":2008,"id":1724,"p":"/v1UXe9WlwkkZ5YrffUSPdYNeJz3.jpg"},
  {"t":"Aconteceu Uma Coisa Engraçada no Caminho do Martelo de Thor","o":"A Funny Thing Happened on the Way to Thor's Hammer","k":"c","y":2011,"id":76535,"p":"/m1qnAP74odRJzmgzoWmUHqDy7ff.jpg"},
  {"t":"Thor","o":"Thor","k":"f","y":2011,"id":10195,"p":"/aEV9QmgBqjRTdjsvdCgdK89tavQ.jpg"},
  {"t":"O Consultor","o":"The Consultant","k":"c","y":2011,"id":76122,"p":"/cfEXCNAAdCc8czAqdo4Me3iwuxM.jpg"},
  {"t":"Os Vingadores","o":"The Avengers","k":"f","y":2012,"id":24428,"p":"/PtSapjHdDjlVcsqdEo0u7rDE6i.jpg"},
  {"t":"Artigo 47","o":"Item 47","k":"c","y":2012,"id":119569,"p":"/hnSxG8clwLuAXEkp9emc8HCUcHD.jpg"},
  {"t":"Thor: O Mundo Sombrio","o":"Thor: The Dark World","k":"f","y":2013,"id":76338,"p":"/9qdqXIx2neypuT1kWKCTI2vsO4q.jpg"},
  {"t":"Homem de Ferro 3","o":"Iron Man 3","k":"f","y":2013,"id":68721,"p":"/C7MZwRTjvEy7gkWcLJeBGZFE1w.jpg"},
  {"t":"Todos Saúdem o Rei","o":"All Hail the King","k":"c","y":2014,"id":253980,"p":"/nuMSPXMWAY2adM5LEFH8TxWZ8nE.jpg"},
  {"t":"Capitão América: O Soldado Invernal","o":"Captain America: The Winter Soldier","k":"f","y":2014,"id":100402,"p":"/9sTDXtIIfHza1rAbmHU2djyzEXA.jpg"},
  {"t":"Guardiões da Galáxia","o":"Guardians of the Galaxy","k":"f","y":2014,"id":118340,"p":"/xaY92XMToaSnBuvCui3LHzNGqZB.jpg"},
  {"t":"Guardiões da Galáxia Vol. 2","o":"Guardians of the Galaxy Vol. 2","k":"f","y":2017,"id":283995,"p":"/jGtBLu0JAKf5JxhWgmF68HROzCA.jpg"},
  {"t":"Eu Sou Groot","o":"I Am Groot","k":"s","y":2022,"id":232125,"p":"/oZmqHnWJVQLOKOibDa34W4iGBZU.jpg","s":1},
  {"t":"Eu Sou Groot","o":"I Am Groot","k":"s","y":2023,"id":232125,"p":"/5MVybYeuZY7HSt3FhYvk4dMmYbD.jpg","s":2},
  {"t":"Demolidor","o":"Daredevil","k":"s","y":2015,"id":61889,"p":"/pg9F7J2vu0e3JxnJcfVy0u3lzMl.jpg","s":1},
  {"t":"Jessica Jones","o":"Jessica Jones","k":"s","y":2015,"id":38472,"p":"/jSD78FD0QV7IynLGO2mJqkKrZuC.jpg","s":1},
  {"t":"Vingadores: Era de Ultron","o":"Avengers: Age of Ultron","k":"f","y":2015,"id":99861,"p":"/uvzqTsRmUzk9mJVzX8cMSWMyM5l.jpg"},
  {"t":"Homem-Formiga","o":"Ant-Man","k":"f","y":2015,"id":102899,"p":"/lsiy4IcnbtChkayPMxLda2fq4xM.jpg"},
  {"t":"Demolidor","o":"Daredevil","k":"s","y":2016,"id":61889,"p":"/tt37OtTjsrCokPnHx0gqamOYhPo.jpg","s":2},
  {"t":"Luke Cage","o":"Luke Cage","k":"s","y":2016,"id":62126,"p":"/6N3SNpKmKFnLFLd6Z86ABAyKLOY.jpg","s":1},
  {"t":"Punho de Ferro","o":"Iron Fist","k":"s","y":2017,"id":62127,"p":"/aZIb5ZxJ0Ezy7c04Eza4iEmymet.jpg","s":1},
  {"t":"Os Defensores","o":"The Defenders","k":"s","y":2017,"id":62285,"p":"/shjEMJJuDmEK2jII264eiOOLz7N.jpg","s":1},
  {"t":"Capitão América: Guerra Civil","o":"Captain America: Civil War","k":"f","y":2016,"id":271110,"p":"/dsvUR5aEVSkB1Sro7nT6Khqik71.jpg"},
  {"t":"Viúva Negra","o":"Black Widow","k":"f","y":2021,"id":497698,"p":"/lrJ9QI2HMbO8N2S2r2v7fjtou5c.jpg"},
  {"t":"Pantera Negra","o":"Black Panther","k":"f","y":2018,"id":284054,"p":"/ubXNpxL2ASSzY0f8Hxv08pOsV2L.jpg"},
  {"t":"Homem-Aranha: De Volta ao Lar","o":"Spider-Man: Homecoming","k":"f","y":2017,"id":315635,"p":"/1nkwRL17cAGO8A1yu3miRBdvOsl.jpg"},
  {"t":"O Justiceiro","o":"The Punisher","k":"s","y":2017,"id":67178,"p":"/gTdha0fJb1c7InkpIRWBI1zrPHa.jpg","s":1},
  {"t":"Doutor Estranho","o":"Doctor Strange","k":"f","y":2016,"id":284052,"p":"/pb4clPWRJ5AKlSFu1HrrHdt5uAw.jpg"},
  {"t":"Jessica Jones","o":"Jessica Jones","k":"s","y":2018,"id":38472,"p":"/lwqvBhe3clcDGeDo1HPNRPexNgZ.jpg","s":2},
  {"t":"Luke Cage","o":"Luke Cage","k":"s","y":2018,"id":62126,"p":"/c5fdJHwr8tSNNvANaNa6OYABgUK.jpg","s":2},
  {"t":"Punho de Ferro","o":"Iron Fist","k":"s","y":2018,"id":62127,"p":"/ll2aRPjf0tc4g0oXn7KKTHaQFFP.jpg","s":2},
  {"t":"Demolidor","o":"Daredevil","k":"s","y":2018,"id":61889,"p":"/x7zUHG5cko4ZXQO2209Qc2aoyrc.jpg","s":3},
  {"t":"Thor: Ragnarok","o":"Thor: Ragnarok","k":"f","y":2017,"id":284053,"p":"/2K45Fp6koAVoeeYS6aMb9BeNt4F.jpg"},
  {"t":"O Justiceiro","o":"The Punisher","k":"s","y":2019,"id":67178,"p":"/wOTkx79g74xD562uq3MsTcTgetC.jpg","s":2},
  {"t":"Jessica Jones","o":"Jessica Jones","k":"s","y":2019,"id":38472,"p":"/tXieZw7BX2YccPzj7mVCnjsUoes.jpg","s":3},
  {"t":"Homem-Formiga e a Vespa","o":"Ant-Man and the Wasp","k":"f","y":2018,"id":363088,"p":"/5BKRuGVxx8qsB7WGSJ0oWRCHsgN.jpg"},
  {"t":"Vingadores: Guerra Infinita","o":"Avengers: Infinity War","k":"f","y":2018,"id":299536,"p":"/A4kvp7vY1BDLrrQIagRCffLKj1t.jpg"},
  {"t":"Vingadores: Ultimato","o":"Avengers: Endgame","k":"f","y":2019,"id":299534,"p":"/q6725aR8Zs4IwGMXzZT8aC8lh41.jpg"},
  {"t":"Loki","o":"Loki","k":"s","y":2021,"id":84958,"p":"/8uVqe9ThcuYVNdh4O0kuijIWMLL.jpg","s":1},
  {"t":"What If...?","o":"What If...?","k":"s","y":2021,"id":91363,"p":"/e7n55C4027aRPHNmjE8XIk8nKvZ.jpg","s":1},
  {"t":"Marvel Zumbis","o":"Marvel Zombies","k":"s","y":2025,"id":138505,"p":"/ifJayoMnxGF6Kgfn3xXfNcjtCrM.jpg","s":1},
  {"t":"WandaVision","o":"WandaVision","k":"s","y":2021,"id":85271,"p":"/ocbudBxA2Tpn3bWNwv2Tk8LGeAy.jpg","s":1},
  {"t":"Shang-Chi e a Lenda dos Dez Anéis","o":"Shang-Chi and the Legend of the Ten Rings","k":"f","y":2021,"id":566525,"p":"/d3wNegI8XJF8Kto6KhlqPicBRAp.jpg"},
  {"t":"Falcão e o Soldado Invernal","o":"The Falcon and the Winter Soldier","k":"s","y":2021,"id":88396,"p":"/w8Hi3GI4q1oR6EImrDWrAQFn8Ha.jpg","s":1},
  {"t":"Homem-Aranha: Longe de Casa","o":"Spider-Man: Far From Home","k":"f","y":2019,"id":429617,"p":"/tX0o4AdHpidgniTWwfzK0dNTKrc.jpg"},
  {"t":"Eternos","o":"Eternals","k":"f","y":2021,"id":524434,"p":"/2IgZIYa8iTQuLNIcVERwXmh8pUj.jpg"},
  {"t":"Homem-Aranha: Sem Volta Para Casa","o":"Spider-Man: No Way Home","k":"f","y":2021,"id":634649,"p":"/xaKydnMw6wR1MBAjS5seGPVusbs.jpg"},
  {"t":"Doutor Estranho no Multiverso da Loucura","o":"Doctor Strange in the Multiverse of Madness","k":"f","y":2022,"id":453395,"p":"/7pLIVfovuIf2KQOOvMsKx3Lanrg.jpg"},
  {"t":"Gavião Arqueiro","o":"Hawkeye","k":"s","y":2021,"id":88329,"p":"/62qfVDg4VK3kqZFxrRztPqSbal4.jpg","s":1},
  {"t":"Cavaleiro da Lua","o":"Moon Knight","k":"s","y":2022,"id":92749,"p":"/tkc7AVyUoG9VEeDvukN0TVqa24C.jpg","s":1},
  {"t":"Pantera Negra: Wakanda para Sempre","o":"Black Panther: Wakanda Forever","k":"f","y":2022,"id":505642,"p":"/cryEN3sWlgB2wTzcUNVtDGI8bkM.jpg"},
  {"t":"Eco","o":"Echo","k":"s","y":2024,"id":122226,"p":"/1rIPEimEdDsr53XFPaGA7b0vlp7.jpg","s":1},
  {"t":"Mulher-Hulk: Defensora de Heróis","o":"She-Hulk: Attorney at Law","k":"s","y":2022,"id":92783,"p":"/4xNH5hHPpTJptSWANyAX3OLZoNM.jpg","s":1},
  {"t":"Ms. Marvel","o":"Ms. Marvel","k":"s","y":2022,"id":92782,"p":"/4qoFtoPvFGjlIXYfFVNKhOwZ6zD.jpg","s":1},
  {"t":"Thor: Amor e Trovão","o":"Thor: Love and Thunder","k":"f","y":2022,"id":616037,"p":"/wSE3IdCWSrsAXkNC9XwnxgJJqIq.jpg"},
  {"t":"Coração de Ferro","o":"Ironheart","k":"s","y":2025,"id":114471,"p":"/ldsbYf8qhGyaUwKk6eHIHlfgewd.jpg","s":1},
  {"t":"Lobisomem na Noite","o":"Werewolf by Night","k":"e","y":2022,"id":894205,"p":"/qakD0XF0OPrOq8ghvZ1ZlYfNMEN.jpg"},
  {"t":"Guardiões da Galáxia: Especial de Festas","o":"The Guardians of the Galaxy Holiday Special","k":"e","y":2022,"id":774752,"p":"/uXuSnbuS215XeFnOkAdWMrADfDX.jpg"},
  {"t":"Homem-Formiga e a Vespa: Quantumania","o":"Ant-Man and the Wasp: Quantumania","k":"f","y":2023,"id":640146,"p":"/qZDafbofrZn46MmDwJS8fCSCe6l.jpg"},
  {"t":"Guardiões da Galáxia Vol. 3","o":"Guardians of the Galaxy Vol. 3","k":"f","y":2023,"id":447365,"p":"/4yycSPnchdNAZirGkmCYQwTd3cr.jpg"},
  {"t":"Invasão Secreta","o":"Secret Invasion","k":"s","y":2023,"id":114472,"p":"/2N892H3CirkrFC4vulZfMVSUbAZ.jpg","s":1},
  {"t":"As Marvels","o":"The Marvels","k":"f","y":2023,"id":609681,"p":"/wpp5KIwjtrKoWj5H0TSsJdqsDx7.jpg"},
  {"t":"Loki","o":"Loki","k":"s","y":2023,"id":84958,"p":"/59NBe1f8t1zaR7Wbi92qZDUtIDd.jpg","s":2},
  {"t":"What If...?","o":"What If...?","k":"s","y":2023,"id":91363,"p":"/4POD4lHnIIVO0gqH1wzBPz1vjK8.jpg","s":2},
  {"t":"Deadpool & Wolverine","o":"Deadpool & Wolverine","k":"f","y":2024,"id":533535,"p":"/cJFqqiDYprqExaXatu4AaoMzDG2.jpg"},
  {"t":"Agatha Desde Sempre","o":"Agatha All Along","k":"s","y":2024,"id":138501,"p":"/4VuOgFerQ5DdPyQ9eJKrvgpujSF.jpg","s":1},
  {"t":"What If...?","o":"What If...?","k":"s","y":2024,"id":91363,"p":"/rums9MaADaA4evOisBsPJ023lnT.jpg","s":3},
  {"t":"Demolidor: Renascido","o":"Daredevil: Born Again","k":"s","y":2025,"id":202555,"p":"/q4ZPou6KRFJZQqLUkISl6Dlagpz.jpg","s":1},
  {"t":"Capitão América: Admirável Mundo Novo","o":"Captain America: Brave New World","k":"f","y":2025,"id":822119,"p":"/5nbSgP8f5LMCI0PwVRRaHJaUmR3.jpg"},
  {"t":"Thunderbolts*","o":"Thunderbolts*","k":"f","y":2025,"id":986056,"p":"/zkysYSX51ddSPQuiDTjkGCS6vyh.jpg"},
  {"t":"Quarteto Fantástico: Primeiros Passos","o":"The Fantastic Four: First Steps","k":"f","y":2025,"id":617126,"p":"/8F2vIxWycANHW763lnx2hJVtjDC.jpg"},
  {"t":"Magnum","o":"Wonder Man","k":"s","y":2026,"id":198178,"p":"/sBYeTqItBMVfF1GdNJ2MsX7zwPB.jpg","s":1},
  {"t":"Demolidor: Renascido","o":"Daredevil: Born Again","k":"s","y":2026,"id":202555,"p":"/x9xM1mOXdPlbsdPPBa10z21q8Lz.jpg","s":2},
  {"t":"O Justiceiro: Uma Última Morte","o":"The Punisher: One Last Kill","k":"e","y":2026,"id":1439930,"p":"/ppRmgI2MbEOADvKKvlNoRJHPXOT.jpg"},
  {"t":"VisionQuest","o":"VisionQuest","k":"s","y":2026,"id":213375,"p":"/xK27l5uwaVyZSlENWnmLlWwDQNS.jpg","s":1}
].map((m, i) => ({ ...m, n: i + 1, mid: m.s ? `tv${m.id}s${m.s}` : `m${m.id}` }));
const MCU_KIND = { f:'Filme', s:'Série', c:'Curta', e:'Especial' };
const MARVEL_FILTER_KEY = 'cinema-pj-marvel-filter';
let marvelFilter = localStorage.getItem(MARVEL_FILTER_KEY) || 'tudo';
let marvelHideSeen = false;
const marvelBody = document.getElementById('marvelBody');

function mcuTitle(m){ return m.s ? `${m.t} — ${m.s}ª temporada` : m.t; }
function mcuPoster(m, size){ return m.p ? TMDB_IMG + (size || 'w342') + m.p : null; }
function mcuSub(m){
  const parts = [m.s ? `Série · T${m.s}` : MCU_KIND[m.k], String(m.y)];
  return parts.join(' · ');
}
// marvelId -> registro do Diário. Filme que já estava no Diário antes
// (mesmo id do TMDB) também conta como visto.
function mcuSeenMap(){
  const map = new Map();
  diario.forEach(d => { if(d.marvelId) map.set(d.marvelId, d); });
  MCU_TIMELINE.forEach(m => {
    if(m.s || map.has(m.mid)) return;
    const d = diario.find(x => x.tmdbId && x.media !== 'tv' && String(x.tmdbId) === String(m.id));
    if(d) map.set(m.mid, d);
  });
  return map;
}
function mcuMatchesFilter(m){
  if(marvelFilter === 'filmes') return m.k !== 's';
  if(marvelFilter === 'series') return m.k === 's';
  return true;
}

function rateMarvel(m){
  playClick();
  openDiarioModal(null, {
    title: mcuTitle(m),
    poster: mcuPoster(m, 'w500'),
    genres: [],
    // Série não leva o id do TMDB: o resto do app trata esse id como filme
    tmdb: m.k === 's' ? null : { tmdbId: m.id, year: String(m.y), overview: null },
    marvelId: m.mid,
    media: m.k === 's' ? 'tv' : null,
  });
}

let marvelRenderQueued = false;
function queueMarvelRender(){
  if(marvelRenderQueued) return;
  marvelRenderQueued = true;
  requestAnimationFrame(()=>{ marvelRenderQueued = false; renderMarvel(); });
}

function renderMarvel(){
  if(!marvelBody || rouletteMode !== 'marvel') return;
  const seen = mcuSeenMap();
  const total = MCU_TIMELINE.length;
  const done = MCU_TIMELINE.filter(m => seen.has(m.mid)).length;
  const pct = Math.round(done / total * 100);
  const next = MCU_TIMELINE.find(m => !seen.has(m.mid));
  const list = MCU_TIMELINE.filter(m => mcuMatchesFilter(m) && !(marvelHideSeen && seen.has(m.mid)));

  const nextHtml = next ? `
    <div class="mcu-next">
      <div class="mcu-next-poster">${next.p ? `<img src="${mcuPoster(next, 'w342')}" alt="" decoding="async">` : ''}</div>
      <div class="mcu-next-info">
        <div class="mcu-kicker">${iconHtml('sparkles')} A vez de agora</div>
        <h3 class="mcu-next-title">${escapeHtml(next.t)}${next.s ? ` <span>${next.s}ª temporada</span>` : ''}</h3>
        <div class="mcu-next-sub">nº ${next.n} de ${total} · ${escapeHtml(mcuSub(next))}${next.o !== next.t ? `<i>${escapeHtml(next.o)}</i>` : ''}</div>
        <button type="button" class="spin-btn mcu-rate" data-mid="${next.mid}">${iconHtml('star')} Dar nota</button>
      </div>
    </div>` : `
    <div class="mcu-next mcu-done">
      <div class="mcu-next-info">
        <div class="mcu-kicker">${iconHtml('trophy')} Linha do tempo completa</div>
        <h3 class="mcu-next-title">Vocês viram o MCU inteiro, na ordem!</h3>
      </div>
    </div>`;

  marvelBody.innerHTML = `
    <div class="rl-bar">
      <div class="rl-progress">
        <div class="rl-progress-txt"><strong>${done}</strong> de ${total} na ordem vistos <span class="rl-pct">${pct}%</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>
    </div>
    ${nextHtml}
    <div class="mcu-head">
      <h2>Linha do tempo <span class="dim">em ordem cronológica</span></h2>
      <p class="mcu-note">Ordem oficial da Marvel (Disney+), com filmes, séries por temporada, curtas e especiais.</p>
      <div class="chip-row mcu-filters">
        <div class="toggle-chip${marvelFilter === 'tudo' ? ' active' : ''}" data-f="tudo">Tudo</div>
        <div class="toggle-chip${marvelFilter === 'filmes' ? ' active' : ''}" data-f="filmes">Filmes</div>
        <div class="toggle-chip${marvelFilter === 'series' ? ' active' : ''}" data-f="series">Séries</div>
        <div class="toggle-chip${marvelHideSeen ? ' active' : ''}" data-hide="1">Esconder vistos</div>
      </div>
    </div>
    <ol class="mcu-line" style="--mcu-fill:${(()=>{ const i = next ? list.findIndex(m => m.mid === next.mid) : list.length; return list.length ? Math.max(0, Math.round((i < 0 ? list.filter(m => seen.has(m.mid)).length : i) / list.length * 100)) : 0; })()}%">
      ${list.map(m => {
        const d = seen.get(m.mid);
        const media = d ? computeMedia(d) : null;
        const state = d ? 'is-seen' : (next && m.mid === next.mid ? 'is-next' : '');
        return `<li class="mcu-item ${state}" data-mid="${m.mid}" role="button" tabindex="0">
          <span class="mcu-node">${d ? iconHtml('check') : m.n}</span>
          <div class="mcu-thumb">${m.p ? `<img src="${mcuPoster(m, 'w185')}" alt="" loading="lazy" decoding="async">` : ''}</div>
          <div class="mcu-txt">
            <div class="mcu-t">${escapeHtml(m.t)}${m.s ? ` <span class="mcu-season">T${m.s}</span>` : ''}</div>
            <div class="mcu-sub">${escapeHtml(mcuSub(m))}</div>
          </div>
          ${d ? `<span class="mcu-score">${media != null ? formatNum(media) : iconHtml('check')}</span>`
              : state === 'is-next' ? `<span class="mcu-now">Agora</span>` : `<span class="m-chev">${iconHtml('chevron-right')}</span>`}
        </li>`;
      }).join('')}
    </ol>
    ${list.length ? '' : '<div class="empty-state" style="display:block">Nada por aqui com esse filtro.</div>'}`;
}

marvelBody && marvelBody.addEventListener('click', (ev)=>{
  const chip = ev.target.closest('.toggle-chip');
  if(chip){
    playClick();
    if(chip.dataset.hide){ marvelHideSeen = !marvelHideSeen; }
    else { marvelFilter = chip.dataset.f; try{ localStorage.setItem(MARVEL_FILTER_KEY, marvelFilter); }catch(e){} }
    renderMarvel();
    return;
  }
  const target = ev.target.closest('[data-mid]');
  if(!target) return;
  const m = MCU_TIMELINE.find(x => x.mid === target.dataset.mid);
  if(!m) return;
  const d = mcuSeenMap().get(m.mid);
  if(d){
    playClick();
    openMovieView(d, 'diario', target.querySelector('.mcu-thumb') || target);
  } else {
    rateMarvel(m);
  }
});
marvelBody && marvelBody.addEventListener('keydown', (ev)=>{
  if((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('.mcu-item')){ ev.preventDefault(); ev.target.click(); }
});
// Tela do filme de uma série da Marvel: capa e sinopse da temporada certa
async function mcuSeriesInfo(movie){
  if(!marvelReady || !movie) return null;
  const d = diario.find(x => x.id === movie.id);
  if(!d || d.media !== 'tv' || !d.marvelId) return null;
  const m = MCU_TIMELINE.find(x => x.mid === d.marvelId);
  if(!m) return null;
  const key = 'mcu:' + m.mid;
  if(wikiCache[key] && wikiCache[key].source === 'tmdb') return wikiCache[key];
  let extract = null;
  if(tmdbEnabled()){
    try{
      const se = await tmdbFetch(`/tv/${m.id}/season/${m.s}`, { language:'pt-BR' });
      extract = se.overview || null;
      if(!extract){ const sh = await tmdbFetch(`/tv/${m.id}`, { language:'pt-BR' }); extract = sh.overview || null; }
    }catch(e){}
  }
  const info = { v:3, found:true, source:'tmdb', title: mcuTitle(m), extract, image: mcuPoster(m, 'w500'),
    tmdbId:null, year:String(m.y), genres:[], confident:true, lang:'tmdb' };
  if(extract){ wikiCache[key] = info; saveWikiCache(); }
  return info;
}
marvelReady = true;

/* =====================================================
   ROLETA "NOSSA LISTA" — sorteia entre itens da watchlist,
   filtrando por um ou mais gêneros escolhidos na hora.
===================================================== */
const wrGenreChipsEl = document.getElementById('wrGenreChips');
const wrPoolHint = document.getElementById('wrPoolHint');
const wrHasItems = document.getElementById('wrHasItems');
const wrEmptyState = document.getElementById('wrEmptyState');
const wrSpinBtn = document.getElementById('wrSpinBtn');
const wrResultCard = document.getElementById('wrResultCard');
const wrGenreTag = document.getElementById('wrGenreTag');
const wrTitle = document.getElementById('wrTitle');
const wrMedia = document.getElementById('wrMedia');
const wrActions = document.getElementById('wrActions');
const wrMarkWatched = document.getElementById('wrMarkWatched');
const wrSpinAgain = document.getElementById('wrSpinAgain');

let wrSelectedGenres = new Set();
let wrPool = [];
let wrSpinning = false;
let wrCurrentPick = null;

MOVIE_GENRES.forEach(g=>{
  const chip = document.createElement('div');
  chip.className = 'toggle-chip';
  chip.innerHTML = iconHtml(g.icon) + escapeHtml(g.label);
  chip.dataset.genre = g.id;
  chip.addEventListener('click', ()=>{
    if(wrSelectedGenres.has(g.id)) wrSelectedGenres.delete(g.id);
    else wrSelectedGenres.add(g.id);
    chip.classList.toggle('active');
    renderWatchlistRoulette();
  });
  wrGenreChipsEl.appendChild(chip);
});

function getWatchlistBasePool(){
  return watchlist
    .filter(e => !isVetoed('w:' + e.id))
    .filter(e => wrSelectedGenres.size === 0 || entryGenres(e).some(g => wrSelectedGenres.has(g)));
}
function getWatchlistPool(){
  const base = getWatchlistBasePool();
  return streamFilterOn('watchlist') ? base.filter(e => streamOk('w' + e.id)) : base;
}

// Fatias da roleta proporcionais ao peso (1 + um por quem "quer muito")
function wheelSegments(pool){
  const total = pool.reduce((s, e) => s + hypeWeight(e), 0) || 1;
  let acc = 0;
  return pool.map(item => {
    const size = (hypeWeight(item) / total) * Math.PI * 2;
    const seg = { item, start: acc, size };
    acc += size;
    return seg;
  });
}

let wrStreamToken = 0;
function renderWatchlistRoulette(){
  // Com o filtro de streaming, confere os que faltam e redesenha no fim
  if(streamFilterOn('watchlist')){
    const missing = getWatchlistBasePool().map(listStreamEntry).filter(e => !streamAvail.has(e.key));
    if(missing.length){
      const token = ++wrStreamToken;
      ensureStreams(missing, (d, t)=>{
        if(token === wrStreamToken) setStreamHint('watchlist', `<span class="stream-checking"></span> Conferindo onde cada filme está… ${d}/${t}`);
      }).then(()=>{ if(token === wrStreamToken){ syncStreamToggles(); renderWatchlistRoulette(); } });
    }
  }
  wrPool = getWatchlistPool();
  const n = wrPool.length;
  const vetoed = watchlist.filter(e => isVetoed('w:' + e.id)).length;
  const parts = [];
  if(n) parts.push(`${n} filme${n===1?'':'s'} ${wrSelectedGenres.size ? 'com essas categorias' : 'na roleta'}`);
  const hyped = wrPool.filter(e => hypeWeight(e) > 1).length;
  if(hyped) parts.push(`${hyped} com chance extra`);
  if(vetoed) parts.push(`${vetoed} vetado${vetoed===1?'':'s'} hoje`);
  wrPoolHint.textContent = parts.join(' · ');
  const hasItems = wrPool.length > 0;
  wrHasItems.hidden = !hasItems;
  wrEmptyState.style.display = hasItems ? 'none' : 'block';
  wrEmptyState.textContent = streamFilterOn('watchlist') && getWatchlistBasePool().length
    ? (streamPending.size ? 'Conferindo os streamings de cada filme…' : 'Nenhum filme da lista está nos seus streamings agora. Desligue o filtro pra sortear entre todos.')
    : 'Nenhum filme guardado com esses gêneros ainda. Adiciona alguns na aba "Quero ver" primeiro.';
  if(hasItems && !wrSpinning) renderListReelIdle();
}

// Sorteio ponderado pelo "quer muito"
function weightedPick(pool){
  const segments = wheelSegments(pool);
  let roll = Math.random() * Math.PI * 2;
  const seg = segments.find(s => (roll -= s.size) < 0) || segments[segments.length - 1];
  return seg.item;
}

function listPosterOf(item){
  if(item.poster) return Promise.resolve(posterSrc(item.poster));
  return getMovieInfo(lookupOf(item)).then(info => info && info.found && info.image ? info.image : null).catch(()=> null);
}
const listReel = createReel(document.getElementById('listReel'), {
  titleOf: e => e.title,
  posterOf: listPosterOf,
  badgeOf: e => hypeWeight(e) > 1 ? iconHtml('flame') : '',
  onFling: ()=> spinWatchlistWheel(),
});

// Fileira parada: embaralhada, com o último sorteado (se ainda vale) no centro
function renderListReelIdle(){
  if(!wrPool.length) return;
  const shuffled = wrPool.slice().sort(()=> Math.random() - .5);
  let items = shuffled;
  while(items.length < 9) items = items.concat(shuffled);
  items = items.slice(0, Math.max(9, Math.min(items.length, 13)));
  const center = 4;
  let winner = false;
  if(wrCurrentPick && wrPool.some(e => e.id === wrCurrentPick.id)){
    items = items.filter(e => e.id !== wrCurrentPick.id);
    items.splice(center, 0, wrCurrentPick);
    winner = true;
  }
  listReel.idle(items, center, winner);
}

async function spinWatchlistWheel(){
  if(wrSpinning || wrPool.length === 0 || revealState) return;
  wrSpinning = true;
  wrSpinBtn.disabled = true;
  wrResultCard.classList.remove('show');
  const picked = weightedPick(wrPool);
  const winCell = await listReel.spin(wrPool, picked, ()=> weightedPick(wrPool));
  wrSpinning = false;
  wrSpinBtn.disabled = false;
  const meta = [];
  const g = entryGenres(picked);
  if(picked.year) meta.push(`<span>${escapeHtml(String(picked.year))}</span>`);
  if(g.length) meta.push(`<span>${genreTextHtml(g.slice(0, 2))}</span>`);
  const hypers = [picked.wantPaulo && 'Paulo', picked.wantJulia && 'Julia'].filter(Boolean);
  if(hypers.length) meta.push(`<span class="hot">${iconHtml('flame')} ${hypers.join(' e ')} ${hypers.length > 1 ? 'querem' : 'quer'} muito</span>`);
  openReveal({
    theme: 'lista',
    eyebrow: 'Da nossa lista',
    title: picked.title,
    metaHtml: meta.join(''),
    src: revealSrcOf(winCell) || picked.poster || null,
    fromEl: winCell && winCell.querySelector('.reel-poster'),
    lookup: lookupOf(picked),
    overview: picked.overview || '',
    note: picked.description || '',
    vetoKey: 'w:' + picked.id,
    onWatch: ()=>{
      showWatchlistResult(picked);
      setTimeout(()=> wrResultCard.scrollIntoView({ behavior:'smooth', block:'start' }), 260);
    },
    onLater: ()=>{ wrCurrentPick = null; listReel.clearWinner(); renderVetoUi(); },
    onVeto: (who)=>{ addVeto(who, 'w:' + picked.id, picked.title); setTimeout(spinWatchlistWheel, 380); },
  });
}

function showWatchlistResult(item){
  wrCurrentPick = item;
  const genresHtml = genreChipsHtml(entryGenres(item));
  wrGenreTag.innerHTML = genresHtml || '<span class="m-genre-chip" style="background:rgba(255,255,255,.08); color:var(--muted);">Sem categoria</span>';
  wrTitle.textContent = item.title;
  wrActions.style.display = 'flex';

  const descHtml = (item.description || item.overview)
    ? `<p>${escapeHtml(item.description || shortSynopsis(item.overview))}</p>`
    : `<p class="r-no-info">Sem descrição guardada pra esse aqui.</p>`;

  const tint = ()=>{};
  if(item.poster){
    tint(item.poster);
    wrMedia.innerHTML = `<div class="r-poster-wrap"><img class="r-poster" src="${posterSrc(item.poster)}" alt="${escapeHtml(item.title)}" onerror="handlePosterError(this)"></div><div class="r-synopsis">${descHtml}</div>`;
  } else {
    tint(null);
    // Sem capa enviada à mão: tenta buscar uma automaticamente, igual já
    // acontece na grade da watchlist — antes esse giro nunca tentava e só
    // mostrava o placeholder direto.
    wrMedia.innerHTML = `<div class="r-poster-wrap"><div class="skeleton-poster"></div></div><div class="r-synopsis">${descHtml}</div>`;
    getMovieInfo(lookupOf(item)).then(info=>{
      if(!wrCurrentPick || wrCurrentPick.id !== item.id) return;
      const posterWrap = wrMedia.querySelector('.r-poster-wrap');
      if(!posterWrap) return;
      tint(info && info.found ? info.image : null);
      posterWrap.innerHTML = (info && info.found && info.image)
        ? `<img class="r-poster" src="${info.image}" alt="${escapeHtml(item.title)}" loading="lazy" onerror="handlePosterError(this)">`
        : posterPlaceholderHTML;
    }).catch(()=>{
      if(!wrCurrentPick || wrCurrentPick.id !== item.id) return;
      const posterWrap = wrMedia.querySelector('.r-poster-wrap');
      if(posterWrap) posterWrap.innerHTML = posterPlaceholderHTML;
    });
  }

  renderProviders(document.getElementById('wrProviders'), lookupOf(item));
  renderVetoUi();
  requestAnimationFrame(()=> wrResultCard.classList.add('show'));
}

wrSpinBtn.addEventListener('click', spinWatchlistWheel);
wrSpinAgain.addEventListener('click', ()=>{ playClick(); spinWatchlistWheel(); });
wrMarkWatched.addEventListener('click', ()=>{
  if(!wrCurrentPick) return;
  playClick();
  convertingWatchlistId = wrCurrentPick.id;
  openDiarioModal(null, watchlistToDiarioPrefill(wrCurrentPick));
});

/* =====================================================
   VETO — cada um pode vetar um sorteio por noite (vale pras
   duas roletas). O filme vetado sai do sorteio até a próxima
   sessão. A "noite" vira às 5h, pra sessão de madrugada contar
   como a mesma. Fica em sync/sessao pra valer nos dois celulares.
===================================================== */
const SESSAO_STORAGE_KEY = 'cinema-pj-sessao';
const sessaoDocRef = doc(db, 'sync', 'sessao');
const WHO_LABEL = { paulo:'Paulo', julia:'Julia' };

let sessao = {};
try{ sessao = JSON.parse(localStorage.getItem(SESSAO_STORAGE_KEY) || '{}') || {}; }catch(e){ sessao = {}; }

function sessionDay(){
  const d = new Date(Date.now() - 5*3600*1000);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function currentVetoes(){
  return (sessao && sessao.day === sessionDay() && Array.isArray(sessao.vetoes)) ? sessao.vetoes : [];
}
function vetoOf(who){ return currentVetoes().find(v => v.who === who) || null; }
function isVetoed(key){ return currentVetoes().some(v => v.key === key); }

function saveSessao(){
  try{ localStorage.setItem(SESSAO_STORAGE_KEY, JSON.stringify(sessao)); }catch(e){}
  if(cloudEnabled){
    setDoc(sessaoDocRef, sessao).catch(err => logCloudError('Falha ao sincronizar os vetos', err));
  }
  renderVetoUi();
  if(rouletteMode === 'watchlist') renderWatchlistRoulette();
}
function addVeto(who, key, title){
  sessao = {
    day: sessionDay(),
    vetoes: currentVetoes().filter(v => v.who !== who).concat([{ who, key, title, at: Date.now() }]),
  };
  saveSessao();
}
function resetVetoes(){
  sessao = { day: sessionDay(), vetoes: [] };
  saveSessao();
}

function renderVetoRow(el, key, title){
  if(!el) return;
  if(!key){ el.innerHTML = ''; return; }
  const vetoedBy = currentVetoes().find(v => v.key === key);
  if(vetoedBy){
    el.innerHTML = `<span class="veto-row-lbl">${iconHtml('ban')} Vetado por ${WHO_LABEL[vetoedBy.who]}</span>`;
    return;
  }
  el.innerHTML = `<span class="veto-row-lbl">Não rolou?</span>` + ['paulo','julia'].map(who=>{
    const used = vetoOf(who);
    return `<button type="button" class="veto-btn ${who[0]}" data-who="${who}" ${used ? 'disabled' : ''} title="${used ? `Já vetou ${escapeHtml(used.title)} hoje` : ''}">
      ${iconHtml('ban')} ${WHO_LABEL[who]} veta
    </button>`;
  }).join('');
  el.dataset.key = key;
  el.dataset.title = title;
}

function renderVetoUi(){
  const vetoes = currentVetoes();
  document.querySelectorAll('.veto-bar').forEach(bar=>{
    bar.innerHTML = `<span class="veto-bar-lbl">Vetos da noite</span>`
      + ['paulo','julia'].map(who=>{
          const v = vetoOf(who);
          return `<span class="veto-pill${v ? ' used' : ''}" title="${v ? `Vetou ${escapeHtml(v.title)}` : 'Ainda tem o veto'}">
            <span class="rate-dot ${who[0]}"></span>${WHO_LABEL[who]}${v ? ' ' + iconHtml('ban') : ''}
          </span>`;
        }).join('')
      + (vetoes.length ? `<button type="button" class="veto-reset" title="Devolve os vetos dos dois">${iconHtml('rotate-ccw')} Zerar</button>` : '');
  });
  renderVetoRow(document.getElementById('rVeto'), currentPick ? 'o:' + currentPick.id : null, currentPick ? currentPick.t : '');
  renderVetoRow(document.getElementById('wrVeto'), wrCurrentPick ? 'w:' + wrCurrentPick.id : null, wrCurrentPick ? wrCurrentPick.title : '');
}

document.addEventListener('click', (ev)=>{
  const reset = ev.target.closest('.veto-reset');
  if(reset){ playClick(); resetVetoes(); return; }
  const btn = ev.target.closest('.veto-btn');
  if(!btn || btn.disabled) return;
  const row = btn.closest('.veto-row');
  const who = btn.dataset.who;
  playClick();
  addVeto(who, row.dataset.key, row.dataset.title);
  if(navigator.vibrate) navigator.vibrate(40);
  // Vetou: gira de novo sozinho, já sem o filme vetado
  setTimeout(()=>{
    if(row.id === 'rVeto') spin();
    else spinWatchlistWheel();
  }, 450);
});

/* =====================================================
   CONFIGURAÇÕES — chave do TMDB e sons
===================================================== */
const settingsOverlay = document.getElementById('settingsOverlay');
const tmdbStatus = document.getElementById('tmdbStatus');
const tmdbSteps = document.getElementById('tmdbSteps');
const tmdbKeyInput = document.getElementById('tmdbKeyInput');
const tmdbKeySave = document.getElementById('tmdbKeySave');
const tmdbKeyRemove = document.getElementById('tmdbKeyRemove');
const tmdbMsg = document.getElementById('tmdbMsg');
const soundToggle = document.getElementById('soundToggle');

function openSettings(){
  refreshTmdbUi();
  renderStreamSettings();
  tmdbMsg.textContent = '';
  tmdbMsg.className = 'settings-msg';
  soundToggle.checked = soundOn;
  settingsOverlay.classList.add('open');
}
function closeSettings(){ settingsOverlay.classList.remove('open'); }
document.getElementById('settingsBtn').addEventListener('click', ()=>{ playClick(); openSettings(); });
document.getElementById('settingsClose').addEventListener('click', closeSettings);
settingsOverlay.addEventListener('click', (e)=>{ if(e.target === settingsOverlay) closeSettings(); });
// Links "Ative o TMDB" dentro dos formulários
document.addEventListener('click', (ev)=>{
  if(!ev.target.closest('[data-open-settings]')) return;
  ev.preventDefault();
  openSettings();
});

function refreshTmdbUi(){
  const on = tmdbEnabled();
  tmdbStatus.textContent = on ? 'Conectado' : 'Desligado';
  tmdbStatus.classList.toggle('on', on);
  tmdbSteps.style.display = on ? 'none' : '';
  tmdbKeyRemove.style.display = on ? 'block' : 'none';
  tmdbKeyInput.placeholder = on ? 'Trocar a chave (cole uma nova)' : 'Cole a chave ou o token do TMDB';
  updateTmdbHints();
}

// Aplica uma chave nova (ou remove, com ''). persist=true grava na nuvem.
function setTmdbKey(key, persist){
  const changed = key !== tmdbKey;
  tmdbKey = key || '';
  try{
    if(tmdbKey) localStorage.setItem(TMDB_KEY_STORAGE, tmdbKey);
    else localStorage.removeItem(TMDB_KEY_STORAGE);
  }catch(e){}
  if(persist && cloudEnabled){
    setDoc(configDocRef, { tmdbKey: tmdbKey || null }, { merge:true })
      .catch(err => logCloudError('Falha ao salvar a chave do TMDB', err));
  }
  refreshTmdbUi();
  if(changed){
    // Capas e sinopses passam a vir do TMDB conforme os cards aparecem
    renderDiario();
    renderWatchlist();
    renderGrid();
    renderFavorites();
  }
}

tmdbKeySave.addEventListener('click', async ()=>{
  const key = tmdbKeyInput.value.trim();
  if(!key){ tmdbKeyInput.focus(); return; }
  tmdbKeySave.disabled = true;
  tmdbMsg.className = 'settings-msg';
  tmdbMsg.textContent = 'Testando a chave…';
  try{
    await tmdbFetch('/configuration', {}, key);
    setTmdbKey(key, true);
    tmdbKeyInput.value = '';
    tmdbMsg.className = 'settings-msg ok';
    tmdbMsg.textContent = 'Pronto! A busca automática está ligada nos dois aparelhos.';
    playChime();
  }catch(err){
    tmdbMsg.className = 'settings-msg err';
    tmdbMsg.textContent = 'Essa chave não funcionou. Confira se copiou ela inteira.';
  }
  tmdbKeySave.disabled = false;
});
tmdbKeyInput.addEventListener('keydown', (e)=>{ if(e.key === 'Enter') tmdbKeySave.click(); });
tmdbKeyRemove.addEventListener('click', ()=>{
  setTmdbKey('', true);
  tmdbMsg.className = 'settings-msg';
  tmdbMsg.textContent = 'TMDB desconectado. As capas voltam a vir da Wikipédia.';
});

soundToggle.addEventListener('change', ()=>{
  soundOn = soundToggle.checked;
  try{ localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off'); }catch(e){}
  if(soundOn) playClick();
});

/* =====================================================
   FAVORITOS — vitrine de cada um (estilo Letterboxd): alguns
   filmes escolhidos à mão, com capa, nome e o porquê. Não
   depende das notas — favorito é favorito.
   Cada espaço é um documento "favoritos/{quem}-{posição}".
===================================================== */
const FAV_SLOTS = 4;
const FAVORITOS_STORAGE_KEY = 'cinema-pj-favoritos';

function loadFavoritos(){
  try{
    const raw = localStorage.getItem(FAVORITOS_STORAGE_KEY);
    if(raw) return JSON.parse(raw);
  }catch(e){}
  return [];
}
function saveFavoritosLocal(){
  storeLocal(FAVORITOS_STORAGE_KEY, ()=> JSON.stringify(favoritos));
}
let favoritos = loadFavoritos();

function favId(who, slot){ return `${who}-${slot}`; }
function findFavorite(who, slot){
  return favoritos.find(f => f.who === who && f.slot === slot) || null;
}
// Capa do favorito: a enviada à mão tem prioridade; senão reaproveita a
// capa do filme ligado no Diário (se tiver). Sem nenhuma das duas, quem
// chama busca na Wikipédia.
function favoritePoster(f){
  if(f.poster) return f.poster;
  const linked = f.diarioId ? diario.find(e => e.id === f.diarioId) : null;
  return linked && linked.poster ? linked.poster : null;
}

const favShelves = {
  julia: document.getElementById('favShelfJulia'),
  paulo: document.getElementById('favShelfPaulo'),
};

function renderFavorites(){
  queueAchCheck();
  Object.entries(favShelves).forEach(([who, shelf])=>{
    shelf.innerHTML = '';
    for(let slot = 1; slot <= FAV_SLOTS; slot++){
      const f = findFavorite(who, slot);
      const el = document.createElement('button');
      el.type = 'button';
      el.style.animationDelay = (slot*0.05) + 's';
      if(!f){
        el.className = 'fav-slot empty';
        el.setAttribute('aria-label', 'Escolher favorito');
        el.innerHTML = `<div class="fav-poster">${iconHtml('plus')}</div><div class="fav-title">Escolher</div>`;
        el.addEventListener('click', ()=>{ playClick(); openFavModal(who, slot); });
      } else {
        el.className = 'fav-slot';
        el.innerHTML = `<div class="fav-poster"><div class="skeleton-poster"></div></div><div class="fav-title">${escapeHtml(f.title)}</div>`;
        el.addEventListener('click', ()=> openMovieView(f, 'favorito', el));
        const posterEl = el.querySelector('.fav-poster');
        const poster = favoritePoster(f);
        if(poster){
          posterEl.innerHTML = `<img src="${posterSrc(poster, 'w342')}" decoding="async" alt="${escapeHtml(f.title)}" loading="lazy" onerror="handlePosterError(this)">`;
        } else {
          lazyLoadPoster(posterEl, {id: f.diarioId || f.id, t: f.title, y: f.year || '', tmdbId: f.tmdbId || null}, '');
        }
      }
      shelf.appendChild(el);
    }
  });
}

const favModalOverlay = document.getElementById('favModalOverlay');
const favModalEyebrow = document.getElementById('favModalEyebrow');
const favTitleInput = document.getElementById('favTitleInput');
const favSuggest = document.getElementById('favSuggest');
const favDescInput = document.getElementById('favDescInput');
const favModalSave = document.getElementById('favModalSave');
const favModalRemove = document.getElementById('favModalRemove');
const favModalClose = document.getElementById('favModalClose');
const favPosterPreview = document.getElementById('favPosterPreview');
const favPosterClear = document.getElementById('favPosterClear');
const favPoster = setupPosterPicker(favPosterPreview, document.getElementById('favPosterFile'), favPosterClear);

let favEditing = null; // { who, slot }
let favLinkedDiarioId = null;

// Mostra a capa que o favorito vai usar se ninguém enviar outra.
function refreshFavPreview(){
  if(favPoster.state.pending !== undefined) return; // já escolheram/limparam à mão
  const existing = favEditing ? findFavorite(favEditing.who, favEditing.slot) : null;
  if(existing && existing.poster){
    favPoster.render({ poster: existing.poster });
    return;
  }
  const linked = favLinkedDiarioId ? diario.find(e => e.id === favLinkedDiarioId) : null;
  if(linked && linked.poster){
    favPosterPreview.innerHTML = `<img src="${linked.poster}" alt="">`;
    favPosterClear.style.display = 'none';
  } else if(linked){
    favPoster.render({ id: linked.id, title: linked.title });
  } else if(existing){
    favPoster.render({ id: existing.id, title: existing.title });
  } else {
    favPoster.render(null);
  }
}

let favTmdbPick = null;
const favSuggestCtl = attachMovieSuggest(favTitleInput, favSuggest, {
  localItems: (q)=> diario.filter(e => normalizeTitle(e.title).includes(q)).slice(0, 4),
  onPickLocal: (e)=>{
    favTitleInput.value = e.title;
    favLinkedDiarioId = e.id;
    favTmdbPick = e.tmdbId ? { title: e.title, tmdbId: e.tmdbId, year: e.year ?? null } : null;
    refreshFavPreview();
    favDescInput.focus();
  },
  onPickTmdb: (r)=>{
    favTitleInput.value = r.title;
    favTmdbPick = tmdbPickOf(r);
    const norm = normalizeTitle(r.title);
    const inDiario = diario.find(e => e.tmdbId === r.id || normalizeTitle(e.title) === norm);
    favLinkedDiarioId = inDiario ? inDiario.id : null;
    const poster = tmdbPoster(r.poster_path);
    if(poster){
      favPoster.state.pending = poster;
      favPoster.render({ poster });
    } else {
      refreshFavPreview();
    }
    favDescInput.focus();
  },
  // Digitou o nome exato de um filme do Diário: já liga os dois (e a capa)
  onInput: ()=>{
    const q = normalizeTitle(favTitleInput.value);
    const exact = q ? diario.find(e => normalizeTitle(e.title) === q) : null;
    const newLink = exact ? exact.id : null;
    if(newLink !== favLinkedDiarioId){
      favLinkedDiarioId = newLink;
      refreshFavPreview();
    }
  },
});
function hideFavSuggest(){ favSuggestCtl.hide(); }

function openFavModal(who, slot){
  favEditing = { who, slot };
  favTmdbPick = null;
  const f = findFavorite(who, slot);
  favModalEyebrow.textContent = (who === 'julia' ? 'Favorito da Julia' : 'Favorito do Paulo') + ` · ${slot}º lugar`;
  favModalEyebrow.className = 'modal-eyebrow who-' + who;
  favTitleInput.value = f ? f.title : '';
  favDescInput.value = f ? (f.description || '') : '';
  favLinkedDiarioId = f ? (f.diarioId || null) : null;
  favModalRemove.style.display = f ? 'block' : 'none';
  favPoster.state.pending = undefined;
  refreshFavPreview();
  hideFavSuggest();
  favModalOverlay.classList.add('open');
  setTimeout(()=> favTitleInput.focus(), 150);
}
function closeFavModal(){
  favModalOverlay.classList.remove('open');
  hideFavSuggest();
  favEditing = null;
}
favModalClose.addEventListener('click', closeFavModal);
favModalOverlay.addEventListener('click', (e)=>{ if(e.target === favModalOverlay) closeFavModal(); });

favModalSave.addEventListener('click', ()=>{
  if(!favEditing) return;
  const title = favTitleInput.value.trim();
  if(!title){ favTitleInput.focus(); return; }
  playClick();
  const { who, slot } = favEditing;
  const id = favId(who, slot);
  const existing = findFavorite(who, slot);
  const pending = favPoster.state.pending;
  const poster = pending !== undefined ? pending : (existing ? (existing.poster || null) : null);
  const { tmdbId, year } = resolveTmdbFields(favTmdbPick, existing, title);
  if(existing && (existing.title !== title || (existing.tmdbId ?? null) !== tmdbId)){
    delete wikiCache[id];
    saveWikiCache();
  }
  const record = {
    who, slot, title,
    description: favDescInput.value.trim(),
    poster,
    diarioId: favLinkedDiarioId,
    tmdbId, year,
    updatedAt: Date.now(),
  };
  favoritos = favoritos.filter(f => !(f.who === who && f.slot === slot)).concat([{ id, ...record }]);
  saveFavoritosLocal();
  if(!existing){
    burstConfetti(favModalSave);
    playChime();
  }
  closeFavModal();
  renderFavorites();
  if(cloudEnabled){
    setDoc(doc(favoritosColRef, id), record).catch(err => logCloudError('Falha ao sincronizar favorito', err));
  }
});

favModalRemove.addEventListener('click', ()=>{
  if(!favEditing) return;
  const { who, slot } = favEditing;
  const id = favId(who, slot);
  const removed = findFavorite(who, slot);
  favoritos = favoritos.filter(f => !(f.who === who && f.slot === slot));
  saveFavoritosLocal();
  closeFavModal();
  renderFavorites();
  if(cloudEnabled){
    deleteDoc(doc(favoritosColRef, id)).catch(err => logCloudError('Falha ao remover favorito no servidor', err));
  }
  if(removed){
    const copy = { ...removed };
    showUndoToast(`"${copy.title}" saiu dos favoritos`, ()=>{
      favoritos = favoritos.filter(f => !(f.who === who && f.slot === slot)).concat([copy]);
      saveFavoritosLocal();
      renderFavorites();
      if(cloudEnabled){
        const { id: docId, ...rest } = copy;
        setDoc(doc(favoritosColRef, docId), rest).catch(err => logCloudError('Falha ao restaurar favorito', err));
      }
    });
  }
});

/* =====================================================
   NÓS — perfil do casal (estatísticas derivadas do Diário)
===================================================== */
let profileTopWho = 'geral'; // 'geral' | 'paulo' | 'julia'

function computeTop5(who){
  let list;
  if(who === 'paulo'){
    list = diario.filter(e => e.notaPaulo != null).map(e => ({ e, media: e.notaPaulo }));
  } else if(who === 'julia'){
    list = diario.filter(e => e.notaJulia != null).map(e => ({ e, media: e.notaJulia }));
  } else {
    list = diario.map(e => ({ e, media: computeMedia(e) })).filter(x => x.media != null);
  }
  return list.sort((a,b) => b.media - a.media).slice(0,5);
}

function computeProfileStats(){
  const total = diario.length;

  const allRatings = [];
  diario.forEach(e=>{
    if(e.notaPaulo!=null) allRatings.push(e.notaPaulo);
    if(e.notaJulia!=null) allRatings.push(e.notaJulia);
  });
  const avgCasal = allRatings.length ? allRatings.reduce((a,b)=>a+b,0)/allRatings.length : null;

  const genreCounts = {};
  diario.forEach(e=>{ entryGenres(e).forEach(gid=>{ genreCounts[gid] = (genreCounts[gid]||0) + 1; }); });
  const genreRanking = Object.entries(genreCounts)
    .map(([id,count]) => ({ genre:genreById(id), count }))
    .filter(g => g.genre)
    .sort((a,b) => b.count - a.count);

  const pRatings = diario.map(e=>e.notaPaulo).filter(n=>n!=null);
  const jRatings = diario.map(e=>e.notaJulia).filter(n=>n!=null);
  const avgP = pRatings.length ? pRatings.reduce((a,b)=>a+b,0)/pRatings.length : null;
  const avgJ = jRatings.length ? jRatings.reduce((a,b)=>a+b,0)/jRatings.length : null;
  let critico = '—';
  if(avgP!=null && avgJ!=null){
    if(Math.abs(avgP - avgJ) < 0.05) critico = 'Empate';
    else critico = avgP < avgJ ? 'Paulo' : 'Julia';
  }

  const top5 = computeTop5(profileTopWho);

  const clashes = diario
    .filter(e => e.notaPaulo!=null && e.notaJulia!=null)
    .map(e => ({ e, gap: Math.abs(e.notaPaulo - e.notaJulia) }))
    .filter(x => x.gap > 0)
    .sort((a,b) => b.gap - a.gap)
    .slice(0,4);

  const cinema = diario.filter(e => e.where === 'Cinema').length;
  const casa = diario.filter(e => e.where === 'Casa').length;
  return { total, avgCasal, genreRanking, critico, top5, clashes, avgP, avgJ, cinema, casa };
}

// Sobe um número de 0 até o valor final, de forma suave.
function animateNumberTo(el, target){
  const start = 0;
  const duration = 700;
  const startTime = performance.now();
  function step(now){
    const t = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.round(start + (target - start) * eased);
    if(t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

/* A aba Nós só é refeita quando algo que ela mostra mudou. Antes ela era
   montada do zero (e com todas as animações de entrada) a cada visita. */
let profileSigDone = null;
function profileSig(){
  const parts = [profileTopWho, new Date().getFullYear(), Math.round(window.innerWidth / 24)];
  diario.forEach(e => parts.push(e.id, e.title, e.notaPaulo, e.notaJulia, e.where, e.addedAt, e.year, e.oscarId, entryGenres(e).join('/'), e.poster ? e.poster.length : 0, e.tmdbId));
  parts.push('w', watchlist.length);
  watchlist.forEach(e => parts.push(e.id, e.wantPaulo ? 1 : 0, e.wantJulia ? 1 : 0, entryGenres(e).join('/')));
  parts.push('f');
  (favoritos || []).forEach(f => parts.push(f.who, f.slot, f.title, f.diarioId, f.year, f.poster ? f.poster.length : 0));
  try{ parts.push('a', (localStorage.getItem('cinema-pj-ach-dates') || '').length, (localStorage.getItem('cinema-pj-duo-history') || '').length); }catch(e){}
  return parts.join('|');
}
function renderProfileIfChanged(){
  const sig = profileSig();
  if(sig === profileSigDone) return false;
  renderProfile();
  return true;
}

function renderProfile(){
  profileSigDone = profileSig();
  renderAchievements();
  renderFavorites();
  renderProfileExtras();
  const stats = computeProfileStats();

  animateNumberTo(document.getElementById('pTotal'), stats.total);
  document.getElementById('pWhereSplit').innerHTML =
    `<span>${iconHtml('clapperboard')} ${stats.cinema} no cinema</span><span>${iconHtml('sofa')} ${stats.casa} em casa</span>`;
  document.getElementById('pAvg').textContent = formatNum(stats.avgCasal);
  const ring = document.getElementById('pAvgRing');
  ring.style.strokeDashoffset = '100';
  requestAnimationFrame(()=> requestAnimationFrame(()=>{ ring.style.strokeDashoffset = String(100 - (stats.avgCasal || 0) * 10); }));
  const topGenre = stats.genreRanking[0];
  document.getElementById('pTopGenre').innerHTML = topGenre
    ? `<span class="bento-genre-ico">${iconHtml(topGenre.genre.icon)}</span>${escapeHtml(topGenre.genre.label)}`
    : '—';
  document.getElementById('pCritico').textContent = stats.critico;
  document.getElementById('pDuel').innerHTML = (stats.avgP != null && stats.avgJ != null)
    ? `<span class="p">Paulo <b>${formatNum(stats.avgP)}</b></span><span class="j">Julia <b>${formatNum(stats.avgJ)}</b></span>`
    : '';

  const topList = document.getElementById('profileTopList');
  topList.innerHTML = '';
  if(!stats.top5.length){
    topList.innerHTML = '<div class="profile-empty">Avaliem alguns filmes no Diário pra ver o ranking aqui.</div>';
  } else {
    stats.top5.forEach((x,i)=>{
      const rowIsPerfect = x.media === 10;
      const row = document.createElement('div');
      row.className = 'profile-rank-row' + (i === 0 ? ' rank-hero' : '') + (rowIsPerfect ? ' perfect-score' : '');
      row.style.animationDelay = (i*0.06)+'s';
      row.innerHTML = `
        <div class="rank-num rank-${i+1}">${i+1}</div>
        <div class="m-poster">${x.e.poster ? '' : '<div class="skeleton-poster"></div>'}</div>
        <div class="m-info">
          ${i === 0 ? '<div class="rank-kicker">O preferido</div>' : ''}
          <div class="m-title">${escapeHtml(x.e.title)}</div>
          ${genreTextHtml(entryGenres(x.e))}
        </div>
        ${scoreColHtml(x.media, x.e.notaPaulo, x.e.notaJulia)}
      `;
      row.addEventListener('click', ()=> openMovieView(x.e, 'diario', row));
      topList.appendChild(row);
      const posterEl = row.querySelector('.m-poster');
      if(x.e.poster){
        posterEl.innerHTML = `<img class="m-poster-img" src="${posterSrc(x.e.poster, 'w185')}" decoding="async" alt="${escapeHtml(x.e.title)}" loading="lazy">`;
      } else {
        lazyLoadPoster(posterEl, lookupOf(x.e), 'm-poster-img');
      }
    });
  }

  // Discordâncias: régua de 0 a 10 com a bolinha de cada um
  const clashList = document.getElementById('profileClashList');
  clashList.innerHTML = '';
  if(!stats.clashes.length){
    clashList.innerHTML = '<div class="profile-empty">Ainda não tem filme com nota dos dois pra comparar.</div>';
  } else {
    // a régua começa um pouco abaixo da menor nota (senão tudo se espreme no fim)
    const scaleMin = Math.max(0, Math.floor(Math.min(...stats.clashes.flatMap(x => [x.e.notaPaulo, x.e.notaJulia]))) - 1);
    const pos = v => ((v - scaleMin) / (10 - scaleMin) * 100).toFixed(2);
    stats.clashes.forEach((x,i)=>{
      const p = x.e.notaPaulo, j = x.e.notaJulia;
      const lo = +pos(Math.min(p, j)), hi = +pos(Math.max(p, j));
      const row = document.createElement('div');
      row.className = 'profile-clash-row';
      row.style.animationDelay = (i*0.06)+'s';
      row.innerHTML = `
        <div class="m-poster">${x.e.poster ? '' : '<div class="skeleton-poster"></div>'}</div>
        <div class="m-info">
          <div class="clash-top"><div class="m-title">${escapeHtml(x.e.title)}</div><span class="clash-gap">${formatNum(x.gap)} de diferença</span></div>
          <div class="clash-scale">
            <i class="clash-span" style="left:${lo}%; width:${hi - lo}%"></i>
            <span class="clash-end">${scaleMin}</span><span class="clash-end r">10</span>
            <span class="clash-dot p" style="left:${pos(p)}%"><b>${formatNum(p)}</b></span>
            <span class="clash-dot j" style="left:${pos(j)}%"><b>${formatNum(j)}</b></span>
          </div>
        </div>
      `;
      row.addEventListener('click', ()=> openMovieView(x.e, 'diario', row));
      clashList.appendChild(row);
      const posterEl = row.querySelector('.m-poster');
      if(x.e.poster){
        posterEl.innerHTML = `<img class="m-poster-img" src="${posterSrc(x.e.poster, 'w185')}" decoding="async" alt="${escapeHtml(x.e.title)}" loading="lazy">`;
      } else {
        lazyLoadPoster(posterEl, lookupOf(x.e), 'm-poster-img');
      }
    });
  }

  // Gêneros em blocos: ícone, nome, quantos e uma barrinha
  const genreBars = document.getElementById('profileGenreBars');
  genreBars.innerHTML = '';
  genreBars.className = 'genre-tiles';
  if(!stats.genreRanking.length){
    genreBars.innerHTML = '<div class="profile-empty">Marquem a categoria dos filmes no Diário pra ver a distribuição aqui.</div>';
  } else {
    const max = stats.genreRanking[0].count;
    stats.genreRanking.forEach((g,i)=>{
      const tile = document.createElement('div');
      tile.className = 'genre-tile' + (i === 0 ? ' top' : '');
      tile.style.animationDelay = (i*0.035)+'s';
      tile.innerHTML = `
        <span class="genre-tile-ico">${iconHtml(g.genre.icon)}</span>
        <span class="genre-tile-name">${escapeHtml(g.genre.label)}</span>
        <strong>${g.count}</strong>
        <i class="genre-tile-bar" style="--w:${(g.count / max * 100).toFixed(1)}%"></i>`;
      genreBars.appendChild(tile);
    });
  }
}

// Atalhos do perfil: rola até a seção
document.getElementById('usJump').addEventListener('click', (ev)=>{
  const btn = ev.target.closest('button[data-target]');
  if(!btn) return;
  playClick();
  const el = document.getElementById(btn.dataset.target);
  if(el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 76, behavior: 'smooth' });
});

const profileTopFilter = document.getElementById('profileTopFilter');
profileTopFilter.addEventListener('click', (ev)=>{
  const btn = ev.target.closest('.mode-btn');
  if(!btn) return;
  playClick();
  profileTopWho = btn.dataset.who;
  [...profileTopFilter.children].forEach(b => b.classList.toggle('active', b === btn));
  renderProfile();
});

/* =====================================================
   Troca de abas
===================================================== */
const tabBtns = document.querySelectorAll('.tab-btn');
const panels = {
  diario: document.getElementById('panel-diario'),
  watchlist: document.getElementById('panel-watchlist'),
  roleta: document.getElementById('panel-roleta'),
  perfil: document.getElementById('panel-perfil')
};
const ACTIVE_TAB_KEY = 'oscar-roleta-active-tab';
let activeTab = localStorage.getItem(ACTIVE_TAB_KEY) || 'diario';

const TAB_ORDER = ['diario', 'watchlist', 'roleta', 'perfil'];
const TAB_LABELS = { diario:'Diário', watchlist:'Quero ver', roleta:'Roleta', perfil:'Nós' };

function setActiveTab(tab){
  const prev = activeTab;
  activeTab = tab;
  tabBtns.forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  // A aba nova entra pelo lado de onde veio (dá a sensação de "deslizar")
  const dir = TAB_ORDER.indexOf(tab) >= TAB_ORDER.indexOf(prev) ? 'from-right' : 'from-left';
  Object.entries(panels).forEach(([name, el]) => {
    el.hidden = name !== tab;
    el.classList.remove('from-right', 'from-left');
    if(name === tab && prev && prev !== tab) el.classList.add(dir);
  });
  const topTitle = document.getElementById('topBarTitle');
  if(topTitle) topTitle.textContent = TAB_LABELS[tab] || '';
  try{ localStorage.setItem(ACTIVE_TAB_KEY, tab); }catch(e){}
  if(tab !== 'roleta'){ fabSpin.classList.remove('visible'); }
  else {
    requestAnimationFrame(()=>{
      // a fileira pode ter sido montada com a aba escondida
      oscarReel.relayout();
      listReel.relayout();
    });
    if(rouletteMode === 'duo') renderDuo();
  }
  if(tab === 'perfil'){
    const fresh = renderProfileIfChanged();
    // Voltando pra aba já montada: entra só a aba (sem repetir a entrada
    // animada de cada bloco, que pesava no celular)
    panels.perfil.classList.toggle('no-intro', !fresh);
    if(!fresh){
      const chart = document.getElementById('ratingChart');
      requestAnimationFrame(()=>{ if(chart && chart._w && Math.abs(chart.clientWidth - chart._w) > 8) renderRatingChart(); });
    }
  }
}
function goToTab(tab){
  const changed = tab !== activeTab;
  setActiveTab(tab);
  // Cada aba começa do topo (a navegação fica fixa embaixo, então sem
  // isso a aba nova abriria no meio da rolagem da anterior).
  if(changed) window.scrollTo({ top: 0, behavior: 'instant' });
}
tabBtns.forEach(b => b.addEventListener('click', ()=>{
  playClick();
  goToTab(b.dataset.tab);
}));
// (a aba inicial é aberta lá no fim, na inicialização — depois de todo o
// código carregado, senão abrir direto em "Nós" quebrava o app)

/* =====================================================
   Deslizar pros lados troca de aba (celular). Ignora gestos que
   começam em coisas que já usam o arraste: campos, roletas,
   carrosséis, alças de reordenar e janelas abertas.
===================================================== */
(function initSwipeTabs(){
  let start = null;
  const IGNORE = 'input, textarea, select, button.drag-handle, .drag-handle, .genre-dropdown, .slot-machine, .wheel-area, .wrapped-track, .rating-chart, .bottom-nav, .reorder-item, .recent-rail, .reel, .us-jump, #wrGenreChips';
  document.addEventListener('touchstart', (e)=>{
    start = null;
    if(e.touches.length !== 1) return;
    if(document.querySelector('.modal-overlay.open')) return;
    if(diarioReorderMode || watchlistReorderMode) return;
    if(e.target.closest && e.target.closest(IGNORE)) return;
    const t = e.touches[0];
    start = { x: t.clientX, y: t.clientY, at: Date.now() };
  }, { passive: true });
  document.addEventListener('touchend', (e)=>{
    if(!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const quick = Date.now() - start.at < 650;
    start = null;
    if(!quick || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
    const idx = TAB_ORDER.indexOf(activeTab);
    const next = TAB_ORDER[idx + (dx < 0 ? 1 : -1)];
    if(!next) return;
    if(navigator.vibrate) navigator.vibrate(8);
    goToTab(next);
  }, { passive: true });
})();

/* =====================================================
   Cabeçalho que encolhe: quando o cabeçalho grande sai da tela,
   uma barra fina (foto pequena + nome da aba) aparece no topo.
===================================================== */
(function initTopBar(){
  const bar = document.getElementById('topBar');
  const header = document.querySelector('header');
  if(!bar || !header) return;
  let ticking = false;
  const update = ()=>{
    ticking = false;
    const show = window.scrollY > header.offsetTop + header.offsetHeight - 12;
    bar.classList.toggle('show', show);
    bar.setAttribute('aria-hidden', show ? 'false' : 'true');
  };
  window.addEventListener('scroll', ()=>{
    if(!ticking){ ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  update();
})();

/* =====================================================
   NESTE DIA — lembra um filme registrado há 1 mês ou há N anos,
   num pop-up, no máximo uma vez por dia. (Abrir o site com
   ?neste-dia mostra uma prévia com o último filme, pra testar.)
===================================================== */
const MEMORY_DAY_KEY = 'cinema-pj-memory-day';
const memoryOverlay = document.getElementById('memoryOverlay');
let memoryEntry = null;
let memoryChecked = false;

function findMemory(){
  const now = new Date();
  const found = [];
  diario.forEach(e=>{
    if(!e.addedAt || e.addedAt < 1.5e12) return; // registros antigos sem data real
    const d = new Date(e.addedAt);
    if(d.getDate() !== now.getDate()) return;
    const months = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
    if(months === 1) found.push({ e, months, label: 'há 1 mês' });
    else if(months >= 12 && months % 12 === 0){
      const y = months / 12;
      found.push({ e, months, label: y === 1 ? 'há 1 ano' : `há ${y} anos` });
    }
  });
  // Lembrança de anos tem prioridade; entre iguais, a mais bem avaliada
  found.sort((a, b) => (b.months - a.months) || ((computeMedia(b.e) ?? 0) - (computeMedia(a.e) ?? 0)));
  return found[0] || null;
}

function lastWatched(){
  if(!diario.length) return null;
  return diario.reduce((a, b) => ((b.addedAt || 0) > (a.addedAt || 0) ? b : a));
}

function todayKey(){
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
}

function showMemory(memory, preview){
  memoryEntry = memory.e;
  const e = memory.e;
  document.getElementById('memoryKicker').textContent = preview ? 'Neste dia (prévia)' : `Neste dia, ${memory.label}`;
  document.getElementById('memoryTitle').textContent = e.title;
  const meta = [];
  if(e.notaPaulo != null) meta.push(`<span><span class="rate-dot p"></span>Paulo ${formatNum(e.notaPaulo)}</span>`);
  if(e.notaJulia != null) meta.push(`<span><span class="rate-dot j"></span>Julia ${formatNum(e.notaJulia)}</span>`);
  if(e.where) meta.push(`<span>${iconHtml(e.where === 'Cinema' ? 'clapperboard' : 'sofa')} ${escapeHtml(e.where)}</span>`);
  document.getElementById('memoryMeta').innerHTML = meta.join('');
  const quote = document.getElementById('memoryQuote');
  quote.textContent = e.obs ? `“${truncate(e.obs, 160)}”` : 'Vocês assistiram esse juntos. Que tal relembrar?';
  const posterEl = document.getElementById('memoryPoster');
  const card = memoryOverlay.querySelector('.memory-card');
  const show = (src)=>{
    posterEl.innerHTML = src ? `<img src="${src}" alt="">` : posterPlaceholderHTML;
    applyTint(card, src);
  };
  if(e.poster) show(posterSrc(e.poster));
  else {
    posterEl.innerHTML = '<div class="skeleton-poster"></div>';
    getMovieInfo(lookupOf(e)).then(info => show(info && info.found ? info.image : null)).catch(()=> show(null));
  }
  memoryOverlay.classList.add('open');
  if(!preview){ try{ localStorage.setItem(MEMORY_DAY_KEY, todayKey()); }catch(err){} }
}
function closeMemory(){ memoryOverlay.classList.remove('open'); }

// Chamado quando os dados do Diário chegam (nuvem ou local). Espera a
// abertura (splash) sumir e nenhuma outra janela estar aberta.
function maybeShowMemory(){
  if(memoryChecked) return;
  memoryChecked = true;
  const preview = new URLSearchParams(location.search).has('neste-dia');
  let shownToday = false;
  try{ shownToday = localStorage.getItem(MEMORY_DAY_KEY) === todayKey(); }catch(err){}
  if(shownToday && !preview) return;
  const memory = findMemory() || (preview && lastWatched() ? { e: lastWatched(), label: '' } : null);
  if(!memory) return;
  const tryShow = (attempt)=>{
    const busy = document.getElementById('splashScreen') || document.querySelector('.modal-overlay.open');
    if(busy){ if(attempt < 40) setTimeout(()=> tryShow(attempt + 1), 500); return; }
    showMemory(memory, preview && !findMemory());
  };
  setTimeout(()=> tryShow(0), 600);
}

document.getElementById('memoryClose').addEventListener('click', closeMemory);
document.getElementById('memoryDismiss').addEventListener('click', closeMemory);
memoryOverlay.addEventListener('click', (e)=>{ if(e.target === memoryOverlay) closeMemory(); });
document.getElementById('memoryOpen').addEventListener('click', ()=>{
  const entry = memoryEntry;
  closeMemory();
  if(entry) setTimeout(()=> openMovieView(entry, 'diario'), 120);
});

/* =====================================================
   NÓS — capa do perfil, gráfico de notas e retrospectiva
===================================================== */
const MONTHS_PT = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const REAL_DATE_MIN = 1.5e12; // registros antigos (da planilha) não têm data real

function renderProfileExtras(){
  // "Juntos desde…" pelo primeiro registro com data de verdade
  const dated = diario.filter(e => (e.addedAt || 0) > REAL_DATE_MIN).sort((a,b) => a.addedAt - b.addedAt);
  const since = document.getElementById('profileSince');
  if(dated.length){
    const d = new Date(dated[0].addedAt);
    since.textContent = `Registrando filme por filme desde ${MONTHS_PT[d.getMonth()]} de ${d.getFullYear()}.`;
  }
  // Fundo da capa: mosaico desfocado das capas dos favoritos/melhores
  const bg = document.getElementById('profileBannerBg');
  const posters = favoritos.map(favoritePoster).concat(diario.filter(e => e.poster && computeMedia(e) >= 9).map(e => e.poster)).filter(Boolean).slice(0, 4);
  bg.innerHTML = posters.map(() => '<span></span>').join('');
  [...bg.children].forEach((span, i) => paintBlurBg(span, posters[i]));
  bg.classList.toggle('has-posters', posters.length > 0);

  renderRatingChart();
  renderWrapped();
}

/* Gráfico de linha: nota do Paulo e da Julia em cada filme, na ordem
   em que foram registrados. SVG desenhado à mão, com cursor + dica. */
const CHART_COLORS = { p:'#9a97ff', j:'#7fd3ac' }; // validados p/ o fundo escuro (contraste e daltonismo)

function renderRatingChart(){
  const el = document.getElementById('ratingChart');
  const list = diario.slice().sort((a,b) => (a.addedAt||0) - (b.addedAt||0))
    .filter(e => e.notaPaulo != null || e.notaJulia != null);
  if(list.length < 2){
    el.innerHTML = '<div class="profile-empty">Avaliem pelo menos dois filmes pra ver a linha do tempo.</div>';
    return;
  }
  const W = Math.max(280, el.clientWidth || 340);
  el._w = el.clientWidth || W;
  const H = 210;
  const pad = { l: 28, r: 10, t: 12, b: 26 };
  const n = list.length;
  const x = i => pad.l + (n === 1 ? 0 : i * (W - pad.l - pad.r) / (n - 1));
  const y = v => pad.t + (10 - v) / 10 * (H - pad.t - pad.b);

  // linha com "buracos" onde alguém não deu nota
  const pathFor = key => {
    let d = '', pen = false;
    list.forEach((e, i)=>{
      const v = e[key];
      if(v == null){ pen = false; return; }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const lastIdx = key => { for(let i = n - 1; i >= 0; i--) if(list[i][key] != null) return i; return -1; };
  const endDot = (key, color) => {
    const i = lastIdx(key);
    return i < 0 ? '' : `<circle cx="${x(i)}" cy="${y(list[i][key])}" r="4" fill="${color}" stroke="#0d0d13" stroke-width="2"/>`;
  };
  const grid = [0, 5, 10].map(v => `
    <line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" class="chart-grid"/>
    <text x="${pad.l - 8}" y="${y(v) + 4}" class="chart-tick" text-anchor="end">${v}</text>`).join('');

  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Notas de Paulo e Julia em ${n} filmes, do primeiro ao mais recente">
      ${grid}
      <text x="${pad.l}" y="${H - 6}" class="chart-tick">primeiro</text>
      <text x="${W - pad.r}" y="${H - 6}" class="chart-tick" text-anchor="end">mais recente</text>
      <path d="${pathFor('notaPaulo')}" fill="none" stroke="${CHART_COLORS.p}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="${pathFor('notaJulia')}" fill="none" stroke="${CHART_COLORS.j}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      ${endDot('notaPaulo', CHART_COLORS.p)}
      ${endDot('notaJulia', CHART_COLORS.j)}
      <g class="chart-hover" visibility="hidden">
        <line class="chart-crosshair" y1="${pad.t}" y2="${H - pad.b}"/>
        <circle class="chart-hp" r="5" fill="${CHART_COLORS.p}" stroke="#0d0d13" stroke-width="2"/>
        <circle class="chart-hj" r="5" fill="${CHART_COLORS.j}" stroke="#0d0d13" stroke-width="2"/>
      </g>
      <rect class="chart-hit" x="0" y="0" width="${W}" height="${H}" fill="transparent"/>
    </svg>
    <div class="chart-tip" hidden></div>
    <table class="sr-only">
      <caption>Notas por filme</caption>
      <tr><th>Filme</th><th>Paulo</th><th>Julia</th></tr>
      ${list.map(e => `<tr><td>${escapeHtml(e.title)}</td><td>${formatNum(e.notaPaulo)}</td><td>${formatNum(e.notaJulia)}</td></tr>`).join('')}
    </table>`;

  const svg = el.querySelector('svg');
  const hover = svg.querySelector('.chart-hover');
  const cross = svg.querySelector('.chart-crosshair');
  const hp = svg.querySelector('.chart-hp');
  const hj = svg.querySelector('.chart-hj');
  const tip = el.querySelector('.chart-tip');
  const showAt = (clientX)=>{
    const r = svg.getBoundingClientRect();
    const px = (clientX - r.left) * (W / r.width);
    const i = Math.max(0, Math.min(n - 1, Math.round((px - pad.l) / ((W - pad.l - pad.r) / (n - 1)))));
    const e = list[i];
    const cx = x(i);
    cross.setAttribute('x1', cx); cross.setAttribute('x2', cx);
    hp.setAttribute('visibility', e.notaPaulo != null ? 'visible' : 'hidden');
    hj.setAttribute('visibility', e.notaJulia != null ? 'visible' : 'hidden');
    if(e.notaPaulo != null){ hp.setAttribute('cx', cx); hp.setAttribute('cy', y(e.notaPaulo)); }
    if(e.notaJulia != null){ hj.setAttribute('cx', cx); hj.setAttribute('cy', y(e.notaJulia)); }
    hover.setAttribute('visibility', 'visible');
    tip.innerHTML = `<strong>${escapeHtml(e.title)}</strong>
      <span><i class="chart-swatch p"></i>Paulo ${formatNum(e.notaPaulo)}</span>
      <span><i class="chart-swatch j"></i>Julia ${formatNum(e.notaJulia)}</span>`;
    tip.hidden = false;
    const left = (cx / W) * r.width;
    tip.style.left = Math.max(70, Math.min(r.width - 70, left)) + 'px';
  };
  const hide = ()=>{ hover.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  svg.addEventListener('pointermove', (ev)=> showAt(ev.clientX));
  svg.addEventListener('pointerdown', (ev)=> showAt(ev.clientX));
  svg.addEventListener('pointerleave', (ev)=>{ if(ev.pointerType === 'mouse') hide(); });
}
window.addEventListener('resize', ()=>{ if(activeTab === 'perfil') renderRatingChart(); });

/* =====================================================
   RETROSPECTIVA DO ANO — cartões no formato "stories", feitos
   com as capas dos próprios filmes (mosaico, fundo desfocado
   com a cor da capa, textura de película) em vez de degradês.
   Os filmes importados da planilha não têm data de registro:
   eles contam como deste ano (foi quando o diário começou).
===================================================== */
const WR_MONTHS_SHORT = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];

/* Fundo desfocado barato: em vez de um filtro blur() do CSS (que o
   celular recalcula pixel a pixel numa área grande toda vez que a aba
   aparece), a capa é desenhada uma vez num canvas minúsculo e esticado
   — esticar uma imagem pequena já dá o efeito de desfoque, de graça. */
function paintBlurBg(target, src){
  if(!target || !src) return;
  const img = new Image();
  img.decoding = 'async';
  img.onload = ()=>{
    if(!target.isConnected) return;
    const c = document.createElement('canvas');
    c.width = 12; c.height = 18;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    try{ ctx.drawImage(img, 0, 0, c.width, c.height); }catch(e){ return; }
    c.className = 'blur-canvas';
    target.replaceChildren(c);
  };
  img.src = posterSrc(src, 'w92');
}

// Capa de um filme do Diário (enviada à mão ou busca automática)
function wrPosterSrc(e){
  if(e.poster) return Promise.resolve(posterSrc(e.poster));
  return getMovieInfo(lookupOf(e)).then(info => (info && info.found ? info.image : null)).catch(()=> null);
}

function wrYearItems(year){
  return diario.filter(e => {
    const t = e.addedAt || 0;
    if(t <= REAL_DATE_MIN) return true; // importados da planilha (sem data real)
    return new Date(t).getFullYear() === year;
  });
}

function renderWrapped(){
  const year = new Date().getFullYear();
  document.getElementById('wrappedTitle').textContent = `Retrospectiva ${year}`;
  const el = document.getElementById('profileWrapped');
  const items = wrYearItems(year);
  if(!items.length){
    el.innerHTML = `<div class="profile-empty">A retrospectiva de ${year} aparece assim que vocês registrarem filmes este ano.</div>`;
    return;
  }

  // ---------- números ----------
  const cinema = items.filter(e => e.where === 'Cinema').length;
  const casa = items.filter(e => e.where === 'Casa').length;
  const semLocal = items.length - cinema - casa;
  const rated = items.map(e => ({ e, m: computeMedia(e) })).filter(x => x.m != null).sort((a,b) => b.m - a.m);
  const best = rated[0] || null;
  const tiedTop = best ? rated.filter(x => x.m === best.m && x.e !== best.e) : [];
  const worst = rated.length > 2 ? rated[rated.length - 1] : null;

  const avg = key => { const v = items.map(e => e[key]).filter(n => n != null); return v.length ? v.reduce((a,b)=>a+b,0) / v.length : null; };
  const avgP = avg('notaPaulo'), avgJ = avg('notaJulia');
  const tensP = items.filter(e => e.notaPaulo === 10).length;
  const tensJ = items.filter(e => e.notaJulia === 10).length;

  const genreCount = {};
  items.forEach(e => entryGenres(e).forEach(g => { genreCount[g] = (genreCount[g] || 0) + 1; }));
  const genres = Object.entries(genreCount).map(([id, n]) => ({ g: genreById(id), n })).filter(x => x.g).sort((a,b) => b.n - a.n);

  const clash = items.filter(e => e.notaPaulo != null && e.notaJulia != null)
    .map(e => ({ e, gap: Math.abs(e.notaPaulo - e.notaJulia) })).sort((a,b) => b.gap - a.gap)[0];
  const perfect = rated.filter(x => x.m === 10).map(x => x.e);

  const dated = items.filter(e => (e.addedAt || 0) > REAL_DATE_MIN);
  const byMonth = Array(12).fill(0);
  dated.forEach(e => { byMonth[new Date(e.addedAt).getMonth()]++; });

  // ---------- cartões ----------
  const cards = [];
  const posterSlots = []; // { sel, entry, mode: 'img' | 'bg' | 'tint' }
  let slotId = 0;
  const slot = (entry, mode) => { const id = 'wrp' + (slotId++); posterSlots.push({ id, entry, mode }); return id; };

  // 1. Abertura: mosaico com as capas do ano
  const collage = items.slice().sort((a,b) => (computeMedia(b) ?? 0) - (computeMedia(a) ?? 0)).slice(0, 12);
  const pct = n => (n / items.length * 100).toFixed(1);
  cards.push(`
    <article class="wr-card wr-open">
      <div class="wr-collage">${collage.map(e => `<span id="${slot(e, 'bg')}"></span>`).join('')}</div>
      <div class="wr-shade"></div>
      <div class="wr-content">
        <p class="wr-lead">Em ${year}, vocês viram</p>
        <strong class="wr-giant">${items.length}</strong>
        <p class="wr-sub">filmes juntos</p>
        <div class="wr-split" role="img" aria-label="${cinema} no cinema, ${casa} em casa">
          ${cinema ? `<span class="s-cinema" style="width:${pct(cinema)}%"></span>` : ''}
          ${casa ? `<span class="s-casa" style="width:${pct(casa)}%"></span>` : ''}
          ${semLocal ? `<span class="s-none" style="width:${pct(semLocal)}%"></span>` : ''}
        </div>
        <div class="wr-split-legend">
          <span><i class="s-cinema"></i>${iconHtml('clapperboard')} ${cinema} no cinema</span>
          <span><i class="s-casa"></i>${iconHtml('sofa')} ${casa} em casa</span>
        </div>
      </div>
    </article>`);

  // 2. O filme do ano
  if(best){
    const also = tiedTop.slice(0, 2).map(x => escapeHtml(x.e.title));
    cards.push(`
      <article class="wr-card wr-best" id="${slot(best.e, 'tint')}">
        <div class="wr-bg" id="${slot(best.e, 'bg')}"></div>
        <div class="wr-shade"></div>
        <div class="wr-content">
          <span class="wr-kicker">${iconHtml('trophy')} O filme do ano</span>
          <div class="wr-poster tilt" id="${slot(best.e, 'img')}"></div>
          <h4 class="wr-title">${escapeHtml(best.e.title)}</h4>
          <div class="wr-scoreline">
            <strong class="wr-score">${formatNum(best.m)}</strong>
            <span>de média<br><i class="rate-dot p"></i>${formatNum(best.e.notaPaulo)} · <i class="rate-dot j"></i>${formatNum(best.e.notaJulia)}</span>
          </div>
          ${also.length ? `<p class="wr-note">Empatados no topo: ${also.join(' e ')}${tiedTop.length > 2 ? ` e mais ${tiedTop.length - 2}` : ''}</p>` : ''}
        </div>
      </article>`);
  }

  // 3. O gênero de vocês
  if(genres.length){
    const top = genres[0];
    const shown = genres.slice(0, 5);
    const total = shown.reduce((s, x) => s + x.n, 0);
    cards.push(`
      <article class="wr-card wr-genre" style="--g:${top.g.color}">
        <div class="wr-glow"></div>
        <div class="wr-content">
          <span class="wr-kicker">O gênero de vocês</span>
          <span class="wr-genre-icon">${iconHtml(top.g.icon)}</span>
          <h4 class="wr-title big">${escapeHtml(top.g.label)}</h4>
          <p class="wr-sub">${top.n} de ${items.length} filmes · ${Math.round(top.n / items.length * 100)}%</p>
          <div class="wr-genre-bar">${shown.map(x => `<span style="width:${(x.n / total * 100).toFixed(1)}%; background:${x.g.color}" title="${escapeHtml(x.g.label)}: ${x.n}"></span>`).join('')}</div>
          <ul class="wr-genre-list">${shown.map(x => `<li><i style="background:${x.g.color}"></i>${escapeHtml(x.g.label)}<b>${x.n}</b></li>`).join('')}</ul>
        </div>
      </article>`);
  }

  // 4. Duelo: quem é mais exigente
  if(avgP != null && avgJ != null){
    const diff = Math.abs(avgP - avgJ);
    const verdict = diff < 0.05 ? 'Empate técnico na exigência' : `${avgP < avgJ ? 'Paulo' : 'Julia'} é ${avgP < avgJ ? 'o' : 'a'} mais exigente`;
    cards.push(`
      <article class="wr-card wr-duel">
        <div class="wr-content">
          <span class="wr-kicker">Quem é mais exigente?</span>
          <div class="wr-duel-grid">
            <div class="duel p"><span class="duel-name">Paulo</span><strong>${formatNum(avgP)}</strong><span class="duel-cap">média</span></div>
            <span class="duel-vs">vs</span>
            <div class="duel j"><span class="duel-name">Julia</span><strong>${formatNum(avgJ)}</strong><span class="duel-cap">média</span></div>
          </div>
          <p class="wr-verdict">${verdict}</p>
          <div class="wr-tens">
            <span><i class="rate-dot p"></i>${tensP} nota${tensP === 1 ? '' : 's'} 10</span>
            <span><i class="rate-dot j"></i>${tensJ} nota${tensJ === 1 ? '' : 's'} 10</span>
          </div>
        </div>
      </article>`);
  }

  // 5. A maior briga
  if(clash && clash.gap > 0){
    const e = clash.e;
    cards.push(`
      <article class="wr-card wr-clash" id="${slot(e, 'tint')}">
        <div class="wr-bg" id="${slot(e, 'bg')}"></div>
        <div class="wr-shade"></div>
        <div class="wr-content">
          <span class="wr-kicker">${iconHtml('swords')} A maior briga do ano</span>
          <h4 class="wr-title">${escapeHtml(e.title)}</h4>
          <div class="wr-versus">
            <div class="p"><strong>${formatNum(e.notaPaulo)}</strong><span>Paulo</span></div>
            <div class="j"><strong>${formatNum(e.notaJulia)}</strong><span>Julia</span></div>
          </div>
          <p class="wr-sub">${formatNum(clash.gap)} pontos de diferença</p>
          ${e.obs ? `<p class="wr-quote">“${escapeHtml(truncate(e.obs, 110))}”</p>` : ''}
        </div>
      </article>`);
  }

  // 6. Os filmes perfeitos (nota 10 dos dois)
  if(perfect.length){
    cards.push(`
      <article class="wr-card wr-perfect">
        <div class="wr-glow gold"></div>
        <div class="wr-content">
          <span class="wr-kicker">${iconHtml('star')} Nota 10 dos dois</span>
          <strong class="wr-giant small">${perfect.length}</strong>
          <p class="wr-sub">filme${perfect.length === 1 ? ' perfeito' : 's perfeitos'}</p>
          <div class="wr-strip">${perfect.slice(0, 6).map(e => `<div class="wr-mini" id="${slot(e, 'img')}" title="${escapeHtml(e.title)}"></div>`).join('')}</div>
          <p class="wr-note">${perfect.slice(0, 3).map(e => escapeHtml(e.title)).join(' · ')}${perfect.length > 3 ? ' …' : ''}</p>
        </div>
      </article>`);
  }

  // 7. Mês mais cinéfilo (só com filmes que têm data)
  const monthsUsed = byMonth.map((n, i) => ({ n, i })).filter(x => x.n > 0);
  if(dated.length >= 3 && monthsUsed.length){
    const first = monthsUsed[0].i;
    const last = Math.max(new Date().getMonth(), monthsUsed[monthsUsed.length - 1].i);
    const range = byMonth.slice(first, last + 1).map((n, k) => ({ n, i: first + k }));
    const max = Math.max(...range.map(x => x.n));
    const topM = range.reduce((a, b) => (b.n > a.n ? b : a));
    cards.push(`
      <article class="wr-card wr-months">
        <div class="wr-content">
          <span class="wr-kicker">${iconHtml('calendar-heart')} Mês mais cinéfilo</span>
          <h4 class="wr-title big cap">${MONTHS_PT[topM.i]}</h4>
          <p class="wr-sub">${topM.n} filme${topM.n === 1 ? '' : 's'} num mês só</p>
          <div class="wr-months-chart">${range.map(x => `
            <div class="m-col${x.i === topM.i ? ' top' : ''}">
              <span class="m-val">${x.n || ''}</span>
              <span class="m-bar" style="height:${max ? Math.max(4, x.n / max * 100) : 4}%"></span>
              <span class="m-lbl">${WR_MONTHS_SHORT[x.i]}</span>
            </div>`).join('')}
          </div>
          <p class="wr-note">Contando os ${dated.length} filmes registrados com data.</p>
        </div>
      </article>`);
  }

  // 8. Esse não desceu
  if(worst && best && worst.m < best.m){
    const e = worst.e;
    cards.push(`
      <article class="wr-card wr-worst">
        <div class="wr-bg gray" id="${slot(e, 'bg')}"></div>
        <div class="wr-shade"></div>
        <div class="wr-content">
          <span class="wr-kicker">Esse não desceu</span>
          <div class="wr-poster gray" id="${slot(e, 'img')}"></div>
          <h4 class="wr-title">${escapeHtml(e.title)}</h4>
          <p class="wr-sub">${formatNum(worst.m)} de média — o mais baixo do ano</p>
          ${e.obs ? `<p class="wr-quote">“${escapeHtml(truncate(e.obs, 90))}”</p>` : ''}
        </div>
      </article>`);
  }

  // Numeração "1/7" + marca em cada cartão
  const n = cards.length;
  const numbered = cards.map((html, i) => html.replace('<div class="wr-content">',
    `<div class="wr-top"><span>Retrospectiva ${year}</span><span>${i + 1}/${n}</span></div><div class="wr-grain"></div><div class="wr-content">`));

  el.innerHTML = `
    <div class="wr-carousel">
      <button type="button" class="wr-nav prev" aria-label="Anterior">${iconHtml('chevron-right')}</button>
      <div class="wrapped-track">${numbered.join('')}</div>
      <button type="button" class="wr-nav next" aria-label="Próximo">${iconHtml('chevron-right')}</button>
    </div>
    <div class="wr-dots">${numbered.map((_, i) => `<span class="${i === 0 ? 'on' : ''}"></span>`).join('')}</div>`;

  // ---------- capas (assíncrono) ----------
  posterSlots.forEach(({ id, entry, mode }) => {
    wrPosterSrc(entry).then(src => {
      const target = document.getElementById(id);
      if(!target || !src) return;
      if(mode === 'img') target.innerHTML = `<img src="${src}" alt="" onerror="this.remove()">`;
      else if(mode === 'bg') paintBlurBg(target, src);
      else if(mode === 'tint') applyTint(target, src);
    });
  });

  // ---------- carrossel: bolinhas + setas ----------
  const track = el.querySelector('.wrapped-track');
  const dots = [...el.querySelectorAll('.wr-dots span')];
  const cardEls = [...track.children];
  const current = ()=>{
    const left = track.scrollLeft;
    let idx = 0, bestD = Infinity;
    cardEls.forEach((c, i) => { const d = Math.abs(c.offsetLeft - track.offsetLeft - left - 16); if(d < bestD){ bestD = d; idx = i; } });
    return idx;
  };
  let raf = null;
  track.addEventListener('scroll', ()=>{
    if(raf) return;
    raf = requestAnimationFrame(()=>{ raf = null; const i = current(); dots.forEach((d, k) => d.classList.toggle('on', k === i)); });
  }, { passive: true });
  const go = (delta)=>{
    const i = Math.max(0, Math.min(cardEls.length - 1, current() + delta));
    track.scrollTo({ left: cardEls[i].offsetLeft - track.offsetLeft - 16, behavior: 'smooth' });
  };
  el.querySelector('.wr-nav.prev').addEventListener('click', ()=> go(-1));
  el.querySelector('.wr-nav.next').addEventListener('click', ()=> go(1));
}

/* =====================================================
   Capas que surgem suavemente: toda imagem de capa começa
   transparente e ganha .is-loaded quando termina de carregar.
===================================================== */
document.addEventListener('load', (e)=>{
  const t = e.target;
  if(t && t.tagName === 'IMG') t.classList.add('is-loaded');
}, true);

/* =====================================================
   Sincronização em nuvem (Firestore)
   Faz login anônimo, semeia o banco na primeira vez que
   alguém abrir o app, e escuta mudanças em tempo real.
   Se qualquer etapa falhar, o app segue 100% no localStorage.
===================================================== */
const cloudStatusEl = document.getElementById('cloudStatus');

function setCloudStatus(text, cls){
  if(!cloudStatusEl) return;
  cloudStatusEl.innerHTML = text;
  cloudStatusEl.classList.remove('cloud-on', 'cloud-off');
  if(cls) cloudStatusEl.classList.add(cls);
}

// Avisa visualmente quando uma gravação na nuvem falha (ex: regra do
// Firestore bloqueando), pra não passar batido sem abrir o console.
let cloudToastTimer = null;
function showCloudError(msg){
  let el = document.getElementById('cloudToast');
  if(!el){
    el = document.createElement('div');
    el.id = 'cloudToast';
    el.className = 'cloud-toast';
    document.body.appendChild(el);
  }
  el.innerHTML = iconHtml('triangle-alert') + ' ' + escapeHtml(msg);
  el.classList.add('show');
  clearTimeout(cloudToastTimer);
  cloudToastTimer = setTimeout(()=> el.classList.remove('show'), 5000);
}
function logCloudError(action, err){
  console.warn(action, err);
  showCloudError('Não sincronizou com a nuvem (' + action.replace(/^Falha ao /, '') + '). Só salvou neste aparelho por enquanto.');
}

/* Assinatura de uma lista (diário, lista, favoritos): a nuvem avisa de
   novo com os mesmos dados (cache do celular, confirmação do que este
   aparelho acabou de salvar…). Se nada mudou de verdade, não redesenha. */
function listSig(list){
  return (list || []).map(e => {
    const { poster, ...rest } = e;
    const keys = Object.keys(rest).sort();
    return JSON.stringify(rest, keys) + '#' + (poster ? String(poster).length + String(poster).slice(-32) : '');
  }).sort().join('\n');
}
// Gravar vários MB no localStorage trava a tela: grava depois, num respiro
const saveTimers = {};
function saveLater(key, get){
  clearTimeout(saveTimers[key]);
  saveTimers[key] = setTimeout(()=>{
    const run = ()=>{ storeLocal(key, ()=> JSON.stringify(get())); };
    if('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 3000 }); else run();
  }, 1200);
}

async function initCloudSync(){
  if(OFFLINE_MODE){
    console.info('Modo offline (?offline): nuvem desligada, nada é sincronizado.');
    maybeShowMemory();
    setTimeout(sweepWatchedFromWatchlist, 1500);
    setTimeout(backfillMissing, 2500);
    return;
  }
  try{
    await new Promise((resolve, reject)=>{
      const unsub = onAuthStateChanged(fbAuth, (user)=>{
        if(user){ unsub(); resolve(user); }
      }, reject);
      signInAnonymously(fbAuth).catch(reject);
    });
  }catch(err){
    console.warn('Falha na autenticação com o Firebase, usando modo local.', err);
    cloudEnabled = false;
    setCloudStatus(iconHtml('cloud-off') + ' Modo local (só neste aparelho)', 'cloud-off');
    maybeShowMemory();
    return;
  }

  // Cada coleção sincroniza de forma independente: se uma falhar (ex: regra
  // do Firestore faltando pra ela), as outras continuam funcionando normal.
  let successCount = 0;

  try{
    const roletaSnap = await getDoc(roletaDocRef);
    if(!roletaSnap.exists()){
      await setDoc(roletaDocRef, { watched: data });
    }
    onSnapshot(roletaDocRef, (snap)=>{
      const remote = snap.data();
      if(!remote) return;
      data = remote.watched || {};
      try{ localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }catch(e){}
      renderGrid();
      updateProgress();
      if(currentPick){
        const idx = MOVIES.findIndex(m => m.id === currentPick.id);
        if(idx > -1) showResult(idx, {withMedia:false});
      }
    });
    successCount++;
  }catch(err){
    console.warn('Falha ao sincronizar a roleta (seguindo local só pra essa parte):', err);
  }

  // Faxina da lista só depois que a nuvem respondeu pelas duas coleções
  let diarioServerSeen = false, watchServerSeen = false;
  const maybeSweep = ()=>{ if(diarioServerSeen && watchServerSeen) setTimeout(sweepWatchedFromWatchlist, 1500); };

  try{
    let diarioFirst = true;
    onSnapshot(diarioColRef, (snap)=>{
      const fromServer = !snap.metadata.fromCache;
      // Cache do celular ainda vazio: espera a resposta da nuvem
      if(snap.empty && !fromServer) return;
      // Nuvem vazia e o aparelho com filmes (primeiro uso): sobe tudo
      if(snap.empty && fromServer && !diarioServerSeen && diario.length){
        diarioServerSeen = true;
        const batch = writeBatch(db);
        diario.forEach(e=>{ const { id, ...rest } = e; batch.set(doc(diarioColRef, id), rest); });
        batch.commit().catch(err => logCloudError('Falha ao enviar o diário pra nuvem', err));
        return;
      }
      if(fromServer) diarioServerSeen = true;
      const next = snap.docs.map(d => ({ id:d.id, ...d.data() }));
      const changed = listSig(next) !== listSig(diario);
      if(changed){
        diario = next;
        saveLater(DIARIO_STORAGE_KEY, ()=> diario);
        renderDiario();
        updateDiarioStats();
      }
      if(diarioFirst){ diarioFirst = false; maybeShowMemory(); }
      if(fromServer) maybeSweep();
    }, (err)=> console.warn('Falha ao escutar o diário:', err));
    successCount++;
  }catch(err){
    console.warn('Falha ao sincronizar o diário (seguindo local só pra essa parte):', err);
    maybeShowMemory();
  }

  try{
    onSnapshot(watchlistColRef, (snap)=>{
      const fromServer = !snap.metadata.fromCache;
      if(snap.empty && !fromServer) return;
      if(snap.empty && fromServer && !watchServerSeen && watchlist.length){
        watchServerSeen = true;
        const batch = writeBatch(db);
        watchlist.forEach(e=>{ const { id, ...rest } = e; batch.set(doc(watchlistColRef, id), rest); });
        batch.commit().catch(err => logCloudError('Falha ao enviar a lista pra nuvem', err));
        return;
      }
      if(fromServer) watchServerSeen = true;
      const next = snap.docs.map(d => ({ id:d.id, ...d.data() }));
      if(listSig(next) !== listSig(watchlist)){
        watchlist = next;
        saveLater(WATCHLIST_STORAGE_KEY, ()=> watchlist);
        renderWatchlist();
        updateWatchlistStats();
      }
      if(fromServer) maybeSweep();
    }, (err)=> console.warn('Falha ao escutar a watchlist:', err));
    successCount++;
  }catch(err){
    console.warn('Falha ao sincronizar a watchlist (seguindo local só pra essa parte):', err);
  }

  try{
    onSnapshot(favoritosColRef, (snap)=>{
      if(snap.empty && snap.metadata.fromCache) return;
      const next = snap.docs.map(d => ({ id:d.id, ...d.data() }));
      if(listSig(next) === listSig(favoritos)) return;
      favoritos = next;
      saveLater(FAVORITOS_STORAGE_KEY, ()=> favoritos);
      renderFavorites();
    }, (err)=> console.warn('Falha ao escutar os favoritos:', err));
    successCount++;
  }catch(err){
    console.warn('Falha ao sincronizar os favoritos (seguindo local só pra essa parte):', err);
  }

  cloudEnabled = successCount > 0;

  // Configurações compartilhadas (chave do TMDB) e vetos da noite.
  // Não entram na contagem acima: se falharem, o resto segue normal.
  try{
    onSnapshot(configDocRef, (snap)=>{
      if(snap.exists()){
        const remoteKey = snap.data().tmdbKey || '';
        if(remoteKey !== tmdbKey) setTmdbKey(remoteKey, false);
        const remoteStreams = snap.data().streams;
        if(Array.isArray(remoteStreams) && JSON.stringify(remoteStreams) !== JSON.stringify(myStreams)) setMyStreams(remoteStreams, true);
        else if(!Array.isArray(remoteStreams) && myStreams.length) setDoc(configDocRef, { streams: myStreams }, { merge:true }).catch(()=>{});
      } else if(tmdbKey){
        // Chave salva só neste aparelho (de antes da nuvem): sobe pra nuvem
        setDoc(configDocRef, { tmdbKey }, { merge:true }).catch(()=>{});
      }
    }, (err)=> console.warn('Falha ao escutar as configurações:', err));
    onSnapshot(sessaoDocRef, (snap)=>{
      if(!snap.exists()) return;
      sessao = snap.data() || {};
      try{ localStorage.setItem(SESSAO_STORAGE_KEY, JSON.stringify(sessao)); }catch(e){}
      renderVetoUi();
      if(rouletteMode === 'watchlist') renderWatchlistRoulette();
    }, (err)=> console.warn('Falha ao escutar os vetos:', err));
    // Se a escuta da sessão a dois cair, volta a escutar sozinha
    const listenDuo = ()=> onSnapshot(duoDocRef, (snap)=>{
      duoFromCloud(snap.exists() ? snap.data() : null);
    }, (err)=>{
      console.warn('Falha ao escutar a sessão a dois:', err);
      setTimeout(listenDuo, 3000);
    });
    listenDuo();
  }catch(err){
    console.warn('Falha ao sincronizar configurações/vetos:', err);
  }

  if(successCount > 0) setTimeout(backfillMissing, 4000);

  if(successCount === 4){
    setCloudStatus(iconHtml('cloud') + ' Sincronizado entre aparelhos', 'cloud-on');
  } else if(successCount > 0){
    setCloudStatus(iconHtml('cloud') + ' Sincronizado parcialmente — veja o console', 'cloud-off');
    showCloudError('Uma parte não sincronizou com a nuvem — confira se as regras do Firestore foram publicadas.');
  } else {
    setCloudStatus(iconHtml('cloud-off') + ' Modo local (só neste aparelho)', 'cloud-off');
  }
}

/* =====================================================
   NOSSOS STREAMINGS — o casal marca quais assina (fica na
   nuvem, vale pros dois celulares) e a roleta pode sortear
   só o que dá pra ver agora sem pagar à parte.
===================================================== */
const STREAMS_KEY = 'cinema-pj-streams';
const STREAM_FILTER_KEY = 'cinema-pj-stream-filter';
const STREAM_CATALOG_KEY = 'cinema-pj-stream-catalog';
let myStreams = [];
try{ myStreams = JSON.parse(localStorage.getItem(STREAMS_KEY) || '[]') || []; }catch(e){ myStreams = []; }
let streamFilter = {};
try{ streamFilter = JSON.parse(localStorage.getItem(STREAM_FILTER_KEY) || '{}') || {}; }catch(e){ streamFilter = {}; }

// Mesma empresa com nomes diferentes no TMDB ("Netflix basic with Ads",
// "Max Amazon Channel"…) vira uma chave só: a primeira palavra do nome.
const PROV_ALIAS = { hbo:'max', prime:'amazon', star:'disney' };
function provKey(name){
  const k = String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').trim().split(/\s+/)[0] || '';
  return PROV_ALIAS[k] || k;
}
function myStreamKeys(){ return new Set(myStreams.map(s => s.key)); }
function streamFilterOn(mode){ return !!streamFilter[mode] && myStreams.length > 0 && tmdbEnabled(); }
function saveStreamFilter(){ try{ localStorage.setItem(STREAM_FILTER_KEY, JSON.stringify(streamFilter)); }catch(e){} }

function setMyStreams(list, fromCloud){
  myStreams = list;
  try{ localStorage.setItem(STREAMS_KEY, JSON.stringify(myStreams)); }catch(e){}
  if(!fromCloud && cloudEnabled){
    setDoc(configDocRef, { streams: myStreams }, { merge:true }).catch(err => logCloudError('Falha ao salvar os streamings', err));
  }
  renderStreamSettings();
  syncStreamToggles();
  if(rouletteMode === 'watchlist') renderWatchlistRoulette();
}

// Disponibilidade de cada filme (só "No streaming", por assinatura)
const streamAvail = new Map();   // chave → [provKey] | null
const streamPending = new Map();
function streamCheck(key, lookup){
  if(streamAvail.has(key)) return Promise.resolve(streamAvail.get(key));
  if(!streamPending.has(key)){
    streamPending.set(key, (async ()=>{
      let id = lookup.tmdbId;
      if(!id){
        const info = await getMovieInfo(lookup);
        id = info && info.tmdbId;
      }
      if(!id) return [];
      const d = await tmdbProviders(id);
      return [...new Set(((d && d.flatrate) || []).map(p => provKey(p.provider_name)))];
    })().then(v => { streamAvail.set(key, v); streamPending.delete(key); return v; })
       .catch(() => { streamPending.delete(key); return null; }));
  }
  return streamPending.get(key);
}
function streamOk(key){
  const v = streamAvail.get(key);
  if(!v) return false;
  const mine = myStreamKeys();
  return v.some(k => mine.has(k));
}
async function ensureStreams(entries, onProgress){
  const queue = entries.filter(e => !streamAvail.has(e.key));
  const total = queue.length;
  let done = 0;
  if(!total) return;
  const worker = async ()=>{
    while(queue.length){
      const it = queue.shift();
      await streamCheck(it.key, it.lookup);
      done++;
      if(onProgress) onProgress(done, total);
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, total) }, worker));
}
const oscarStreamEntry = m => ({ key: 'o' + m.id, lookup: m });
const listStreamEntry = e => ({ key: 'w' + e.id, lookup: lookupOf(e) });

// Catálogo de serviços do Brasil (pra escolher nas configurações)
async function loadStreamCatalog(){
  try{
    const c = JSON.parse(localStorage.getItem(STREAM_CATALOG_KEY) || 'null');
    if(c && Date.now() - c.at < 7 * 864e5 && c.list && c.list.length) return c.list;
  }catch(e){}
  const json = await tmdbFetch('/watch/providers/movie', { watch_region:'BR', language:'pt-BR' });
  const seen = new Set();
  const list = (json.results || [])
    .sort((a, b) => ((a.display_priorities || {}).BR ?? a.display_priority ?? 99) - ((b.display_priorities || {}).BR ?? b.display_priority ?? 99))
    .map(p => ({ key: provKey(p.provider_name), name: p.provider_name.replace(/ (Amazon|Apple TV) Channel$/i, ''), logo: p.logo_path }))
    .filter(p => p.key && !seen.has(p.key) && seen.add(p.key))
    .slice(0, 21);
  if(!localCachesOff) try{ localStorage.setItem(STREAM_CATALOG_KEY, JSON.stringify({ at: Date.now(), list })); }catch(e){}
  return list;
}

const streamPicker = document.getElementById('streamPicker');
const streamPickerMsg = document.getElementById('streamPickerMsg');
async function renderStreamSettings(){
  if(!streamPicker) return;
  if(!tmdbEnabled()){
    streamPicker.innerHTML = '';
    streamPickerMsg.textContent = 'Ative a busca do TMDB aqui em cima pra escolher os streamings.';
    return;
  }
  streamPickerMsg.textContent = myStreams.length ? `${myStreams.length} marcado${myStreams.length === 1 ? '' : 's'}.` : 'Toque nos que vocês assinam.';
  if(!streamPicker.children.length) streamPicker.innerHTML = '<div class="prov-loading"><div class="skeleton-line" style="width:70%"></div></div>';
  let list;
  try{ list = await loadStreamCatalog(); }
  catch(e){ streamPicker.innerHTML = '<p class="prov-empty">Não deu pra carregar a lista agora.</p>'; return; }
  const mine = myStreamKeys();
  // os marcados que não estão no topo do catálogo continuam aparecendo
  myStreams.forEach(s => { if(!list.some(p => p.key === s.key)) list = list.concat([s]); });
  streamPicker.innerHTML = list.map(p => `
    <button type="button" class="stream-pick${mine.has(p.key) ? ' active' : ''}" data-key="${escapeHtml(p.key)}" data-name="${escapeHtml(p.name)}" data-logo="${escapeHtml(p.logo || '')}">
      ${p.logo ? `<img src="${TMDB_IMG}w92${p.logo}" alt="" loading="lazy">` : ''}<span>${escapeHtml(p.name)}</span><i>${iconHtml('check')}</i>
    </button>`).join('');
}
streamPicker && streamPicker.addEventListener('click', (ev)=>{
  const b = ev.target.closest('.stream-pick');
  if(!b) return;
  playClick();
  const key = b.dataset.key;
  const on = !b.classList.contains('active');
  b.classList.toggle('active', on);
  const next = on
    ? myStreams.filter(s => s.key !== key).concat([{ key, name: b.dataset.name, logo: b.dataset.logo || null }])
    : myStreams.filter(s => s.key !== key);
  setMyStreams(next);
});

// Interruptores "Nos nossos streamings" das roletas
const streamToggles = {
  oscar: document.getElementById('streamToggleOscar'),
  watchlist: document.getElementById('streamToggleList'),
};
const streamHints = {
  oscar: document.getElementById('streamHintOscar'),
  watchlist: document.getElementById('streamHintList'),
};
function syncStreamToggles(){
  Object.entries(streamToggles).forEach(([mode, el])=>{ if(el) el.checked = streamFilterOn(mode); });
  Object.entries(streamHints).forEach(([mode, el])=>{
    if(!el) return;
    if(!streamFilterOn(mode)){ el.innerHTML = ''; return; }
    el.innerHTML = `<span class="stream-logos">${myStreams.slice(0, 6).map(s => s.logo ? `<img src="${TMDB_IMG}w92${s.logo}" alt="${escapeHtml(s.name)}" title="${escapeHtml(s.name)}">` : '').join('')}</span> Só o que está nos seus streamings`;
  });
}
function setStreamHint(mode, html){ const el = streamHints[mode]; if(el) el.innerHTML = html; }
Object.entries(streamToggles).forEach(([mode, el])=>{
  if(!el) return;
  el.addEventListener('change', ()=>{
    if(el.checked && !tmdbEnabled()){
      el.checked = false;
      openSettings();
      return;
    }
    if(el.checked && !myStreams.length){
      el.checked = false;
      openSettings();
      setTimeout(()=> document.getElementById('streamSettings')?.scrollIntoView({ behavior:'smooth', block:'center' }), 320);
      return;
    }
    streamFilter[mode] = el.checked;
    saveStreamFilter();
    syncStreamToggles();
    if(mode === 'watchlist') renderWatchlistRoulette();
    else if(el.checked) prewarmOscarStreams();
  });
});
function prewarmOscarStreams(){
  ensureStreams(MOVIES.map(oscarStreamEntry), (d, t)=>{
    if(streamFilterOn('oscar')) setStreamHint('oscar', `<span class="stream-checking"></span> Conferindo onde cada filme está… ${d}/${t}`);
  }).then(()=> syncStreamToggles());
}
syncStreamToggles();

/* =====================================================
   REVELAÇÃO DO SORTEADO — quando a roleta para, o pôster
   vencedor sai da fileira e cresce no meio da tela (mola +
   giro 3D), o título sobe palavra por palavra e aparecem
   "Assistir" e "Depois". Ao escolher, o pôster volta voando
   pro lugar dele na fileira.
===================================================== */
const revealEl = document.createElement('div');
revealEl.className = 'reveal';
revealEl.hidden = true;
revealEl.setAttribute('role', 'dialog');
revealEl.setAttribute('aria-modal', 'true');
revealEl.innerHTML = `
  <div class="reveal-bg" aria-hidden="true"><div class="reveal-bg-img"></div><div class="reveal-rays"></div><div class="reveal-vignette"></div></div>
  <div class="reveal-stage">
    <div class="reveal-eyebrow"></div>
    <div class="reveal-slot"></div>
    <div class="reveal-info">
      <h2 class="reveal-title"></h2>
      <div class="reveal-meta"></div>
      <p class="reveal-desc"></p>
      <div class="reveal-prov"></div>
    </div>
    <div class="reveal-actions">
      <button type="button" class="reveal-btn later">${iconHtml('clock')} Depois</button>
      <button type="button" class="reveal-btn watch">${iconHtml('popcorn')} Assistir</button>
    </div>
    <div class="reveal-veto"></div>
  </div>
  <div class="reveal-poster" aria-hidden="true"><div class="reveal-poster-inner"><div class="reveal-art"></div><div class="reveal-shine"></div><div class="reveal-stamp">${iconHtml('popcorn')} Hoje é esse!</div></div></div>`;
document.body.appendChild(revealEl);
const revealPoster = revealEl.querySelector('.reveal-poster');
const revealInner = revealEl.querySelector('.reveal-poster-inner');
const revealSlot = revealEl.querySelector('.reveal-slot');
let revealState = null;

function placeRevealPoster(){
  const r = revealSlot.getBoundingClientRect();
  Object.assign(revealPoster.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  return r;
}
function rectFlip(from, to){
  return `translate3d(${from.left - to.left}px, ${from.top - to.top}px, 0) scale(${from.width / to.width}, ${from.height / to.height})`;
}

// Onde ver, em uma linha de logos (os nossos streamings ganham destaque)
async function revealProviders(el, lookup){
  el.innerHTML = '';
  if(!tmdbEnabled() || !lookup) return;
  el.innerHTML = '<span class="rp-loading"></span>';
  const token = (el._t = {});
  try{
    let id = lookup.tmdbId;
    if(!id){ const info = await getMovieInfo(lookup); id = info && info.tmdbId; }
    if(el._t !== token) return;
    if(!id){ el.innerHTML = ''; return; }
    const d = await tmdbProviders(id);
    if(el._t !== token) return;
    const mine = myStreamKeys();
    const flat = ((d && d.flatrate) || []).filter((p, i, a) => a.findIndex(q => provKey(q.provider_name) === provKey(p.provider_name)) === i);
    flat.sort((a, b) => (mine.has(provKey(b.provider_name)) - mine.has(provKey(a.provider_name))) || (a.display_priority - b.display_priority));
    if(flat.length){
      el.innerHTML = `<span class="rp-lbl">Onde ver</span>` + flat.slice(0, 5).map(p =>
        `<span class="rp-logo${mine.has(provKey(p.provider_name)) ? ' ours' : ''}" title="${escapeHtml(p.provider_name)}"><img src="${TMDB_IMG}w92${p.logo_path}" alt="${escapeHtml(p.provider_name)}"></span>`).join('');
    } else {
      el.innerHTML = `<span class="rp-lbl">${(d && (d.rent || d.buy)) ? 'Só pra alugar ou comprar' : 'Fora dos streamings agora'}</span>`;
    }
  }catch(e){ if(el._t === token) el.innerHTML = ''; }
}

// Descrição: a sinopse oficial (TMDB/Wikipédia); se não houver, o que
// vocês escreveram ao guardar o filme. Toque pra ler inteira.
function revealDescription(o){
  const el = revealEl.querySelector('.reveal-desc');
  el.classList.remove('open', 'more');
  const token = (el._t = {});
  const fill = (txt)=>{
    if(el._t !== token) return;
    el.classList.remove('loading');
    el.textContent = txt || '';
    requestAnimationFrame(()=> el.classList.toggle('more', el.scrollHeight > el.clientHeight + 2));
  };
  const saved = shortSynopsis(o.overview);
  if(saved){ fill(saved); return; }
  el.textContent = '';
  el.classList.add('loading');
  if(!o.lookup){ fill(o.note || ''); return; }
  getMovieInfo(o.lookup).then(info=>{
    const syn = info && info.found ? shortSynopsis(info.extract) : '';
    fill(syn || o.note || '');
  }).catch(()=> fill(o.note || ''));
}
revealEl.querySelector('.reveal-desc').addEventListener('click', (ev)=>{
  const el = ev.currentTarget;
  if(!el.classList.contains('more') && !el.classList.contains('open')) return;
  el.classList.toggle('open');
});

function renderRevealVeto(o){
  const el = revealEl.querySelector('.reveal-veto');
  if(!o.vetoKey){ el.innerHTML = ''; return; }
  el.innerHTML = `<span>Não rolou?</span>` + ['paulo', 'julia'].map(who=>{
    const used = vetoOf(who);
    return `<button type="button" class="reveal-veto-btn ${who[0]}" data-who="${who}" ${used ? 'disabled' : ''}>${iconHtml('ban')} ${WHO_LABEL[who]} veta</button>`;
  }).join('');
}

/* o = { theme, eyebrow, title, metaHtml, src, fromEl, lookup, vetoKey,
         onWatch(), onLater(), onVeto(who) } */
function openReveal(o){
  if(revealState) return;
  revealEl.dataset.theme = o.theme;
  revealEl.querySelector('.reveal-eyebrow').innerHTML = `<span>${escapeHtml(o.eyebrow)}</span>`;
  revealEl.querySelector('.reveal-title').innerHTML = String(o.title).split(/\s+/).map((w, i) =>
    `<span class="rw" style="--i:${i}"><span>${escapeHtml(w)}</span></span>`).join(' ');
  revealEl.querySelector('.reveal-meta').innerHTML = o.metaHtml || '';
  revealProviders(revealEl.querySelector('.reveal-prov'), o.lookup);
  revealDescription(o);
  renderRevealVeto(o);
  const bgImg = revealEl.querySelector('.reveal-bg-img');
  bgImg.style.backgroundImage = o.src ? `url("${o.src}")` : 'none';
  revealInner.querySelector('.reveal-art').innerHTML = o.src
    ? `<img src="${o.src}" alt="" draggable="false">`
    : `<span class="reveal-ph">${escapeHtml(o.title)}</span>`;
  revealInner.classList.remove('stamped', 'shined');
  revealInner.style.removeProperty('--rx'); revealInner.style.removeProperty('--ry');

  revealEl.hidden = false;
  revealEl.classList.remove('in', 'out');
  document.documentElement.classList.add('reveal-open');
  const to = placeRevealPoster();
  const fromEl = o.fromEl && o.fromEl.isConnected ? o.fromEl : null;
  const from = fromEl ? fromEl.getBoundingClientRect() : { left: to.left + to.width * .2, top: to.top + to.height * .3, width: to.width * .6, height: to.height * .6 };
  if(fromEl) fromEl.style.visibility = 'hidden';
  void revealEl.offsetWidth;
  revealEl.classList.add('in');

  const anims = [
    revealPoster.animate([{ transform: rectFlip(from, to) }, { transform: 'none' }], { duration: 900, easing: SPRING_OPEN }),
    revealInner.animate([
      { transform: 'perspective(1100px) rotateY(-28deg) rotateX(10deg)', boxShadow: '0 0 0 rgba(0,0,0,0)' },
      { transform: 'perspective(1100px) rotateY(0deg) rotateX(0deg)', boxShadow: '0 50px 90px -30px rgba(0,0,0,.95)' },
    ], { duration: 1000, easing: SPRING_OPEN }),
  ];
  revealState = { o, fromEl, anims, closing: false };
  const landed = ()=>{
    if(!revealState || revealState.o !== o || revealState.closing) return;
    revealInner.classList.add('shined');
    burstConfetti(revealPoster, THEME_CONFETTI[o.theme] || CONFETTI_COLORS);
    flareBurst(revealPoster);
    playChime();
    if(navigator.vibrate) navigator.vibrate([30, 40, 70]);
  };
  setTimeout(landed, 520);
  setTimeout(()=> revealEl.querySelector('.reveal-btn.watch')?.focus({ preventScroll: true }), 900);
}

function closeReveal(kind, arg){
  const st = revealState;
  if(!st || st.closing) return;
  st.closing = true;
  st.anims.forEach(a => a.cancel());
  playClick();
  const o = st.o;
  if(kind === 'watch'){
    revealInner.classList.add('stamped');
    burstConfetti(revealPoster, THEME_CONFETTI[o.theme] || CONFETTI_COLORS);
    if(navigator.vibrate) navigator.vibrate(25);
  }
  const wait = kind === 'watch' ? 620 : 0;
  setTimeout(()=>{
    revealEl.classList.remove('in');
    revealEl.classList.add('out');
    const from = revealPoster.getBoundingClientRect();
    const target = st.fromEl && st.fromEl.isConnected && isOnScreen(st.fromEl) ? st.fromEl.getBoundingClientRect() : null;
    const flight = target
      ? revealPoster.animate([{ transform: 'none' }, { transform: rectFlip(target, from) }], { duration: 620, easing: SPRING_CLOSE, fill: 'forwards' })
      : revealPoster.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(40px) scale(.85)', opacity: 0 }], { duration: 360, easing: 'ease-in', fill: 'forwards' });
    const tilt = revealInner.animate([
      { transform: getComputedStyle(revealInner).transform === 'none' ? 'perspective(1100px)' : getComputedStyle(revealInner).transform },
      { transform: 'perspective(1100px) rotateY(14deg) rotateX(-4deg)', offset: .45 },
      { transform: 'perspective(1100px) rotateY(0deg)' },
    ], { duration: 620, easing: 'ease-out', fill: 'forwards' });
    let finished = false;
    const finish = ()=>{
      if(finished) return;
      finished = true;
      flight.cancel(); tilt.cancel();
      revealEl.hidden = true;
      revealEl.classList.remove('out');
      document.documentElement.classList.remove('reveal-open');
      if(st.fromEl) st.fromEl.style.visibility = '';
      revealState = null;
      if(kind === 'watch' && o.onWatch) o.onWatch();
      else if(kind === 'later' && o.onLater) o.onLater();
      else if(kind === 'veto' && o.onVeto) o.onVeto(arg);
    };
    flight.finished.then(finish).catch(finish);
    setTimeout(finish, 900);
  }, wait);
}

revealEl.querySelector('.reveal-btn.watch').addEventListener('click', ()=> closeReveal('watch'));
revealEl.querySelector('.reveal-btn.later').addEventListener('click', ()=> closeReveal('later'));
revealEl.querySelector('.reveal-veto').addEventListener('click', (ev)=>{
  const b = ev.target.closest('.reveal-veto-btn');
  if(!b || b.disabled) return;
  closeReveal('veto', b.dataset.who);
});
document.addEventListener('keydown', (ev)=>{ if(ev.key === 'Escape' && revealState) closeReveal('later'); });
window.addEventListener('resize', ()=>{ if(revealState && !revealState.closing) placeRevealPoster(); });

// Pôster inclina seguindo o dedo/mouse, com um brilho que acompanha
revealEl.addEventListener('pointermove', (ev)=>{
  if(!revealState || revealState.closing) return;
  const r = revealPoster.getBoundingClientRect();
  const nx = Math.max(-1, Math.min(1, (ev.clientX - (r.left + r.width / 2)) / (r.width * .9)));
  const ny = Math.max(-1, Math.min(1, (ev.clientY - (r.top + r.height / 2)) / (r.height * .9)));
  revealInner.style.setProperty('--ry', (nx * 10).toFixed(2) + 'deg');
  revealInner.style.setProperty('--rx', (-ny * 8).toFixed(2) + 'deg');
  revealInner.style.setProperty('--sx', (50 + nx * 40).toFixed(1) + '%');
  revealInner.style.setProperty('--sy', (50 + ny * 40).toFixed(1) + '%');
});
revealEl.addEventListener('pointerleave', ()=>{
  ['--rx', '--ry', '--sx', '--sy'].forEach(p => revealInner.style.removeProperty(p));
});

function revealSrcOf(cell){
  const img = cell && cell.querySelector('img');
  return img && img.complete && img.naturalWidth ? (img.currentSrc || img.src) : null;
}

/* =====================================================
   SESSÃO A DOIS — o app separa 5 filmes da lista "Quero ver".
   Cada um, no próprio celular, dá "Pronto"; quando os dois
   estão prontos, abre a votação em slides (sim / talvez / não,
   tocando ou arrastando o pôster). No fim, aparece o que os
   dois querem ver. Fica em sync/duo pra valer nos dois aparelhos
   (no modo offline, usa o localStorage e sincroniza entre abas).
===================================================== */
const DUO_KEY = 'cinema-pj-duo';
const ME_KEY = 'cinema-pj-me';
const DUO_HISTORY_KEY = 'cinema-pj-duo-history';
const duoDocRef = doc(db, 'sync', 'duo');
const DUO_N = 5;
const OTHER_OF = { paulo:'julia', julia:'paulo' };
// Identifica este aparelho: serve pra perceber quando os dois celulares
// estão marcados como a mesma pessoa (aí um "Pronto" apaga o do outro).
const DEVICE_KEY = 'cinema-pj-device';
let DEVICE_ID = null;
try{ DEVICE_ID = localStorage.getItem(DEVICE_KEY); }catch(e){}
if(!DEVICE_ID){
  DEVICE_ID = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  try{ localStorage.setItem(DEVICE_KEY, DEVICE_ID); }catch(e){}
}
const VOTE_SCORE = { sim:2, talvez:1, nao:0 };
const VOTE_LABEL = { sim:'Sim', talvez:'Talvez', nao:'Não' };
const VOTE_ICON = { sim:'heart', talvez:'meh', nao:'x' };

const urlMe = new URLSearchParams(location.search).get('me');
let me = (urlMe === 'paulo' || urlMe === 'julia') ? urlMe : (localStorage.getItem(ME_KEY) || null);
if(me !== 'paulo' && me !== 'julia') me = null;
let duo = null;
try{ duo = JSON.parse(localStorage.getItem(DUO_KEY) || 'null'); }catch(e){ duo = null; }
let duoHistory = [];
try{ duoHistory = JSON.parse(localStorage.getItem(DUO_HISTORY_KEY) || '[]') || []; }catch(e){ duoHistory = []; }

const duoBody = document.getElementById('duoBody');
const duoMeSwitch = document.getElementById('duoMe');

function duoVotes(who){ return (duo && duo.votes && duo.votes[who]) || {}; }
function duoCount(who){ return duo ? duo.films.filter(f => duoVotes(who)[f.id]).length : 0; }
function duoState(){
  if(!duo || !Array.isArray(duo.films) || !duo.films.length || duo.closed) return 'none';
  const r = duo.ready || {};
  if(!(r.paulo && r.julia)) return 'lobby';
  const n = duo.films.length;
  if(duoCount('paulo') < n || duoCount('julia') < n) return 'voting';
  return 'result';
}
// Ranking: match (os dois "sim") > pontos > sem "não". Empate no topo é
// desfeito com o id da sessão, pra dar o mesmo nos dois celulares.
function duoResults(){
  const rows = duo.films.map((f, i)=>{
    const p = duoVotes('paulo')[f.id], j = duoVotes('julia')[f.id];
    return { f, i, p, j, score: (VOTE_SCORE[p] || 0) + (VOTE_SCORE[j] || 0), match: p === 'sim' && j === 'sim', hasNo: p === 'nao' || j === 'nao' };
  });
  rows.sort((a, b) => (b.match - a.match) || (b.score - a.score) || (a.hasNo - b.hasNo) || (a.i - b.i));
  const top = rows.filter(r => r.match === rows[0].match && r.score === rows[0].score && r.hasNo === rows[0].hasNo);
  if(top.length > 1){
    const seed = [...String(duo.id)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
    const pick = top[seed % top.length];
    rows.splice(rows.indexOf(pick), 1);
    rows.unshift(pick);
  }
  return { rows, tie: top.length > 1, nothing: rows[0].score === 0 };
}

function duoSaveLocal(){ try{ localStorage.setItem(DUO_KEY, JSON.stringify(duo)); }catch(e){} }
let duoPending = 0;   // gravações da sessão ainda indo pra nuvem
// Troca o estado inteiro (local) e manda pra nuvem só o pedaço que mudou
function duoCommit(next, patch){
  duo = next;
  duoSaveLocal();
  renderDuo();
  if(cloudEnabled){
    duoPending++;
    const op = patch ? updateDoc(duoDocRef, patch) : setDoc(duoDocRef, duo);
    op.catch(err => {
      logCloudError('Falha ao sincronizar a sessão a dois', err);
      duoRefresh(true);   // volta pro que está valendo na nuvem
    }).finally(()=>{ duoPending--; });
  }
}
function duoClone(){ return JSON.parse(JSON.stringify(duo)); }
// JSON com as chaves em ordem: a nuvem devolve os campos em outra ordem
function stableStr(v){
  if(Array.isArray(v)) return '[' + v.map(stableStr).join(',') + ']';
  if(v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stableStr(v[k])).join(',') + '}';
  return JSON.stringify(v ?? null);
}
window.addEventListener('storage', (e)=>{
  if(e.key !== DUO_KEY) return;
  try{ duo = JSON.parse(e.newValue || 'null'); }catch(err){ duo = null; }
  renderDuo();
});
function duoFromCloud(remote){
  const next = remote || null;
  if(stableStr(next) === stableStr(duo)) return;   // nada mudou: não redesenha
  duo = next;
  duoSaveLocal();
  renderDuo();
}

/* Conferência direta com a nuvem. O "ao vivo" do Firestore às vezes cai
   quando o celular dorme ou troca de app e não avisa; aí um não via o
   "Pronto" do outro. Enquanto a sessão espera alguém, confere de tempos
   em tempos, e sempre que o app volta pra frente. */
async function duoRefresh(force){
  if(!cloudEnabled || OFFLINE_MODE) return;
  if(duoPending > 0 && !force) return;   // não atropela o que este celular acabou de mandar
  try{
    const snap = await getDocFromServer(duoDocRef);
    if(duoPending > 0 && !force) return;
    duoFromCloud(snap.exists() ? snap.data() : null);
  }catch(e){ /* sem internet agora: tenta na próxima */ }
}
setInterval(()=>{
  if(document.visibilityState !== 'visible') return;
  const st = duoState();
  if(st === 'lobby' || st === 'voting') duoRefresh();
}, 4000);
document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState === 'visible') duoRefresh(); });
window.addEventListener('online', ()=> duoRefresh());

// Quem está com o celular só é perguntado na hora de começar a sessão
let duoAskWho = false;
function setMe(who){
  me = who;
  try{ localStorage.setItem(ME_KEY, who); }catch(e){}
  if(duoAskWho && duoState() === 'none'){ duoAskWho = false; duoStart(); return; }
  duoAskWho = false;
  renderDuo();
}
duoMeSwitch && duoMeSwitch.addEventListener('click', (ev)=>{
  const b = ev.target.closest('[data-me]');
  if(!b) return;
  playClick();
  setMe(b.dataset.me);
});

function duoPickFilms(){
  let pool = watchlist.filter(e => !isVetoed('w:' + e.id));
  if(pool.length < 2) pool = watchlist.slice();
  const picks = [];
  while(picks.length < DUO_N && pool.length){
    const e = weightedPick(pool);
    picks.push(e);
    pool = pool.filter(x => x !== e);
  }
  return picks.map(e => ({
    id: e.id, title: e.title, year: e.year || '', poster: e.poster || null,
    tmdbId: e.tmdbId || null, genres: entryGenres(e), note: e.description || '', overview: e.overview || '',
  }));
}
function duoStart(){
  if(!me) return;
  if(watchlist.length < 2){ duoToast('Guardem pelo menos 2 filmes no "Quero ver" primeiro.'); return; }
  playClick();
  duoCommit({
    id: Date.now().toString(36), at: Date.now(), by: me,
    films: duoPickFilms(),
    ready: { paulo:false, julia:false },
    votes: { paulo:{}, julia:{} },
    dev: {},
    closed: false,
  });
}
function duoReroll(){
  playClick();
  const next = duoClone();
  next.id = Date.now().toString(36);   // rodada nova: votação abre sozinha de novo
  next.films = duoPickFilms();
  next.ready = { paulo:false, julia:false };
  next.votes = { paulo:{}, julia:{} };
  next.dev = {};
  duoCommit(next, { id: next.id, films: next.films, ready: next.ready, votes: next.votes, dev: next.dev });
}
function duoSetReady(on){
  if(!me) return;
  playClick();
  if(navigator.vibrate) navigator.vibrate(on ? [20, 30, 20] : 15);
  const next = duoClone();
  next.ready = Object.assign({ paulo:false, julia:false }, next.ready, { [me]: on });
  next.dev = Object.assign({}, next.dev, { [me]: DEVICE_ID });
  duoCommit(next, { ['ready.' + me]: on, ['dev.' + me]: DEVICE_ID });
}
function duoEnd(){
  playClick();
  const next = duoClone();
  next.closed = true;
  duoCommit(next, { closed: true });
  closeDuoOverlay();
}
function duoVote(filmId, v){
  const next = duoClone();
  next.votes = next.votes || {};
  next.votes[me] = Object.assign({}, next.votes[me], { [filmId]: v });
  duoCommit(next, { [`votes.${me}.${filmId}`]: v });
}

// Capa e sinopse de cada filme da sessão (busca uma vez)
const duoInfoCache = new Map();
function duoInfo(f){
  if(!duoInfoCache.has(f.id)){
    duoInfoCache.set(f.id, getMovieInfo({ id: f.id, t: f.title, y: f.year || '', tmdbId: f.tmdbId || null })
      .then(info => ({ src: f.poster || (info && info.found ? info.image : null), text: shortSynopsis(f.overview) || shortSynopsis(info && info.extract) || f.note || '' }))
      .catch(() => ({ src: f.poster || null, text: f.note || '' })));
  }
  return duoInfoCache.get(f.id);
}
function duoPosterHtml(f, cls){
  return `<div class="${cls}" data-fid="${escapeHtml(f.id)}"><span class="duo-ph">${escapeHtml(f.title)}</span></div>`;
}
// Preenche as capas que estiverem no container
function duoFillPosters(root){
  root.querySelectorAll('[data-fid]').forEach(el=>{
    const f = duo && duo.films.find(x => String(x.id) === el.dataset.fid);
    if(!f || el.querySelector('img')) return;
    duoInfo(f).then(i => { if(i.src && !el.querySelector('img')) el.insertAdjacentHTML('beforeend', `<img src="${i.src}" alt="" draggable="false" onerror="this.remove()">`); });
  });
}

let duoToastTimer = null;
function duoToast(msg){
  const el = document.getElementById('duoHint');
  if(!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(duoToastTimer);
  duoToastTimer = setTimeout(()=> el.classList.remove('show'), 3200);
}

function playerChip(who, statusHtml, on){
  return `<div class="duo-player ${who[0]}${on ? ' on' : ''}${who === me ? ' me' : ''}">
    <span class="duo-ava">${WHO_LABEL[who][0]}</span>
    <span class="duo-pname">${WHO_LABEL[who]}${who === me ? ' <em>(você)</em>' : ''}</span>
    <span class="duo-pstat">${statusHtml}</span>
  </div>`;
}

let duoAutoOpened = null;  // id da sessão cuja votação já abriu sozinha
let duoLastState = null;
function renderDuo(){
  if(!duoBody) return;
  duoMeSwitch && duoMeSwitch.querySelectorAll('[data-me]').forEach(b => b.classList.toggle('active', b.dataset.me === me));
  const st = duoState();
  // A troca "Neste celular" só aparece depois que a sessão começa
  if(duoMeSwitch) duoMeSwitch.hidden = st === 'none' || !me;

  if(!me && (st !== 'none' || duoAskWho)){
    duoBody.innerHTML = `
      <div class="duo-card duo-hero">
        <div class="duo-hero-icon">${iconHtml('users')}</div>
        <h3>Quem está com este celular?</h3>
        <p>A Sessão a dois precisa saber quem vota em cada aparelho.</p>
        <div class="duo-who-big">
          <button type="button" class="duo-who-btn p" data-me="paulo"><span class="duo-ava">P</span> Sou o Paulo</button>
          <button type="button" class="duo-who-btn j" data-me="julia"><span class="duo-ava">J</span> Sou a Julia</button>
        </div>
        ${st === 'none' ? `<div class="duo-links"><button type="button" class="duo-link duo-cancel-who">Voltar</button></div>` : ''}
      </div>`;
  } else if(st === 'none'){
    const sample = watchlist.slice().sort(()=> Math.random() - .5).slice(0, 5);
    duoBody.innerHTML = `
      <div class="duo-card duo-hero">
        <div class="duo-fan">${sample.map((e, i) => `<div class="duo-fan-card" style="--k:${i - 2}">${e.poster ? `<img src="${posterSrc(e.poster, 'w342')}" decoding="async" alt="" onerror="this.remove()">` : ''}</div>`).join('')}</div>
        <h3>Sessão a dois</h3>
        <p>Cinco filmes da nossa lista. Cada um vota no seu celular, <b>sim</b>, <b>talvez</b> ou <b>não</b>, e o app mostra o que os dois querem ver.</p>
        <button type="button" class="spin-btn duo-start">${iconHtml('sparkles')} Começar sessão</button>
      </div>`;
    // capas que ainda não têm imagem salva
    duoBody.querySelectorAll('.duo-fan-card').forEach((el, i)=>{
      const e = sample[i];
      if(!e || e.poster) return;
      listPosterOf(e).then(src => { if(src && !el.querySelector('img')) el.innerHTML = `<img src="${src}" alt="" onerror="this.remove()">`; });
    });
  } else if(st === 'lobby'){
    const r = duo.ready || {};
    const other = OTHER_OF[me];
    duoBody.innerHTML = `
      <div class="duo-card duo-lobby">
        <div class="duo-kicker">Os ${duo.films.length} da noite</div>
        <div class="duo-strip">${duo.films.map((f, i) => `<div class="duo-strip-item" style="--i:${i}">${duoPosterHtml(f, 'duo-mini')}<span>${escapeHtml(f.title)}</span></div>`).join('')}</div>
        <div class="duo-players">
          ${playerChip('paulo', r.paulo ? `${iconHtml('check')} Pronto` : '<i class="duo-wait"></i> Esperando', r.paulo)}
          <span class="duo-heart">${iconHtml('heart')}</span>
          ${playerChip('julia', r.julia ? `${iconHtml('check')} Pronto` : '<i class="duo-wait"></i> Esperando', r.julia)}
        </div>
        ${r[me]
          ? `<button type="button" class="spin-btn duo-ready is-on" disabled><i class="duo-wait"></i> Esperando ${OTHER_OF[me] === 'julia' ? 'a Julia' : 'o Paulo'}</button>
             <button type="button" class="duo-link duo-unready">Ainda não estou pronto</button>`
          : `<button type="button" class="spin-btn duo-ready">${iconHtml('check')} Estou pronto</button>`}
        <div class="duo-links">
          <button type="button" class="duo-link duo-reroll">${iconHtml('rotate-ccw')} Trocar os filmes</button>
          <button type="button" class="duo-link duo-end">${iconHtml('x')} Encerrar</button>
        </div>
        ${duo.dev && duo.dev[me] && duo.dev[me] !== DEVICE_ID
          ? `<p class="duo-warn">${iconHtml('triangle-alert')} Outro celular também está como ${WHO_LABEL[me]}. Em "Neste celular", lá em cima, cada um precisa escolher o próprio nome.</p>`
          : ''}
        <p class="duo-fine">Quando ${other === 'julia' ? 'a Julia' : 'o Paulo'} também tocar em "Pronto" no celular, a votação abre nos dois.</p>
      </div>`;
    duoFillPosters(duoBody);
  } else if(st === 'voting'){
    const mine = duoCount(me), theirs = duoCount(OTHER_OF[me]), n = duo.films.length;
    const meDone = mine >= n;
    duoBody.innerHTML = `
      <div class="duo-card duo-lobby">
        <div class="duo-kicker">Votação em andamento</div>
        <div class="duo-players">
          ${playerChip('paulo', `${duoCount('paulo')}/${n}`, duoCount('paulo') >= n)}
          <span class="duo-heart">${iconHtml('heart')}</span>
          ${playerChip('julia', `${duoCount('julia')}/${n}`, duoCount('julia') >= n)}
        </div>
        <button type="button" class="spin-btn duo-open">${meDone ? `<i class="duo-wait"></i> Esperando ${OTHER_OF[me] === 'julia' ? 'a Julia' : 'o Paulo'} (${theirs}/${n})` : `${iconHtml('heart')} ${mine ? 'Continuar votando' : 'Começar a votar'}`}</button>
        <div class="duo-links"><button type="button" class="duo-link duo-end">${iconHtml('x')} Encerrar</button></div>
      </div>`;
  } else {
    const { rows } = duoResults();
    const w = rows[0];
    duoBody.innerHTML = `
      <div class="duo-card duo-lobby duo-done">
        <div class="duo-kicker">${w.match ? 'Deu match!' : 'O escolhido da noite'}</div>
        <div class="duo-win-row">
          ${duoPosterHtml(w.f, 'duo-mini big')}
          <div>
            <div class="duo-win-title">${escapeHtml(w.f.title)}</div>
            <div class="duo-votes-mini">${voteChip('paulo', w.p)}${voteChip('julia', w.j)}</div>
          </div>
        </div>
        <button type="button" class="spin-btn duo-open">${iconHtml('sparkles')} Ver resultado</button>
        <div class="duo-links">
          <button type="button" class="duo-link duo-new">${iconHtml('rotate-ccw')} Nova sessão</button>
          <button type="button" class="duo-link duo-end">${iconHtml('x')} Fechar</button>
        </div>
      </div>`;
    duoFillPosters(duoBody);
    recordDuoHistory();
  }

  // A votação abre sozinha nos dois celulares quando os dois ficam prontos
  if(st === 'voting' && duoAutoOpened !== duo.id && activeTab === 'roleta' && rouletteMode === 'duo' && !duoOv.open){
    duoAutoOpened = duo.id;
    openDuoOverlay();
  }
  if(duoOv.open) updateDuoOverlay(st);
  duoLastState = st;
}

function voteChip(who, v){
  return `<span class="vote-chip ${v || 'none'}"><span class="rate-dot ${who[0]}"></span>${WHO_LABEL[who]} ${v ? iconHtml(VOTE_ICON[v]) + ' ' + VOTE_LABEL[v] : '—'}</span>`;
}

function recordDuoHistory(){
  if(!duo || duoHistory.some(h => h.id === duo.id)) return;
  const { rows } = duoResults();
  duoHistory.push({ id: duo.id, at: Date.now(), match: rows.some(r => r.match), winner: rows[0].f.title });
  try{ localStorage.setItem(DUO_HISTORY_KEY, JSON.stringify(duoHistory.slice(-50))); }catch(e){}
  queueAchCheck();
}

duoBody && duoBody.addEventListener('click', (ev)=>{
  const t = ev.target.closest('button');
  if(!t) return;
  if(t.dataset.me) return setMe(t.dataset.me);
  if(t.classList.contains('duo-cancel-who')){ duoAskWho = false; return renderDuo(); }
  if(t.classList.contains('duo-start') || t.classList.contains('duo-new')){
    if(!me){ duoAskWho = true; playClick(); return renderDuo(); }
    return duoStart();
  }
  if(t.classList.contains('duo-ready') && !t.disabled) return duoSetReady(true);
  if(t.classList.contains('duo-unready')) return duoSetReady(false);
  if(t.classList.contains('duo-reroll')) return duoReroll();
  if(t.classList.contains('duo-end')) return duoEnd();
  if(t.classList.contains('duo-open')){ playClick(); return openDuoOverlay(); }
});

/* ---------- Tela cheia da votação ---------- */
const duoOvEl = document.createElement('div');
duoOvEl.className = 'duo-ov';
duoOvEl.hidden = true;
duoOvEl.innerHTML = `
  <div class="duo-ov-bg" aria-hidden="true"><div class="duo-ov-bgimg a"></div><div class="duo-ov-bgimg b"></div></div>
  <header class="duo-ov-top">
    <button type="button" class="duo-ov-close" aria-label="Fechar">${iconHtml('chevron-down')}</button>
    <div class="duo-dots"></div>
    <div class="duo-partner"></div>
  </header>
  <div class="duo-ov-main"></div>`;
document.body.appendChild(duoOvEl);
const duoOvMain = duoOvEl.querySelector('.duo-ov-main');
const duoOv = { open: false, view: null, index: -1, busy: false, bgFlip: false };

function openDuoOverlay(){
  if(!duo || duoOv.open) return;
  duoOv.open = true;
  duoOv.view = null;
  duoOv.index = -1;
  duoOvEl.hidden = false;
  document.documentElement.classList.add('reveal-open');
  void duoOvEl.offsetWidth;
  duoOvEl.classList.add('in');
  updateDuoOverlay(duoState());
}
function closeDuoOverlay(){
  if(!duoOv.open) return;
  duoOv.open = false;
  duoOvEl.classList.remove('in');
  duoOvEl.classList.add('out');
  setTimeout(()=>{
    if(duoOv.open) return;
    duoOvEl.hidden = true;
    duoOvEl.classList.remove('out');
    duoOvMain.innerHTML = '';
    duoOv.view = null;
    document.documentElement.classList.remove('reveal-open');
  }, 420);
}
duoOvEl.querySelector('.duo-ov-close').addEventListener('click', ()=>{ playClick(); closeDuoOverlay(); });
document.addEventListener('keydown', (ev)=>{ if(ev.key === 'Escape' && duoOv.open) closeDuoOverlay(); });

function setDuoBg(src){
  duoOv.bgFlip = !duoOv.bgFlip;
  const on = duoOvEl.querySelector(duoOv.bgFlip ? '.duo-ov-bgimg.a' : '.duo-ov-bgimg.b');
  const off = duoOvEl.querySelector(duoOv.bgFlip ? '.duo-ov-bgimg.b' : '.duo-ov-bgimg.a');
  on.style.backgroundImage = src ? `url("${src}")` : 'none';
  on.classList.add('on');
  off.classList.remove('on');
}

function updateDuoOverlay(st){
  if(!duoOv.open) return;
  if(st === 'none' || st === 'lobby'){ closeDuoOverlay(); return; }
  const n = duo.films.length;
  const other = OTHER_OF[me];
  duoOvEl.querySelector('.duo-partner').innerHTML = `<span class="rate-dot ${other[0]}"></span>${WHO_LABEL[other]} ${Math.min(duoCount(other), n)}/${n}`;
  const myVotes = duoVotes(me);
  duoOvEl.querySelector('.duo-dots').innerHTML = duo.films.map((f, i) =>
    `<i class="${myVotes[f.id] ? 'v-' + myVotes[f.id] : ''}${i === duoOv.index && duoOv.view === 'vote' ? ' cur' : ''}"></i>`).join('');

  if(st === 'result'){
    if(duoOv.view !== 'result') showDuoResult();
    return;
  }
  const nextIdx = duo.films.findIndex(f => !myVotes[f.id]);
  if(nextIdx === -1){
    if(duoOv.view !== 'wait') showDuoWait();
    else updateDuoWait();
    return;
  }
  if(duoOv.view !== 'vote') showDuoVote(nextIdx);
}

/* Votação: pilha de pôsteres. O de cima pode ser arrastado (direita =
   sim, esquerda = não, pra cima = talvez) ou votado nos botões. */
function showDuoVote(idx){
  duoOv.view = 'vote';
  duoOv.index = idx;
  duoOvMain.innerHTML = `
    <div class="duo-deck"></div>
    <div class="duo-info"></div>
    <div class="duo-vbtns">
      <button type="button" class="duo-vbtn nao" data-v="nao" aria-label="Não">${iconHtml('x')}<span>Não</span></button>
      <button type="button" class="duo-vbtn talvez" data-v="talvez" aria-label="Talvez">${iconHtml('meh')}<span>Talvez</span></button>
      <button type="button" class="duo-vbtn sim" data-v="sim" aria-label="Sim">${iconHtml('heart')}<span>Sim</span></button>
    </div>`;
  buildDeck(idx, true);
  duoOvMain.querySelector('.duo-vbtns').addEventListener('click', (ev)=>{
    const b = ev.target.closest('.duo-vbtn');
    if(b) castDuoVote(b.dataset.v);
  });
  updateDuoOverlay(duoState());
}

function deckCardHtml(f, pos){
  return `<div class="duo-pc" data-pos="${pos}" data-fid="${escapeHtml(f.id)}">
    <span class="duo-ph">${escapeHtml(f.title)}</span>
    <div class="duo-stamp sim">${iconHtml('heart')} Sim</div>
    <div class="duo-stamp nao">${iconHtml('x')} Não</div>
    <div class="duo-stamp talvez">${iconHtml('meh')} Talvez</div>
  </div>`;
}
function buildDeck(idx, first){
  const deck = duoOvMain.querySelector('.duo-deck');
  const myVotes = duoVotes(me);
  const queue = duo.films.filter((f, i) => i >= idx && !myVotes[f.id]).slice(0, 3);
  deck.innerHTML = queue.map((f, k) => deckCardHtml(f, k)).reverse().join('');
  duoFillPosters(deck);
  const top = deck.querySelector('[data-pos="0"]');
  if(top){
    enableDeckDrag(top);
    if(first) top.animate([{ transform: 'translateY(60px) scale(.86) rotate(-4deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: SPRING_OPEN });
  }
  renderDuoInfo(queue[0], first);
}
function renderDuoInfo(f, first){
  const info = duoOvMain.querySelector('.duo-info');
  if(!f || !info) return;
  const n = duo.films.length;
  const pos = duo.films.indexOf(f) + 1;
  const g = (f.genres || []).slice(0, 2);
  info.innerHTML = `
    <div class="duo-count">Filme ${pos} de ${n}</div>
    <h2 class="duo-title">${escapeHtml(f.title)}</h2>
    <div class="duo-meta">${[f.year ? escapeHtml(String(f.year)) : '', g.length ? genreTextHtml(g) : ''].filter(Boolean).join('<span class="sep">·</span>')}</div>
    <p class="duo-syn"></p>`;
  info.classList.remove('swap');
  void info.offsetWidth;
  info.classList.add('swap');
  duoInfo(f).then(i=>{
    const p = info.querySelector('.duo-syn');
    if(p && duoOvMain.querySelector('.duo-pc[data-pos="0"]')?.dataset.fid === String(f.id)) p.textContent = i.text || '';
    setDuoBg(i.src);
  });
}

function castDuoVote(v, fromDrag){
  if(duoOv.busy) return;
  const deck = duoOvMain.querySelector('.duo-deck');
  const top = deck && deck.querySelector('.duo-pc[data-pos="0"]');
  if(!top) return;
  const f = duo.films.find(x => String(x.id) === top.dataset.fid);
  if(!f) return;
  duoOv.busy = true;
  playTone(v === 'sim' ? 880 : v === 'talvez' ? 660 : 420, .09, { type:'sine', vol:.05 });
  if(navigator.vibrate) navigator.vibrate(v === 'sim' ? [15, 30, 15] : 18);
  top.classList.add('show-' + v);
  const btn = duoOvMain.querySelector(`.duo-vbtn[data-v="${v}"]`);
  if(btn){ btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop'); }
  const cur = fromDrag || getComputedStyle(top).transform;
  const out = v === 'sim' ? 'translate3d(130vw, -40px, 0) rotate(28deg)'
    : v === 'nao' ? 'translate3d(-130vw, -40px, 0) rotate(-28deg)'
    : 'translate3d(0, -110vh, 0) rotate(-4deg) scale(.9)';
  const fly = top.animate([{ transform: cur === 'none' ? 'none' : cur }, { transform: out }], { duration: 560, easing: 'cubic-bezier(.4,.1,.6,1)', fill: 'forwards' });
  // a próxima sobe pro topo
  deck.querySelectorAll('.duo-pc').forEach(c => { if(c !== top) c.dataset.pos = String(Number(c.dataset.pos) - 1); });
  const nextTop = deck.querySelector('.duo-pc[data-pos="0"]');
  if(nextTop){
    const nf = duo.films.find(x => String(x.id) === nextTop.dataset.fid);
    setTimeout(()=> renderDuoInfo(nf), 120);
  }
  let finished = false;
  const done = ()=>{
    if(finished) return;
    finished = true;
    top.remove();
    duoOv.busy = false;
    duoVote(f.id, v);   // renderDuo → updateDuoOverlay cuida do resto
    const nt = deck.querySelector('.duo-pc[data-pos="0"]');
    if(nt){
      enableDeckDrag(nt);
      // completa a pilha
      const myVotes = duoVotes(me);
      const shown = [...deck.querySelectorAll('.duo-pc')].map(c => c.dataset.fid);
      const more = duo.films.find(x => !myVotes[x.id] && !shown.includes(String(x.id)));
      if(more && shown.length < 3){
        deck.insertAdjacentHTML('afterbegin', deckCardHtml(more, shown.length));
        duoFillPosters(deck);
      }
    }
  };
  fly.finished.then(done).catch(done);
  setTimeout(done, 800);
}

function enableDeckDrag(card){
  let d = null;
  const deck = card.parentElement;
  card.addEventListener('pointerdown', (e)=>{
    if(duoOv.busy || e.button > 0) return;
    d = { id: e.pointerId, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0 };
    card.setPointerCapture(e.pointerId);
    card.classList.add('dragging');
  });
  card.addEventListener('pointermove', (e)=>{
    if(!d || e.pointerId !== d.id) return;
    d.dx = e.clientX - d.sx; d.dy = e.clientY - d.sy;
    const rot = d.dx / 18;
    card.style.transform = `translate3d(${d.dx}px, ${d.dy * .6}px, 0) rotate(${rot}deg)`;
    const w = deck.clientWidth || 300;
    const pSim = Math.max(0, d.dx) / (w * .35), pNao = Math.max(0, -d.dx) / (w * .35), pTal = Math.max(0, -d.dy) / 140;
    const dom = Math.max(pSim, pNao, pTal);
    card.style.setProperty('--sim', dom === pSim ? Math.min(1, pSim) : 0);
    card.style.setProperty('--nao', dom === pNao ? Math.min(1, pNao) : 0);
    card.style.setProperty('--talvez', dom === pTal && Math.abs(d.dy) > Math.abs(d.dx) ? Math.min(1, pTal) : 0);
  });
  const end = (e)=>{
    if(!d || e.pointerId !== d.id) return;
    const { dx, dy } = d;
    d = null;
    card.classList.remove('dragging');
    const w = deck.clientWidth || 300;
    let v = null;
    if(dx > w * .3) v = 'sim';
    else if(dx < -w * .3) v = 'nao';
    else if(dy < -110 && Math.abs(dy) > Math.abs(dx)) v = 'talvez';
    if(v){ castDuoVote(v, card.style.transform); return; }
    const from = card.style.transform || 'none';
    card.style.transform = '';
    ['--sim', '--nao', '--talvez'].forEach(p => card.style.removeProperty(p));
    card.animate([{ transform: from }, { transform: 'none' }], { duration: 520, easing: SPRING_OPEN });
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
}

/* Esperando o outro terminar */
function showDuoWait(){
  duoOv.view = 'wait';
  const other = OTHER_OF[me];
  duoOvMain.innerHTML = `
    <div class="duo-wait-view">
      <div class="duo-wait-ring ${other[0]}">
        <svg viewBox="0 0 100 100"><circle class="t" cx="50" cy="50" r="44"/><circle class="f" cx="50" cy="50" r="44" pathLength="100"/></svg>
        <span class="duo-ava big">${WHO_LABEL[other][0]}</span>
      </div>
      <h2>Você terminou!</h2>
      <p class="duo-wait-txt"></p>
      <div class="duo-my-votes">${duo.films.map(f => `<div class="duo-mv">${duoPosterHtml(f, 'duo-mini')}<span class="vote-dot ${duoVotes(me)[f.id]}">${iconHtml(VOTE_ICON[duoVotes(me)[f.id]] || 'x')}</span></div>`).join('')}</div>
    </div>`;
  duoFillPosters(duoOvMain);
  duoOvMain.querySelector('.duo-wait-view').animate([{ opacity: 0, transform: 'translateY(30px)' }, { opacity: 1, transform: 'none' }], { duration: 600, easing: SPRING_OPEN });
  updateDuoWait();
}
function updateDuoWait(){
  const other = OTHER_OF[me];
  const n = duo.films.length, c = Math.min(duoCount(other), n);
  const ring = duoOvMain.querySelector('.duo-wait-ring .f');
  if(ring) ring.style.strokeDashoffset = String(100 - (c / n) * 100);
  const txt = duoOvMain.querySelector('.duo-wait-txt');
  if(txt) txt.innerHTML = `Esperando ${other === 'julia' ? 'a Julia' : 'o Paulo'} votar… <b>${c}/${n}</b>`;
}

/* Resultado: o vencedor cresce no meio, os outros entram em fila */
function showDuoResult(){
  duoOv.view = 'result';
  const { rows, tie, nothing } = duoResults();
  const w = rows[0];
  const kicker = w.match ? 'Deu match!' : nothing ? 'Ninguém se animou…' : tie ? 'Empate, e o app desempatou' : 'O escolhido da noite';
  duoOvMain.innerHTML = `
    <div class="duo-result">
      <div class="duo-res-kicker${w.match ? ' match' : ''}">${w.match ? iconHtml('heart') : iconHtml('sparkles')} ${kicker}</div>
      <div class="duo-res-poster">${duoPosterHtml(w.f, 'duo-res-art')}</div>
      <h2 class="duo-res-title">${escapeHtml(w.f.title)}</h2>
      <div class="duo-votes-mini">${voteChip('paulo', w.p)}${voteChip('julia', w.j)}</div>
      <div class="duo-res-actions">
        <button type="button" class="duo-res-btn ghost duo-res-new">${iconHtml('rotate-ccw')} Nova sessão</button>
        <button type="button" class="duo-res-btn duo-res-watch">${iconHtml('popcorn')} Assistir</button>
      </div>
      <div class="duo-res-list">${rows.slice(1).map((r, k) => `
        <div class="duo-res-row" style="--k:${k}">
          ${duoPosterHtml(r.f, 'duo-mini')}
          <div class="duo-res-name">${escapeHtml(r.f.title)}${r.match ? ` <em>match</em>` : ''}</div>
          <div class="duo-res-votes">${['paulo', 'julia'].map(who => `<span class="vote-dot ${r[who[0]] || ''} ${who[0]}" title="${WHO_LABEL[who]}: ${VOTE_LABEL[r[who[0]]] || '—'}">${iconHtml(VOTE_ICON[r[who[0]]] || 'x')}</span>`).join('')}</div>
        </div>`).join('')}
      </div>
    </div>`;
  duoFillPosters(duoOvMain);
  duoInfo(w.f).then(i => setDuoBg(i.src));
  const poster = duoOvMain.querySelector('.duo-res-poster');
  poster.animate([
    { transform: 'perspective(1000px) rotateY(-90deg) scale(.7)', opacity: 0 },
    { transform: 'perspective(1000px) rotateY(0deg) scale(1)', opacity: 1 },
  ], { duration: 1100, easing: SPRING_OPEN });
  duoOvMain.querySelector('.duo-result').classList.add('in');
  setTimeout(()=>{
    if(duoOv.view !== 'result') return;
    burstConfetti(poster, w.match ? ['#f07ab4', '#ff9ccb', '#ffffff', '#9a97ff', '#7fd3ac'] : THEME_CONFETTI.lista);
    flareBurst(poster);
    playChime();
    if(navigator.vibrate) navigator.vibrate([30, 40, 70]);
  }, 520);
  duoOvMain.querySelector('.duo-res-new').addEventListener('click', ()=>{ closeDuoOverlay(); setTimeout(duoStart, 300); });
  duoOvMain.querySelector('.duo-res-watch').addEventListener('click', ()=>{
    playClick();
    const entry = watchlist.find(e => String(e.id) === String(w.f.id));
    closeDuoOverlay();
    if(entry) setTimeout(()=> openMovieView(entry, 'watchlist'), 380);
  });
  recordDuoHistory();
}

/* =====================================================
   CONQUISTAS — metas calculadas a partir do diário, do
   Oscar, da lista e das sessões a dois. Quando uma nova é
   desbloqueada, aparece um aviso no topo (uma vez por aparelho).
===================================================== */
const ACH_SEEN_KEY = 'cinema-pj-ach-seen';
const ACH_OPEN_KEY = 'cinema-pj-ach-all';

function achStats(){
  const year = new Date().getFullYear();
  const dated = diario.filter(e => (e.addedAt || 0) > REAL_DATE_MIN);
  const g = {};
  diario.forEach(e => entryGenres(e).forEach(id => { g[id] = (g[id] || 0) + 1; }));
  const both = diario.filter(e => e.notaPaulo != null && e.notaJulia != null);
  // terror por outubro
  const octHorror = {};
  dated.forEach(e => {
    const d = new Date(e.addedAt);
    if(d.getMonth() === 9 && entryGenres(e).includes('terror')) octHorror[d.getFullYear()] = (octHorror[d.getFullYear()] || 0) + 1;
  });
  // filmes no mesmo dia
  const perDay = {};
  dated.forEach(e => { const d = new Date(e.addedAt - 5 * 3600e3); const k = d.toDateString(); perDay[k] = (perDay[k] || 0) + 1; });
  // semanas seguidas
  const weeks = [...new Set(dated.map(e => Math.floor((e.addedAt - 4 * 864e5) / (7 * 864e5))))].sort((a, b) => a - b);
  let streak = weeks.length ? 1 : 0, best = streak;
  for(let i = 1; i < weeks.length; i++){ streak = weeks[i] === weeks[i - 1] + 1 ? streak + 1 : 1; best = Math.max(best, streak); }
  const monthsThisYear = new Set(dated.filter(e => new Date(e.addedAt).getFullYear() === year).map(e => new Date(e.addedAt).getMonth())).size;
  const oscarDecades = new Set(MOVIES.filter(m => isWatched(m.id)).map(decadeOf)).size;
  const allDecades = new Set(MOVIES.map(decadeOf)).size;
  const favs = favoritos.filter(f => f && (f.title || f.poster)).length;

  // --- extras das conquistas novas ---
  const avg = e => computeMedia(e);
  // "Dia" de cinema começa às 5h (madrugada conta pro dia anterior)
  const dayOf = e => new Date(e.addedAt - 5 * 3600e3);
  const onDate = (mo, da) => dated.some(e => { const d = dayOf(e); return d.getMonth() === mo && d.getDate() === da; });
  const relYear = e => parseInt(String(e.year || '').slice(0, 4), 10);
  const yearsKnown = diario.map(relYear).filter(y => y > 1880 && y < 2100);
  const chrono = dated.slice().sort((a, b) => a.addedAt - b.addedAt).map(avg).filter(v => v != null);
  const runOf = test => { let r = 0, b = 0; chrono.forEach(v => { r = test(v) ? r + 1 : 0; b = Math.max(b, r); }); return b; };
  // fim de semana: sábado E domingo do mesmo fim de semana
  const wkDays = {};
  dated.forEach(e => { const d = dayOf(e), w = d.getDay(); if(w === 6 || w === 0){ const sat = new Date(d); sat.setDate(d.getDate() - (w === 0 ? 1 : 0)); const k = sat.toDateString(); (wkDays[k] = wkDays[k] || new Set()).add(w); wkDays[k + '#n'] = (wkDays[k + '#n'] || 0) + 1; } });
  const weekendBoth = Object.keys(wkDays).some(k => !k.endsWith('#n') && wkDays[k].size === 2) ? 1 : 0;
  const weekendMax = Math.max(0, ...Object.keys(wkDays).filter(k => k.endsWith('#n')).map(k => wkDays[k]));
  const words = t => String(t || '').trim().split(/\s+/).filter(Boolean).length;
  // Marvel (linha do tempo da Roleta)
  let mcu = { seen: 0, total: 81, series: 0, has: () => false };
  if(marvelReady){
    const map = mcuSeenMap();
    mcu = {
      seen: MCU_TIMELINE.filter(m => map.has(m.mid)).length,
      total: MCU_TIMELINE.length,
      series: MCU_TIMELINE.filter(m => m.k === 's' && map.has(m.mid)).length,
      has: tmdbId => MCU_TIMELINE.some(m => !m.s && m.id === tmdbId && map.has(m.mid)),
    };
  }
  const want = watchlist.filter(w => w.wantPaulo && w.wantJulia).length;

  return {
    // novas
    avgRun8: runOf(v => v >= 8),
    avgRunLow: runOf(v => v < 5),
    meh: both.some(e => e.notaPaulo === 5 && e.notaJulia === 5) ? 1 : 0,
    harshDay: both.some(e => e.notaPaulo === 10 && e.notaJulia === 10) && diario.some(e => avg(e) != null && avg(e) <= 3) ? 1 : 0,
    old: yearsKnown.some(y => y < 1970) ? 1 : 0,
    fresh: yearsKnown.some(y => y === year) ? 1 : 0,
    relDecades: new Set(yearsKnown.map(y => Math.floor(y / 10))).size,
    sequel: diario.some(e => /(\s(2|3|4|5|II|III|IV)\b|vol\.|parte\s?\d|cap[ií]tulo\s?\d)/i.test(e.title || '')) ? 1 : 0,
    oneWord: diario.filter(e => words(e.title) === 1).length,
    longTitle: diario.some(e => String(e.title || '').length >= 40) ? 1 : 0,
    combo: diario.some(e => entryGenres(e).length >= 3) ? 1 : 0,
    fri13: dated.some(e => { const d = dayOf(e); return d.getDay() === 5 && d.getDate() === 13 && entryGenres(e).includes('terror'); }) ? 1 : 0,
    valentine: onDate(5, 12) ? 1 : 0,
    christmas: (onDate(11, 24) || onDate(11, 25)) ? 1 : 0,
    newYear: onDate(0, 1) ? 1 : 0,
    matine: dated.some(e => { const h = new Date(e.addedAt).getHours(); return h >= 6 && h < 12; }) ? 1 : 0,
    weekendBoth, weekendMax,
    wantBoth: want,
    mcuSeen: mcu.seen, mcuTotal: mcu.total, mcuSeries: mcu.series,
    mcuAvengers: mcu.has(24428) ? 1 : 0,
    mcuSnap: mcu.has(299536) ? 1 : 0,
    mcuEndgame: mcu.has(299534) ? 1 : 0,
    mcuSpider: mcu.has(634649) ? 1 : 0,

    year,
    n: diario.length,
    nYear: dated.filter(e => new Date(e.addedAt).getFullYear() === year).length,
    monthsThisYear,
    oscar: watchedCount(),
    oscarTotal: MOVIES.length,
    oscarDecades, allDecades,
    g,
    genresDistinct: Object.keys(g).length,
    octHorror: Math.max(0, ...Object.values(octHorror)),
    cinema: diario.filter(e => e.where === 'Cinema').length,
    casa: diario.filter(e => e.where === 'Casa').length,
    perfect: both.filter(e => e.notaPaulo === 10 && e.notaJulia === 10).length,
    same: both.filter(e => Math.abs(e.notaPaulo - e.notaJulia) < 0.05).length,
    clash: both.some(e => Math.abs(e.notaPaulo - e.notaJulia) >= 4) ? 1 : 0,
    bomb: diario.some(e => (e.notaPaulo != null && e.notaPaulo <= 3) || (e.notaJulia != null && e.notaJulia <= 3)) ? 1 : 0,
    reviews: diario.filter(e => (e.obs || '').trim().length >= 40).length,
    maxDay: Math.max(0, ...Object.values(perDay)),
    weekStreak: best,
    owl: dated.some(e => { const h = new Date(e.addedAt).getHours(); return h >= 0 && h < 5; }) ? 1 : 0,
    favs,
    list: watchlist.length,
    duo: duoHistory.length,
    duoMatch: duoHistory.filter(h => h.match).length,
  };
}

function achList(){
  const s = achStats();
  const A = (id, icon, title, desc, cur, goal, group) => ({ id, icon, title, desc, cur: Math.min(cur, goal), goal, group, done: cur >= goal });
  return [
    A('first', 'clapperboard', 'Primeira sessão', 'Registrar o primeiro filme no diário', s.n, 1, 'Diário'),
    A('n10', 'popcorn', 'Dezena', '10 filmes assistidos juntos', s.n, 10, 'Diário'),
    A('n25', 'popcorn', 'Pipoca de estimação', '25 filmes juntos', s.n, 25, 'Diário'),
    A('n50', 'trophy', 'Cinquentões', '50 filmes no diário', s.n, 50, 'Diário'),
    A('n100', 'trophy', 'Centenário', '100 filmes juntos', s.n, 100, 'Diário'),
    A('year50', 'calendar-heart', `50 em ${s.year}`, `50 filmes registrados em ${s.year}`, s.nYear, 50, 'Diário'),
    A('months', 'calendar-heart', 'Um por mês', `Ver filme em todos os 12 meses de ${s.year}`, s.monthsThisYear, 12, 'Diário'),
    A('streak4', 'flame', 'Sem pular semana', '4 semanas seguidas com filme', s.weekStreak, 4, 'Diário'),
    A('marathon', 'tv', 'Maratona', '3 filmes no mesmo dia', s.maxDay, 3, 'Diário'),
    A('owl', 'eye', 'Corujas', 'Registrar um filme de madrugada', s.owl, 1, 'Diário'),

    A('osc10', 'trophy', 'Tapete vermelho', '10 vencedores do Oscar', s.oscar, 10, 'Oscar'),
    A('oscHalf', 'trophy', 'Meio caminho da estatueta', `Metade dos ${s.oscarTotal} vencedores desde 1970`, s.oscar, Math.ceil(s.oscarTotal / 2), 'Oscar'),
    A('oscAll', 'trophy', 'Todos os vencedores', `Os ${s.oscarTotal} vencedores desde 1970`, s.oscar, s.oscarTotal, 'Oscar'),
    A('oscDec', 'clock', 'Viajantes do tempo', 'Um vencedor de cada década', s.oscarDecades, s.allDecades, 'Oscar'),

    A('october', 'ghost', 'Outubro do medo', '10 terrores num mesmo outubro', s.octHorror, 10, 'Gêneros'),
    A('horror25', 'ghost', 'Coração de aço', '25 filmes de terror', s.g.terror || 0, 25, 'Gêneros'),
    A('comedy15', 'laugh', 'Crise de riso', '15 comédias', s.g.comedia || 0, 15, 'Gêneros'),
    A('romance10', 'heart', 'Água com açúcar', '10 romances', s.g.romance || 0, 10, 'Gêneros'),
    A('anim10', 'palette', 'Desenho animado', '10 animações', s.g.animacao || 0, 10, 'Gêneros'),
    A('scifi10', 'rocket', 'Pra lá do espaço', '10 de ficção científica', s.g.ficcao || 0, 10, 'Gêneros'),
    A('variety', 'compass', 'Cardápio variado', '10 gêneros diferentes', s.genresDistinct, 10, 'Gêneros'),

    A('cinema10', 'clapperboard', 'Fila do cinema', '10 filmes no cinema', s.cinema, 10, 'Onde'),
    A('casa25', 'sofa', 'Sofá oficial', '25 filmes em casa', s.casa, 25, 'Onde'),

    A('perfect', 'star', 'Nota máxima', 'Um filme com 10 dos dois', s.perfect, 1, 'Notas'),
    A('perfect5', 'star', 'Clássicos do casal', '5 filmes com 10 dos dois', s.perfect, 5, 'Notas'),
    A('same10', 'scale', 'Mesma sintonia', '10 filmes com a mesma nota', s.same, 10, 'Notas'),
    A('clash', 'swords', 'Briga feia', 'Discordar por 4 pontos ou mais', s.clash, 1, 'Notas'),
    A('bomb', 'ban', 'Bomba!', 'Dar nota 3 ou menos pra um filme', s.bomb, 1, 'Notas'),
    A('reviews20', 'notebook-pen', 'Críticos de cinema', '20 resenhas escritas', s.reviews, 20, 'Notas'),

    A('favs', 'heart', 'Prateleira completa', 'Os 4 favoritos de cada um', s.favs, FAV_SLOTS * 2, 'Casal'),
    A('list20', 'list', 'Lista sem fim', '20 filmes no "Quero ver"', s.list, 20, 'Casal'),
    A('duo1', 'users', 'A dois', 'Terminar uma Sessão a dois', s.duo, 1, 'Casal'),
    A('duo5', 'users', 'Rotina de casal', '5 Sessões a dois', s.duo, 5, 'Casal'),
    A('duoMatch', 'sparkles', 'Deu match', 'Os dois votarem "sim" no mesmo filme', s.duoMatch, 1, 'Casal'),

    // ---------- novas ----------
    A('n200', 'book-open', 'Filmoteca', '200 filmes no diário', s.n, 200, 'Diário'),
    A('streak8', 'flame', 'Virou hábito', '8 semanas seguidas com filme', s.weekStreak, 8, 'Diário'),
    A('matine', 'clock', 'Sessão matinê', 'Registrar um filme antes do meio-dia', s.matine, 1, 'Diário'),
    A('weekend', 'sofa', 'Fim de semana de cinema', 'Filme no sábado e no domingo do mesmo fim de semana', s.weekendBoth, 1, 'Diário'),
    A('festival', 'popcorn', 'Festival particular', '5 filmes num mesmo fim de semana', s.weekendMax, 5, 'Diário'),

    A('osc25', 'trophy', 'Academia em casa', '25 vencedores do Oscar', s.oscar, 25, 'Oscar'),

    A('all15', 'compass', 'Todos os sabores', `Um filme de cada um dos ${MOVIE_GENRES.length} gêneros`, s.genresDistinct, MOVIE_GENRES.length, 'Gêneros'),
    A('combo', 'layout-grid', 'Combo completo', 'Um filme com 3 gêneros ou mais', s.combo, 1, 'Gêneros'),
    A('crime10', 'fingerprint', 'Detetives de sofá', '10 filmes de crime', s.g.crime || 0, 10, 'Gêneros'),
    A('suspense10', 'eye', 'Roendo as unhas', '10 suspenses', s.g.suspense || 0, 10, 'Gêneros'),
    A('doc5', 'camera', 'Curiosos', '5 documentários', s.g.documentario || 0, 5, 'Gêneros'),
    A('bio5', 'book-open', 'Baseado em fatos reais', '5 biografias', s.g.biografia || 0, 5, 'Gêneros'),
    A('musical3', 'music', 'Todo mundo canta', '3 musicais', s.g.musical || 0, 3, 'Gêneros'),
    A('war5', 'shield', 'Trincheira', '5 filmes de guerra', s.g.guerra || 0, 5, 'Gêneros'),
    A('fantasy10', 'wand-2', 'Terra média', '10 fantasias', s.g.fantasia || 0, 10, 'Gêneros'),
    A('drama20', 'drama', 'Lencinho do lado', '20 dramas', s.g.drama || 0, 20, 'Gêneros'),

    A('cinema25', 'clapperboard', 'Cartão fidelidade', '25 filmes no cinema', s.cinema, 25, 'Onde'),
    A('casa100', 'sofa', 'O sofá tem o formato de vocês', '100 filmes em casa', s.casa, 100, 'Onde'),

    A('meh', 'meh', 'Nem fede nem cheira', 'Os dois darem 5 pro mesmo filme', s.meh, 1, 'Notas'),
    A('hot3', 'trending', 'Maré boa', '3 filmes seguidos com média 8 ou mais', s.avgRun8, 3, 'Notas'),
    A('cold3', 'rotate-ccw', 'Maré de azar', '3 filmes seguidos com média abaixo de 5', s.avgRunLow, 3, 'Notas'),
    A('extremes', 'scale', 'Do céu ao inferno', 'Ter um 10 dos dois e um filme com média 3 ou menos', s.harshDay, 1, 'Notas'),

    A('old', 'clock', 'Filme da vovó', 'Ver um filme lançado antes de 1970', s.old, 1, 'Viagem no tempo'),
    A('fresh', 'sparkles', 'Saiu do forno', `Ver um filme lançado em ${s.year}`, s.fresh, 1, 'Viagem no tempo'),
    A('decades5', 'clock', 'Máquina do tempo', 'Filmes lançados em 5 décadas diferentes', s.relDecades, 5, 'Viagem no tempo'),
    A('sequel', 'rotate-ccw', 'Continua…', 'Ver uma continuação (2, 3, Vol., Parte…)', s.sequel, 1, 'Viagem no tempo'),
    A('oneword', 'pencil', 'Curto e grosso', '5 filmes com nome de uma palavra só', s.oneWord, 5, 'Viagem no tempo'),
    A('longtitle', 'notebook-pen', 'Respira fundo', 'Um filme com nome de 40 letras ou mais', s.longTitle, 1, 'Viagem no tempo'),

    A('valentine', 'heart', 'Dia dos Namorados', 'Registrar um filme no dia 12 de junho', s.valentine, 1, 'Datas'),
    A('christmas', 'sparkles', 'Noite feliz', 'Filme na véspera ou no dia de Natal', s.christmas, 1, 'Datas'),
    A('newyear', 'calendar-heart', 'Ano novo, filme novo', 'Registrar um filme no dia 1º de janeiro', s.newYear, 1, 'Datas'),
    A('fri13', 'ghost', 'Sexta-feira 13', 'Um terror numa sexta-feira 13', s.fri13, 1, 'Datas'),

    A('wantBoth', 'flame', 'Os dois querem', 'Um filme no "Quero ver" com o fogo dos dois', s.wantBoth, 1, 'Casal'),
    A('list50', 'list', 'A lista só cresce', '50 filmes no "Quero ver"', s.list, 50, 'Casal'),
    A('duo10', 'users', 'Casal decidido', '10 Sessões a dois', s.duo, 10, 'Casal'),
    A('duoMatch5', 'sparkles', 'Almas gêmeas', '5 matches na Sessão a dois', s.duoMatch, 5, 'Casal'),

    A('mcu1', 'shield', 'Começa a saga', 'Dar a primeira nota na linha do tempo da Marvel', s.mcuSeen, 1, 'Marvel'),
    A('mcuAvengers', 'shield', 'Vingadores, avante!', 'Ver Os Vingadores (2012)', s.mcuAvengers, 1, 'Marvel'),
    A('mcuSnap', 'sparkles', 'O estalo', 'Ver Vingadores: Guerra Infinita', s.mcuSnap, 1, 'Marvel'),
    A('mcuEndgame', 'heart', 'Eu te amo 3000', 'Ver Vingadores: Ultimato', s.mcuEndgame, 1, 'Marvel'),
    A('mcuSpider', 'eye', 'Multiverso aberto', 'Ver Homem-Aranha: Sem Volta Para Casa', s.mcuSpider, 1, 'Marvel'),
    A('mcuSeries', 'tv', 'Maratona no sofá', '10 temporadas de séries da Marvel', s.mcuSeries, 10, 'Marvel'),
    A('mcuHalf', 'shield', 'Meio multiverso', 'Metade da linha do tempo da Marvel', s.mcuSeen, Math.ceil(s.mcuTotal / 2), 'Marvel'),
    A('mcuAll', 'trophy', 'Universo completo', `Os ${s.mcuTotal} da linha do tempo da Marvel`, s.mcuSeen, s.mcuTotal, 'Marvel'),
  ];
}

let achShowAll = localStorage.getItem(ACH_OPEN_KEY) === '1';
function renderAchievements(){
  const root = document.getElementById('achRoot');
  if(!root) return;
  const list = achList();
  const done = list.filter(a => a.done);
  const pct = Math.round(done.length / list.length * 100);
  // a mais perto de sair (maior %)
  const next = list.filter(a => !a.done).sort((a, b) => (b.cur / b.goal) - (a.cur / a.goal))[0];
  // Fechado: só as 4 últimas conquistadas. Aberto: todas.
  const dates = achDates();
  const idx = id => list.findIndex(a => a.id === id);
  const recent = done.slice().sort((a, b) => ((dates[b.id] || 0) - (dates[a.id] || 0)) || (idx(b.id) - idx(a.id)));
  const ordered = recent.concat(list.filter(a => !a.done).sort((a, b) => (b.cur / b.goal) - (a.cur / a.goal)));
  const visible = achShowAll ? ordered : recent.slice(0, 4);
  root.innerHTML = `
    <div class="ach-summary">
      <div class="ach-ring" style="--p:${pct}">
        <svg viewBox="0 0 100 100"><circle class="t" cx="50" cy="50" r="42"/><circle class="f" cx="50" cy="50" r="42" pathLength="100"/></svg>
        <strong>${done.length}<small>/${list.length}</small></strong>
      </div>
      <div class="ach-sum-txt">
        <span>Desbloqueadas</span>
        ${next ? `<div class="ach-next">
          <span class="ach-next-lbl">Mais perto</span>
          <b>${escapeHtml(next.title)}</b>
          <div class="ach-bar"><i style="width:${(next.cur / next.goal * 100).toFixed(1)}%"></i></div>
          <span class="ach-next-n">${formatNum(next.cur)} de ${formatNum(next.goal)} · ${escapeHtml(next.desc)}</span>
        </div>` : '<b>Vocês fizeram tudo!</b>'}
      </div>
    </div>
    <div class="ach-grid">${visible.map((a, i) => `
      <div class="ach${a.done ? ' done' : ''}" style="--i:${i}" title="${escapeHtml(a.desc)}">
        <div class="ach-medal" style="--p:${(a.cur / a.goal * 100).toFixed(1)}">${iconHtml(a.icon)}</div>
        <div class="ach-txt">
          <b>${escapeHtml(a.title)}</b>
          <span>${escapeHtml(a.desc)}</span>
          ${a.done ? '' : `<em>${formatNum(a.cur)}/${formatNum(a.goal)}</em>`}
        </div>
      </div>`).join('')}
    </div>
    ${!achShowAll && !visible.length ? '<p class="profile-empty">A primeira conquista sai com o primeiro filme no diário.</p>' : ''}
    <button type="button" class="ach-more">${achShowAll ? 'Mostrar menos' : `Ver todas as ${list.length}`} ${iconHtml('chevron-down')}</button>`;
  root.classList.toggle('all', achShowAll);
}
document.getElementById('achRoot')?.addEventListener('click', (ev)=>{
  if(!ev.target.closest('.ach-more')) return;
  playClick();
  achShowAll = !achShowAll;
  try{ localStorage.setItem(ACH_OPEN_KEY, achShowAll ? '1' : '0'); }catch(e){}
  renderAchievements();
});

// Aviso de conquista nova (no máximo um por vez; várias viram "+2")
var achTimer = null, achReady = false;
function queueAchCheck(){
  clearTimeout(achTimer);
  achTimer = setTimeout(checkAchievements, 900);
}
// Quando cada conquista saiu (por aparelho), pra mostrar as mais recentes
const ACH_DATES_KEY = 'cinema-pj-ach-dates';
function achDates(){
  try{ return JSON.parse(localStorage.getItem(ACH_DATES_KEY) || '{}') || {}; }catch(e){ return {}; }
}
function stampAchDates(doneIds){
  const d = achDates();
  let changed = false;
  doneIds.forEach(id => { if(!(id in d)){ d[id] = Date.now(); changed = true; } });
  if(changed) try{ localStorage.setItem(ACH_DATES_KEY, JSON.stringify(d)); }catch(e){}
}
function checkAchievements(){
  if(!achReady) return;
  let seen = null;
  try{ seen = JSON.parse(localStorage.getItem(ACH_SEEN_KEY) || 'null'); }catch(e){ seen = null; }
  const done = achList().filter(a => a.done);
  if(!Array.isArray(seen)){
    // primeira vez neste aparelho: guarda o que já existe sem avisar
    // (sem data, ficam atrás das que saírem daqui pra frente)
    const d = achDates();
    done.forEach(a => { if(!(a.id in d)) d[a.id] = 0; });
    try{ localStorage.setItem(ACH_DATES_KEY, JSON.stringify(d)); }catch(e){}
    try{ localStorage.setItem(ACH_SEEN_KEY, JSON.stringify(done.map(a => a.id))); }catch(e){}
    if(activeTab === 'perfil') renderAchievements();
    return;
  }
  stampAchDates(done.map(a => a.id));
  if(activeTab === 'perfil') renderAchievements();
  const fresh = done.filter(a => !seen.includes(a.id));
  if(!fresh.length) return;
  try{ localStorage.setItem(ACH_SEEN_KEY, JSON.stringify(seen.concat(fresh.map(a => a.id)))); }catch(e){}
  showAchToast(fresh);
}
function showAchToast(fresh){
  if(document.documentElement.classList.contains('reveal-open')){
    setTimeout(()=> showAchToast(fresh), 1500);
    return;
  }
  let el = document.getElementById('achToast');
  if(!el){
    el = document.createElement('div');
    el.id = 'achToast';
    el.className = 'ach-toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
    el.addEventListener('click', ()=>{
      el.classList.remove('show');
      goToTab('perfil');
      setTimeout(()=> document.getElementById('usAch')?.scrollIntoView({ behavior:'smooth', block:'start' }), 450);
    });
  }
  const a = fresh[0];
  el.innerHTML = `
    <div class="ach-medal done-pop">${iconHtml(a.icon)}</div>
    <div class="ach-toast-txt"><span>Conquista desbloqueada${fresh.length > 1 ? ` <em>+${fresh.length - 1}</em>` : ''}</span><b>${escapeHtml(a.title)}</b></div>`;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  setTimeout(()=> burstConfetti(el.querySelector('.ach-medal'), ['#f2b84b', '#ffd68a', '#ffffff', '#9a97ff', '#7fd3ac']), 350);
  playChime();
  clearTimeout(el._t);
  el._t = setTimeout(()=> el.classList.remove('show'), 4600);
}
// Só começa a avisar depois que a nuvem teve tempo de chegar
setTimeout(()=>{ achReady = true; checkAchievements(); }, 4500);

/* =====================================================
   PREENCHIMENTO AUTOMÁTICO — o que estiver faltando nos filmes
   do Diário e do "Quero ver" (capa, sinopse curta, gêneros, ano)
   vem do TMDB. O que vocês colocaram à mão nunca é trocado: só
   campos vazios são preenchidos. Busca com nome incerto é pulada,
   pra não gravar o filme errado.
===================================================== */
const BACKFILL_KEY = 'cinema-pj-backfill';
let backfillTried = {};
try{ backfillTried = JSON.parse(localStorage.getItem(BACKFILL_KEY) || '{}') || {}; }catch(e){ backfillTried = {}; }
let backfillRunning = false;
const hasVal = v => Array.isArray(v) ? v.length > 0 : (v != null && String(v).trim() !== '');

function missingFields(e){
  const m = [];
  if(!hasVal(e.poster)) m.push('poster');
  if(!hasVal(e.overview)) m.push('overview');
  if(!entryGenres(e).length) m.push('genres');
  if(!hasVal(e.year)) m.push('year');
  if(!hasVal(e.tmdbId)) m.push('tmdbId');
  return m;
}
// Filmes completados por uma versão antiga da busca são conferidos de novo
// uma vez: se o filme casado estava errado, o que veio de lá é desfeito.
const RECHECK_KEY = 'cinema-pj-backfill-recheck3';
let backfillRechecked = {};
try{ backfillRechecked = JSON.parse(localStorage.getItem(RECHECK_KEY) || '{}') || {}; }catch(e){ backfillRechecked = {}; }
const needsRecheck = (kind, e) => (e.autoFilled || []).includes('tmdbId') && !backfillRechecked[kind + ':' + e.id];

async function backfillMissing(){
  if(backfillRunning || !tmdbEnabled()) return;
  backfillRunning = true;
  let changedLocal = false;
  try{
    const WEEK = 7 * 864e5;
    const jobs = [
      ...diario.map(e => ['diario', e]),
      ...watchlist.map(e => ['watchlist', e]),
    ].filter(([kind, e]) => e.title && e.media !== 'tv' && (needsRecheck(kind, e) ||
      (missingFields(e).length && !(Date.now() - (backfillTried[kind + ':' + e.id] || 0) < WEEK))));
    const worker = async ()=>{
      while(jobs.length){
        const [kind, e] = jobs.shift();
        const key = kind + ':' + e.id;
        const recheck = needsRecheck(kind, e);
        backfillTried[key] = Date.now();
        if(recheck) backfillRechecked[key] = 1;
        const list = kind === 'diario' ? diario : watchlist;
        const cur = list.find(x => x.id === e.id);
        if(!cur) continue;
        // Na reconferência, finge que o que foi preenchido sozinho não existe
        const auto = recheck ? (cur.autoFilled || []) : [];
        const base = { ...cur };
        auto.forEach(k => { base[k] = k === 'genres' ? [] : ''; });
        let info = null;
        try{ info = await getMovieInfo(lookupOf(base)); }catch(err){ continue; }
        const ok = info && info.found && info.source === 'tmdb' && (base.tmdbId || info.confident);
        const patch = {};
        auto.forEach(k => { patch[k] = base[k]; });
        const filled = [];
        const put = (k, v) => { patch[k] = v; filled.push(k); };
        if(ok){
          if(!hasVal(base.poster) && info.image) put('poster', info.image);
          if(!hasVal(base.overview) && info.extract){ const syn = shortSynopsis(info.extract); if(syn) put('overview', syn); }
          if(!entryGenres(base).length && info.genres && info.genres.length) put('genres', info.genres);
          if(!hasVal(base.year) && info.year) put('year', info.year);
          if(!hasVal(base.tmdbId) && info.tmdbId) put('tmdbId', info.tmdbId);
        }
        const same = (x, y) => JSON.stringify(x ?? '') === JSON.stringify(y ?? '');
        if(Object.keys(patch).every(k => same(patch[k], cur[k]))) continue;
        patch.autoFilled = recheck ? filled : [...new Set((cur.autoFilled || []).concat(filled))];
        Object.assign(cur, patch);
        if(cloudEnabled){
          updateDoc(doc(kind === 'diario' ? diarioColRef : watchlistColRef, cur.id), patch)
            .catch(err => logCloudError('Falha ao completar dados de um filme', err));
        }
        changedLocal = true;
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  } finally {
    backfillRunning = false;
    try{
      localStorage.setItem(BACKFILL_KEY, JSON.stringify(backfillTried));
      localStorage.setItem(RECHECK_KEY, JSON.stringify(backfillRechecked));
    }catch(e){}
    if(changedLocal){
      saveDiarioLocal();
      saveWatchlistLocal();
      renderDiario(); updateDiarioStats();
      renderWatchlist(); updateWatchlistStats();
    }
  }
}

/* =====================================================
   Inicialização
===================================================== */
renderGrid();
updateProgress();
renderDiario();
updateDiarioStats();
renderWatchlist();
updateWatchlistStats();
renderFavorites();
renderVetoUi();
refreshTmdbUi();
// Abre a última aba usada. Protegido: um erro de desenho numa aba nunca
// pode impedir a sincronização com a nuvem logo abaixo.
try{ setActiveTab(activeTab); }catch(err){ console.error('Falha ao abrir a aba inicial:', err); }
initCloudSync();

/* Atualização automática: o atalho na tela de início do iPhone guarda a
   página e não busca a versão nova sozinho. Toda vez que o app abre ou
   volta pra frente, ele confere (sem cache) qual versão está no ar; se
   for outra, recarrega num endereço novo, que obriga a buscar tudo de
   novo. Nunca recarrega com alguma janela aberta (filme, sorteio,
   votação): aí confere de novo na próxima vez. */
const APP_VERSION = new URL(import.meta.url).searchParams.get('v') || '';
const UPDATE_TRY_KEY = 'cinema-pj-update-try';
let lastUpdateCheck = 0;
async function checkForUpdate(){
  if(!APP_VERSION || !/^https?:$/.test(location.protocol)) return;
  if(Date.now() - lastUpdateCheck < 30000) return;
  lastUpdateCheck = Date.now();
  try{
    const url = new URL('index.html', location.href);
    url.search = '?check=' + Date.now();
    const res = await fetch(url.href, { cache: 'no-store' });
    if(!res.ok) return;
    const m = (await res.text()).match(/app\.js\?v=(\d+)/);
    if(!m || m[1] === APP_VERSION) return;
    let tried = null;
    try{ tried = sessionStorage.getItem(UPDATE_TRY_KEY); }catch(e){}
    if(tried === m[1]) return; // já tentou essa versão nesta abertura: não fica em laço
    const busy = document.querySelector('.modal-overlay.open') || document.documentElement.classList.contains('reveal-open') || (typeof duoOv !== 'undefined' && duoOv.open);
    if(busy){ lastUpdateCheck = 0; return; }
    try{ sessionStorage.setItem(UPDATE_TRY_KEY, m[1]); }catch(e){}
    const next = new URL(location.href);
    next.searchParams.set('u', m[1]);
    location.replace(next.href);
  }catch(e){ /* sem internet: segue com a versão que tem */ }
}
setTimeout(checkForUpdate, 1500);
document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState === 'visible') checkForUpdate(); });
window.addEventListener('pageshow', (e)=>{ if(e.persisted){ lastUpdateCheck = 0; checkForUpdate(); } });

// Folhas arrastáveis (registradas no fim: aqui todas as janelas já existem)
[
  [diarioModalOverlay, ()=> closeDiarioModal()],
  [watchlistModalOverlay, ()=> closeWatchlistModal()],
  [favModalOverlay, ()=> closeFavModal()],
  [settingsOverlay, ()=> closeSettings()],
  [memoryOverlay, ()=> closeMemory()],
].forEach(([ov, close]) => { if(ov) enableSheetDrag(ov, ()=> dismissSheet(ov, close)); });
enableSheetDrag(movieViewOverlay, ()=>{
  if(flyEnabled()) closeMovieView();
  else dismissSheet(movieViewOverlay, ()=> closeMovieView(true));
});
