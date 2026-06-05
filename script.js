/*
  Ahorcado Mecánico - script.js
  - Vanilla JS implementation
  - Functions separated by responsibility
  - Uses LocalStorage for players, ranking and history
*/

// --- Configuration (words, attempts, scoring) ---
const CONFIG = {
  dificultades: {
    facil: { intentos: 10, base: 100, palabras: ["TUERCA","TORNILLO","LLANTA","ACEITE","FILTRO","BUJIA","GATO","MOTOR"] },
    media: { intentos: 10, base: 200, palabras: ["EMBRAGUE","RADIADOR","ALTERNADOR","DIFERENCIAL","CARBURADOR","INYECTOR","CIGUEÑAL","TRANSMISION"] },
    dificil: { intentos: 10, base: 300, palabras: ["SUSPENSION","TURBOCOMPRESOR","ELECTROVENTILADOR","SINCRONIZADOR","AMORTIGUADOR","TERMOSTATO","MULTIVALVULA","CATALIZADOR"] }
  },
  storageKeys: {
    players: 'ahorcado_players',
    ranking: 'ahorcado_ranking',
    history: 'ahorcado_history'
  },
  maxRanking: 10
};

// --- State ---
let state = {
  player: '',
  difficulty: 'facil',
  secretWord: '',
  revealedLetters: [],
  usedLetters: new Set(),
  attemptsLeft: 11,
  wrongCount: 0,
  maxAttempts: 11
};

// --- DOM refs ---
const $ = sel => document.querySelector(sel);
const refs = {
  welcome: $('#welcome-screen'),
  game: $('#game-screen'),
  final: $('#final-screen'),
  ranking: $('#ranking-screen'),
  playerNameInput: $('#player-name'),
  difficultySelect: $('#difficulty-select'),
  startBtn: $('#start-btn'),
  openRankingBtn: $('#open-ranking-btn'),
  displayPlayer: $('#display-player'),
  displayDifficulty: $('#display-difficulty'),
  attemptsLeft: $('#attempts-left'),
  wordArea: $('#word-area'),
  keyboard: $('#keyboard'),
  usedLetters: $('#used-letters'),
  hangmanSvg: $('#hangman-svg'),
  giveUpBtn: $('#give-up'),
  backWelcomeBtn: $('#back-welcome'),
  toRankingBtn: $('#to-ranking'),
  finalTitle: $('#final-title'),
  finalMessage: $('#final-message'),
  finalPlayer: $('#final-player'),
  finalWord: $('#final-word'),
  finalDifficulty: $('#final-difficulty'),
  finalAttemptsUsed: $('#final-attempts-used'),
  finalScore: $('#final-score'),
  playAgainBtn: $('#play-again'),
  finalToRankingBtn: $('#final-to-ranking'),
  finalBackBtn: $('#final-back'),
  rankingTableBody: document.querySelector('#ranking-table tbody'),
  rankingBackBtn: $('#ranking-back'),
  clearRankingBtn: $('#clear-ranking')
};

// --- Helpers for LocalStorage persistence ---
function readStorage(key){ try{ return JSON.parse(localStorage.getItem(key) || '[]') }catch(e){return []} }
function writeStorage(key, value){ localStorage.setItem(key, JSON.stringify(value)) }

// --- Save player to players list (persistent) ---
function savePlayer(name){
  const players = readStorage(CONFIG.storageKeys.players);
  if(!players.includes(name)){
    players.push(name);
    writeStorage(CONFIG.storageKeys.players, players);
  }
}

// --- Ranking management ---
function saveResultToRanking(entry){
  const ranking = readStorage(CONFIG.storageKeys.ranking);
  ranking.push(entry);
  ranking.sort((a,b) => b.puntaje - a.puntaje);
  const top = ranking.slice(0, CONFIG.maxRanking);
  writeStorage(CONFIG.storageKeys.ranking, top);
  // add to history as well
  const history = readStorage(CONFIG.storageKeys.history);
  history.unshift(entry);
  writeStorage(CONFIG.storageKeys.history, history);
}

// --- UI helpers ---
function showScreen(name){
  refs.welcome.classList.add('hidden');
  refs.game.classList.add('hidden');
  refs.final.classList.add('hidden');
  refs.ranking.classList.add('hidden');
  if(name === 'welcome') refs.welcome.classList.remove('hidden');
  if(name === 'game') refs.game.classList.remove('hidden');
  if(name === 'final') refs.final.classList.remove('hidden');
  if(name === 'ranking') refs.ranking.classList.remove('hidden');
}

// --- Hangman drawing parts (mechanical-themed lines/parts) ---
const HANGMAN_PARTS_SVG = [
  '<line x1="10" y1="200" x2="190" y2="200" stroke="#94a3b8" stroke-width="4" />',
  '<line x1="40" y1="200" x2="40" y2="20" stroke="#94a3b8" stroke-width="4" />',
  '<line x1="40" y1="20" x2="120" y2="20" stroke="#94a3b8" stroke-width="4" />',
  '<line x1="120" y1="20" x2="120" y2="48" stroke="#94a3b8" stroke-width="3" />',
  '<circle cx="120" cy="68" r="20" stroke="#F59E0B" stroke-width="3" fill="none" />',
  '<line x1="120" y1="88" x2="120" y2="140" stroke="#94a3b8" stroke-width="4" />',
  '<line x1="120" y1="100" x2="95" y2="120" stroke="#94a3b8" stroke-width="4" />',
  '<line x1="120" y1="100" x2="145" y2="120" stroke="#94a3b8" stroke-width="4" />',
  '<line x1="120" y1="140" x2="100" y2="180" stroke="#94a3b8" stroke-width="4" />',
  '<line x1="120" y1="140" x2="140" y2="180" stroke="#94a3b8" stroke-width="4" />',
  '<path d="M80 185 L140 185" stroke="#F59E0B" stroke-width="3" />'
];

function renderHangman(wrongCount){
  refs.hangmanSvg.innerHTML = '';
  const maxParts = HANGMAN_PARTS_SVG.length;
  for(let i=0;i<Math.min(wrongCount, maxParts);i++){
    refs.hangmanSvg.insertAdjacentHTML('beforeend', HANGMAN_PARTS_SVG[i]);
  }
}

// --- Word display ---
function renderWord(){
  refs.wordArea.innerHTML = '';
  state.revealedLetters.forEach(letter =>{
    const el = document.createElement('div');
    el.className = 'word-letter';
    el.textContent = letter === '_' ? '' : letter;
    refs.wordArea.appendChild(el);
  });
}

// --- Keyboard ---
function buildKeyboard(){
  refs.keyboard.innerHTML = '';
  const letters = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
  letters.split('').forEach(ch =>{
    const btn = document.createElement('button');
    btn.className = 'key';
    btn.textContent = ch;
    btn.addEventListener('click', () => handleLetter(ch));
    refs.keyboard.appendChild(btn);
  });
}

function updateUsedLetters(){
  refs.usedLetters.textContent = Array.from(state.usedLetters).join(', ') || '-';
}

function disableLetterInKeyboard(letter){
  const buttons = refs.keyboard.querySelectorAll('.key');
  buttons.forEach(b=>{ if(b.textContent === letter) b.classList.add('disabled'); });
}

// --- Game core logic ---
function newGame(playerName, difficulty){
  state.player = playerName.trim();
  state.difficulty = difficulty;
  const conf = CONFIG.dificultades[difficulty];
  state.maxAttempts = conf.intentos;
  state.attemptsLeft = conf.intentos;
  state.wrongCount = 0;
  state.usedLetters = new Set();
  // pick random word
  state.secretWord = conf.palabras[Math.floor(Math.random()*conf.palabras.length)];
  state.revealedLetters = state.secretWord.split('').map(ch => ch === ' ' ? ' ' : '_');

  // UI
  refs.displayPlayer.textContent = state.player;
  refs.displayDifficulty.textContent = difficulty;
  refs.attemptsLeft.textContent = state.attemptsLeft;
  renderHangman(state.wrongCount);
  renderWord();
  buildKeyboard();
  updateUsedLetters();
  showScreen('game');
}

function handleLetter(letter){
  if(state.usedLetters.has(letter)) return;
  state.usedLetters.add(letter);
  disableLetterInKeyboard(letter);
  updateUsedLetters();

  const positions = [];
  for(let i=0;i<state.secretWord.length;i++){
    if(state.secretWord[i] === letter) positions.push(i);
  }

  if(positions.length > 0){
    positions.forEach(pos => state.revealedLetters[pos] = letter);
    renderWord();
    checkVictory();
  } else {
    state.wrongCount += 1;
    state.attemptsLeft = state.maxAttempts - state.wrongCount;
    refs.attemptsLeft.textContent = state.attemptsLeft;
    renderHangman(state.wrongCount);
    checkDefeat();
  }
}

function checkVictory(){
  if(!state.revealedLetters.includes('_')){
    const attemptsUsed = state.maxAttempts - state.attemptsLeft;
    const base = CONFIG.dificultades[state.difficulty].base;
    const bonus = state.attemptsLeft * 20; // bonus per remaining attempts
    const puntaje = base + bonus;
    endGame(true, puntaje, attemptsUsed);
  }
}

function checkDefeat(){
  if(state.attemptsLeft <= 0){
    endGame(false, 0, state.maxAttempts);
  }
}

function endGame(victory, puntaje, attemptsUsed){
  // save player and result
  savePlayer(state.player);
  const entry = { nombre: state.player, puntaje, dificultad: state.difficulty, fecha: new Date().toISOString(), palabra: state.secretWord };
  if(victory) saveResultToRanking(entry);

  // populate final screen
  refs.finalTitle.textContent = victory ? pickRandom(["¡Excelente trabajo mecánico!","¡Motor reparado con éxito!","¡Diagnóstico completado!"]) : pickRandom(["El vehículo no pudo ser reparado.","Se agotaron los intentos.","Será necesario volver al taller."]);
  refs.finalMessage.textContent = victory ? 'Has ganado la partida.' : 'Has perdido la partida.';
  refs.finalPlayer.textContent = state.player;
  refs.finalWord.textContent = state.secretWord;
  refs.finalDifficulty.textContent = state.difficulty;
  refs.finalAttemptsUsed.textContent = attemptsUsed;
  refs.finalScore.textContent = puntaje;

  showScreen('final');
}

function pickRandom(arr){ return arr[Math.floor(Math.random()*arr.length)]; }

// --- UI events binding ---
function bindEvents(){
  refs.startBtn.addEventListener('click', ()=>{
    const name = refs.playerNameInput.value.trim();
    const difficulty = refs.difficultySelect.value;
    if(!name){ alert('Por favor ingrese su nombre.'); refs.playerNameInput.focus(); return; }
    newGame(name, difficulty);
  });

  refs.openRankingBtn.addEventListener('click', ()=>{ renderRanking(); showScreen('ranking'); });
  refs.toRankingBtn.addEventListener('click', ()=>{ renderRanking(); showScreen('ranking'); });
  refs.backWelcomeBtn.addEventListener('click', ()=> showScreen('welcome'));
  refs.giveUpBtn.addEventListener('click', ()=>{ if(confirm('¿Desea rendirse?')){ endGame(false, 0, state.maxAttempts - state.attemptsLeft); } });

  refs.playAgainBtn.addEventListener('click', ()=>{ showScreen('welcome'); });
  refs.finalToRankingBtn.addEventListener('click', ()=>{ renderRanking(); showScreen('ranking'); });
  refs.finalBackBtn.addEventListener('click', ()=> showScreen('welcome'));

  refs.rankingBackBtn.addEventListener('click', ()=> showScreen('welcome'));
  refs.clearRankingBtn.addEventListener('click', ()=>{ if(confirm('Limpiar ranking?')){ writeStorage(CONFIG.storageKeys.ranking, []); renderRanking(); } });
}

// --- Ranking rendering ---
function renderRanking(){
  const ranking = readStorage(CONFIG.storageKeys.ranking);
  const tbody = refs.rankingTableBody;
  tbody.innerHTML = '';
  if(ranking.length === 0){
    const tr = document.createElement('tr');
    const td = document.createElement('td'); td.colSpan = 4; td.textContent = 'No hay partidas registradas.'; tr.appendChild(td); tbody.appendChild(tr); return;
  }
  ranking.forEach(item =>{
    const tr = document.createElement('tr');
    const date = new Date(item.fecha).toLocaleString();
    const tdName = document.createElement('td'); tdName.textContent = item.nombre; tr.appendChild(tdName);
    const tdScore = document.createElement('td'); tdScore.textContent = item.puntaje; tr.appendChild(tdScore);
    const tdDiff = document.createElement('td'); tdDiff.textContent = item.dificultad; tr.appendChild(tdDiff);
    const tdDate = document.createElement('td'); tdDate.textContent = date; tr.appendChild(tdDate);
    tbody.appendChild(tr);
  });
}

// --- Initialization ---
function init(){
  bindEvents();
  showScreen('welcome');
  // preload hangman with 0 parts
  renderHangman(0);
}

// start
document.addEventListener('DOMContentLoaded', init);
