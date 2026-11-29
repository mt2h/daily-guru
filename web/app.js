'use strict';

const app = document.querySelector('#app');
const connectionStatus = document.querySelector('#connection-status');
const messageBox = document.querySelector('#message');
const liveRegion = document.querySelector('#live-region');
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

const model = {
  view: 'home',
  teaching: null,
  advice: null,
  practice: null,
  recentBreaks: [],
  breakLoading: false,
  story: null,
  recentStories: [],
  storyLoading: false,
  guides: {},
  currentPath: null,
  guideLoading: false,
  dayText: '',
  recognition: null,
  listening: false,
  toastTimer: null,
  voiceURI: localStorage.getItem('dg-voice') || '',
  // Browsers block speech synthesis until the user interacts with the page.
  // We track that gesture and remember any reading that was blocked so we can
  // play it the moment the user clicks or presses a key.
  userInteracted: false,
  pendingSpeech: null
};

// Unlock audio/voice on the first user gesture, then flush any pending reading.
function registerUserGesture() {
  if (model.userInteracted) return;
  model.userInteracted = true;
  if (model.pendingSpeech) {
    const text = model.pendingSpeech;
    model.pendingSpeech = null;
    hideSpeechHint();
    speakText(text);
  }
}
['pointerdown', 'keydown', 'touchstart'].forEach((eventName) => {
  window.addEventListener(eventName, registerUserGesture, { once: false });
});

initialize();

async function initialize() {
  setupVoicePicker();
  try {
    const health = await api('/api/health');
    updateConnection(health.acp);
    renderHome();
  } catch (error) {
    renderError(error.message, initialize);
    updateConnection('stopped');
  }
}

function renderLoading(text) {
  app.innerHTML = `
    <section class="loading-card" aria-label="Cargando">
      <span class="spinner"></span>
      <p>${escapeHtml(text)}</p>
    </section>`;
}

function renderError(message, retry, backToHome) {
  app.innerHTML = `
    <section class="panel completion">
      <div>
        <div class="completion-mark">!</div>
        <p class="eyebrow">Algo interrumpió la calma</p>
        <h2>No pudimos preparar tu momento</h2>
        <p class="lead">${escapeHtml(message)}</p>
        <button class="btn btn-primary" id="retry-load" type="button">Intentar de nuevo</button>
        ${backToHome ? '<button class="btn btn-ghost" id="error-home" type="button">← Volver</button>' : ''}
      </div>
    </section>`;
  document.querySelector('#retry-load').addEventListener('click', retry);
  if (backToHome) document.querySelector('#error-home').addEventListener('click', renderHome);
  focusApp();
}

// --- Home: the user chooses what to do; nothing is requested before that ---

function renderHome() {
  stopRecognition();
  model.view = 'home';
  app.innerHTML = `
    <section class="home" aria-labelledby="home-title">
      <div class="home-intro">
        <p class="eyebrow">Daily Guru</p>
        <h1 id="home-title">¿Qué necesitas ahora?</h1>
        <p class="muted">Elige una opción. El guru la prepara solo cuando tú lo pides.</p>
      </div>
      <div class="home-cards">
        <button class="panel home-card" id="choose-teaching" type="button">
          <span class="home-card-glow" aria-hidden="true"></span>
          <img class="home-card-icon" src="/icon-teaching.svg" alt="" width="132" height="132">
          <span class="home-card-title">Enseñanza del día</span>
          <span class="home-card-text">Una idea de sabiduría para llevar contigo hoy.</span>
          <span class="home-card-cta">Abrir <span class="home-card-arrow" aria-hidden="true">→</span></span>
        </button>
        <button class="panel home-card" id="choose-break" type="button">
          <span class="home-card-glow" aria-hidden="true"></span>
          <img class="home-card-icon" src="/icon-break.svg" alt="" width="132" height="132">
          <span class="home-card-title">Pausa consciente</span>
          <span class="home-card-text">Detente unos minutos: medita, respira o estírate.</span>
          <span class="home-card-cta">Empezar <span class="home-card-arrow" aria-hidden="true">→</span></span>
        </button>
        <button class="panel home-card" id="choose-story" type="button">
          <span class="home-card-glow" aria-hidden="true"></span>
          <img class="home-card-icon" src="/icon-story.svg" alt="" width="132" height="132">
          <span class="home-card-title">Cuentos con enseñanza</span>
          <span class="home-card-text">Una historia de la tradición y la lección que guarda.</span>
          <span class="home-card-cta">Leer <span class="home-card-arrow" aria-hidden="true">→</span></span>
        </button>
        <button class="panel home-card" id="choose-path" type="button">
          <span class="home-card-glow" aria-hidden="true"></span>
          <img class="home-card-icon" src="/icon-path.svg" alt="" width="132" height="132">
          <span class="home-card-title">Camino a la iluminación</span>
          <span class="home-card-text">El paso a paso del budismo y del Kriya Yoga.</span>
          <span class="home-card-cta">Recorrer <span class="home-card-arrow" aria-hidden="true">→</span></span>
        </button>
      </div>
    </section>`;
  document.querySelector('#choose-teaching').addEventListener('click', showTeaching);
  document.querySelector('#choose-break').addEventListener('click', showBreak);
  document.querySelector('#choose-story').addEventListener('click', showStory);
  document.querySelector('#choose-path').addEventListener('click', showPathChooser);
  focusApp();
}

function backButtonHtml() {
  return '<button class="btn btn-ghost back-btn" id="back-home" type="button">← Volver</button>';
}

function bindBackButton() {
  document.querySelector('#back-home').addEventListener('click', () => {
    saveDayText();
    renderHome();
  });
}

function saveDayText() {
  const textarea = document.querySelector('#day-input');
  if (textarea) model.dayText = textarea.value;
}

async function showTeaching() {
  model.view = 'teaching';
  if (model.teaching) {
    renderTeachingView();
    return;
  }
  renderLoading('El guru está preparando tu enseñanza del día…');
  try {
    const result = await api('/api/teaching', { method: 'POST', body: {} });
    model.teaching = result.teaching;
    updateConnection('ready');
    if (model.view === 'teaching') renderTeachingView();
  } catch (error) {
    renderError(error.message, showTeaching, true);
  }
}

async function showBreak() {
  model.view = 'break';
  renderBreakView();
  if (!model.practice) await requestBreak();
}

const TRADITION_THEMES = [
  [/budd|budis/i, 'buddhism'],
  [/hindu/i, 'hinduism'],
  [/tao|lao|dao/i, 'taoism']
];

function traditionTheme(tradition) {
  const match = TRADITION_THEMES.find(([pattern]) => pattern.test(String(tradition || '')));
  return match ? match[1] : 'buddhism';
}

// Day card ("tell the guru about your day") and advice slot, shown only on
// the teaching screen.
function dayCardHtml() {
  return `
      <article class="panel day-card">
        <p class="eyebrow">Cuéntale a tu guru</p>
        <h2>¿Cómo estuvo tu día?</h2>
        <p class="muted">Habla con libertad. Cuando termines, el guru te dará un consejo.</p>
        <div class="answer-box">
          <label class="sr-only" for="day-input">Cómo estuvo tu día</label>
          <textarea id="day-input" maxlength="4000" placeholder="Pulsa el micrófono y cuéntame tu día…"></textarea>
          <div class="answer-toolbar">
            <button class="mic-button" id="mic-button" type="button" aria-label="Comenzar a hablar">MIC</button>
            <span class="speech-status" id="speech-status">${SpeechRecognition ? 'Pulsa MIC y habla; no te preocupes por los detalles.' : 'Dictado no disponible aquí; escribe cómo estuvo tu día.'}</span>
            <button class="btn btn-primary" id="send-day" type="button">Pedir consejo →</button>
          </div>
        </div>
      </article>

      <div id="advice-slot"></div>`;
}

function bindDayCard() {
  const micButton = document.querySelector('#mic-button');
  if (!SpeechRecognition) micButton.disabled = true;
  micButton.addEventListener('click', toggleRecognition);
  document.querySelector('#send-day').addEventListener('click', askAdvice);
  const textarea = document.querySelector('#day-input');
  textarea.value = model.dayText;
  textarea.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') askAdvice();
  });
  if (model.advice) renderAdvice(model.advice, { scroll: false });
}

function renderTeachingView() {
  const teaching = model.teaching;
  app.innerHTML = `
    <section class="guru-layout">
      ${backButtonHtml()}
      <article class="panel teaching-card" data-tradition="${traditionTheme(teaching.tradition)}">
        <div class="teaching-head">
          <span class="meta-chip">${escapeHtml(teaching.tradition)}</span>
          <button class="btn btn-ghost listen-btn" id="hear-teaching" type="button">🔊 Escuchar</button>
        </div>
        <p class="eyebrow">Enseñanza del día</p>
        <h1 class="teaching-title">${escapeHtml(teaching.title)}</h1>
        <p class="teaching-text">${escapeHtml(teaching.teaching)}</p>
        ${teaching.reflection ? `<div class="reflection"><strong>Reflexión</strong><p>${escapeHtml(teaching.reflection)}</p></div>` : ''}
        ${teaching.source ? `<p class="source">${escapeHtml(teaching.source)}</p>` : ''}
      </article>
      ${dayCardHtml()}
    </section>`;

  bindBackButton();
  document.querySelector('#hear-teaching').addEventListener('click', () => speakText(teachingToSpeech(model.teaching)));
  bindDayCard();
  focusApp();
}

function renderBreakView() {
  app.innerHTML = `
    <section class="guru-layout">
      ${backButtonHtml()}
      <div id="practice-slot"></div>
    </section>`;

  bindBackButton();
  if (model.practice) renderPractice(model.practice);
  else renderBreakLoading();
  focusApp();
}

function renderBreakLoading() {
  const slot = document.querySelector('#practice-slot');
  if (!slot) return;
  slot.innerHTML = `
    <article class="panel practice-card practice-loading">
      <span class="spinner"></span>
      <p>El guru está preparando tu pausa consciente…</p>
    </article>`;
}

// Asks for a new conscious pause. Each call returns a different exercise; the
// titles of recent pauses are sent so the guru does not repeat them.
async function requestBreak() {
  if (model.breakLoading) return;
  model.breakLoading = true;
  setBreakButtonBusy(true);
  if (!model.practice) renderBreakLoading();
  try {
    const result = await api('/api/practice', { method: 'POST', body: { recent: model.recentBreaks } });
    model.practice = result.practice;
    model.recentBreaks = [...model.recentBreaks, result.practice.title].slice(-5);
    updateConnection('ready');
    if (model.view === 'break') renderPractice(model.practice);
  } catch (error) {
    if (model.view === 'break') {
      if (model.practice) {
        showError(error.message);
      } else {
        renderBreakError(error.message);
      }
    }
  } finally {
    model.breakLoading = false;
    setBreakButtonBusy(false);
  }
}

function renderBreakError(message) {
  const slot = document.querySelector('#practice-slot');
  if (!slot) return;
  slot.innerHTML = `
    <article class="panel practice-card">
      <p class="eyebrow">Pausa consciente</p>
      <p class="muted">${escapeHtml(message)}</p>
      <button class="btn btn-ghost listen-btn" id="retry-practice" type="button">Intentar de nuevo</button>
    </article>`;
  document.querySelector('#retry-practice').addEventListener('click', requestBreak);
}

function setBreakButtonBusy(busy) {
  const button = document.querySelector('#another-break');
  if (!button) return;
  button.disabled = busy;
  button.textContent = busy ? 'Preparando otra pausa…' : '↻ Otra pausa';
}

function renderPractice(practice) {
  const slot = document.querySelector('#practice-slot');
  if (!slot) return;
  slot.innerHTML = `
    <article class="panel practice-card" data-tradition="${escapeHtml(practice.traditionKey)}">
      <div class="teaching-head">
        <span class="meta-chip">${escapeHtml(kindLabel(practice.kind))} · ${escapeHtml(practice.tradition)} · ${escapeHtml(practice.durationMinutes)} min</span>
        <button class="btn btn-ghost listen-btn" id="hear-practice" type="button">🔊 Escuchar</button>
      </div>
      <p class="eyebrow">Pausa consciente</p>
      <h2 class="practice-title">${escapeHtml(practice.title)}</h2>
      ${practice.purpose ? `<p class="practice-purpose">${escapeHtml(practice.purpose)}</p>` : ''}
      <ol class="practice-steps">${practice.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol>
      ${practice.safetyNote ? `<p class="source">${escapeHtml(practice.safetyNote)}</p>` : ''}
      <div class="practice-actions">
        <button class="btn btn-primary" id="another-break" type="button">↻ Otra pausa</button>
      </div>
    </article>`;
  document.querySelector('#hear-practice').addEventListener('click', () => speakText(practiceToSpeech(model.practice)));
  document.querySelector('#another-break').addEventListener('click', requestBreak);
  setBreakButtonBusy(model.breakLoading);
}

// --- Stories with a lesson ---

async function showStory() {
  model.view = 'story';
  renderStoryView();
  if (!model.story) await requestStory();
}

function renderStoryView() {
  app.innerHTML = `
    <section class="guru-layout">
      ${backButtonHtml()}
      <div id="story-slot"></div>
    </section>`;
  bindBackButton();
  if (model.story) renderStory(model.story);
  else renderStoryLoading();
  focusApp();
}

function renderStoryLoading() {
  const slot = document.querySelector('#story-slot');
  if (!slot) return;
  slot.innerHTML = `
    <article class="panel practice-card practice-loading">
      <span class="spinner"></span>
      <p>El guru está recordando un cuento para ti…</p>
    </article>`;
}

// Asks for a new story. The titles of recent stories are sent so the guru
// does not repeat them.
async function requestStory() {
  if (model.storyLoading) return;
  model.storyLoading = true;
  setStoryButtonBusy(true);
  if (!model.story) renderStoryLoading();
  try {
    const result = await api('/api/story', { method: 'POST', body: { recent: model.recentStories } });
    model.story = result.story;
    model.recentStories = [...model.recentStories, result.story.title].slice(-5);
    updateConnection('ready');
    if (model.view === 'story') renderStory(model.story);
  } catch (error) {
    if (model.view === 'story') {
      if (model.story) showError(error.message);
      else renderSlotError('#story-slot', 'Cuento con enseñanza', error.message, requestStory);
    }
  } finally {
    model.storyLoading = false;
    setStoryButtonBusy(false);
  }
}

function renderSlotError(selector, eyebrow, message, retry) {
  const slot = document.querySelector(selector);
  if (!slot) return;
  slot.innerHTML = `
    <article class="panel practice-card">
      <p class="eyebrow">${escapeHtml(eyebrow)}</p>
      <p class="muted">${escapeHtml(message)}</p>
      <button class="btn btn-ghost listen-btn" id="retry-slot" type="button">Intentar de nuevo</button>
    </article>`;
  document.querySelector('#retry-slot').addEventListener('click', retry);
}

function setStoryButtonBusy(busy) {
  const button = document.querySelector('#another-story');
  if (!button) return;
  button.disabled = busy;
  button.textContent = busy ? 'Preparando otro cuento…' : '↻ Otro cuento';
}

function renderStory(story) {
  const slot = document.querySelector('#story-slot');
  if (!slot) return;
  slot.innerHTML = `
    <article class="panel teaching-card story-card" data-tradition="${escapeHtml(story.traditionKey)}">
      <div class="teaching-head">
        <span class="meta-chip">Cuento · ${escapeHtml(story.tradition)}</span>
        <button class="btn btn-ghost listen-btn" id="hear-story" type="button">🔊 Escuchar</button>
      </div>
      <p class="eyebrow">Cuento con enseñanza</p>
      <h2 class="teaching-title">${escapeHtml(story.title)}</h2>
      <div class="story-text">${story.story.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('')}</div>
      ${story.lesson ? `<div class="reflection"><strong>Enseñanza</strong><p>${escapeHtml(story.lesson)}</p></div>` : ''}
      ${story.reflection ? `<div class="reflection"><strong>Para llevar contigo</strong><p>${escapeHtml(story.reflection)}</p></div>` : ''}
      ${story.source ? `<p class="source">${escapeHtml(story.source)}</p>` : ''}
      <div class="practice-actions">
        <button class="btn btn-primary" id="another-story" type="button">↻ Otro cuento</button>
      </div>
    </article>`;
  document.querySelector('#hear-story').addEventListener('click', () => speakText(storyToSpeech(model.story)));
  document.querySelector('#another-story').addEventListener('click', requestStory);
  setStoryButtonBusy(model.storyLoading);
}

// --- Path to enlightenment ---

const PATH_OPTIONS = [
  { key: 'buddhism', title: 'Budismo', text: 'El Noble Óctuple Sendero: ética, concentración y sabiduría.' },
  { key: 'kriya', title: 'Kriya Yoga', text: 'De los fundamentos éticos a la meditación y el samadhi.' }
];

function showPathChooser() {
  model.view = 'path';
  app.innerHTML = `
    <section class="guru-layout">
      ${backButtonHtml()}
      <div class="home-intro">
        <p class="eyebrow">Camino a la iluminación</p>
        <h2 class="practice-title">¿Qué camino quieres recorrer?</h2>
        <p class="muted">El guru te explica el paso a paso, de los primeros pasos hasta el despertar.</p>
      </div>
      <div class="home-cards">
        ${PATH_OPTIONS.map((option) => `
        <button class="panel home-card path-choice" data-path="${option.key}" type="button">
          <span class="home-card-glow" aria-hidden="true"></span>
          <span class="home-card-title">${escapeHtml(option.title)}</span>
          <span class="home-card-text">${escapeHtml(option.text)}</span>
          <span class="home-card-cta">Ver el camino <span class="home-card-arrow" aria-hidden="true">→</span></span>
        </button>`).join('')}
      </div>
    </section>`;
  bindBackButton();
  document.querySelectorAll('.path-choice').forEach((button) => {
    button.addEventListener('click', () => showPath(button.dataset.path));
  });
  focusApp();
}

async function showPath(pathKey) {
  model.view = 'path';
  model.currentPath = pathKey;
  renderPathView();
  if (!model.guides[pathKey]) await requestGuide(pathKey);
}

function renderPathView() {
  app.innerHTML = `
    <section class="guru-layout">
      ${backButtonHtml()}
      <div id="path-slot"></div>
    </section>`;
  bindBackButton();
  const guide = model.guides[model.currentPath];
  if (guide) renderGuide(guide);
  else renderPathLoading();
  focusApp();
}

function renderPathLoading() {
  const slot = document.querySelector('#path-slot');
  if (!slot) return;
  slot.innerHTML = `
    <article class="panel practice-card practice-loading">
      <span class="spinner"></span>
      <p>El guru está trazando el camino… puede tardar un minuto.</p>
    </article>`;
}

async function requestGuide(pathKey) {
  if (model.guideLoading) return;
  model.guideLoading = true;
  try {
    const result = await api('/api/path', { method: 'POST', body: { path: pathKey } });
    model.guides[pathKey] = result.guide;
    updateConnection('ready');
    if (model.view === 'path' && model.currentPath === pathKey) renderGuide(result.guide);
  } catch (error) {
    if (model.view === 'path' && model.currentPath === pathKey) {
      renderSlotError('#path-slot', 'Camino a la iluminación', error.message, () => requestGuide(pathKey));
    }
  } finally {
    model.guideLoading = false;
  }
}

function renderGuide(guide) {
  const slot = document.querySelector('#path-slot');
  if (!slot) return;
  slot.innerHTML = `
    <article class="panel practice-card path-card">
      <div class="teaching-head">
        <span class="meta-chip">${escapeHtml(guide.path)} · ${escapeHtml(guide.stages.length)} etapas</span>
        <button class="btn btn-ghost listen-btn" id="hear-path" type="button">🔊 Escuchar</button>
      </div>
      <p class="eyebrow">Camino a la iluminación</p>
      <h2 class="practice-title">${escapeHtml(guide.title)}</h2>
      ${guide.intro ? `<p class="practice-purpose">${escapeHtml(guide.intro)}</p>` : ''}
      <ol class="path-stages">
        ${guide.stages.map((stage) => `
        <li class="path-stage">
          <h3>${escapeHtml(stage.title)}</h3>
          <p>${escapeHtml(stage.explanation)}</p>
          ${stage.practice.length ? `<ul class="path-practice">${stage.practice.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}
          ${stage.sign ? `<p class="path-sign"><strong>Señal:</strong> ${escapeHtml(stage.sign)}</p>` : ''}
        </li>`).join('')}
      </ol>
      ${guide.teacherNote ? `<div class="reflection"><strong>Un maestro y una comunidad</strong><p>${escapeHtml(guide.teacherNote)}</p></div>` : ''}
      ${guide.safetyNote ? `<p class="source">${escapeHtml(guide.safetyNote)}</p>` : ''}
      <div class="practice-actions">
        <button class="btn btn-ghost" id="change-path" type="button">Cambiar de camino</button>
      </div>
    </article>`;
  document.querySelector('#hear-path').addEventListener('click', () => speakText(guideToSpeech(model.guides[model.currentPath])));
  document.querySelector('#change-path').addEventListener('click', showPathChooser);
}

async function askAdvice() {
  stopRecognition();
  const textarea = document.querySelector('#day-input');
  const day = textarea.value.trim();
  if (!day) {
    showError('Cuéntame cómo estuvo tu día antes de pedir consejo.');
    textarea.focus();
    return;
  }

  setBusy(true, 'El guru está reflexionando sobre tu día…');
  try {
    const result = await api('/api/advice', { method: 'POST', body: { day } });
    model.advice = result.advice;
    renderAdvice(model.advice);
    speakText(adviceToSpeech(model.advice), { silent: true });
    announce('Tu guru te dio un consejo.');
  } catch (error) {
    showError(error.message);
  } finally {
    setBusy(false);
  }
}

function renderAdvice(advice, options) {
  const slot = document.querySelector('#advice-slot');
  slot.innerHTML = `
    <article class="panel advice-card">
      <div class="teaching-head">
        <span class="meta-chip">Consejo del guru</span>
        <button class="btn btn-ghost listen-btn" id="hear-advice" type="button">🔊 Escuchar</button>
      </div>
      ${advice.acknowledgement ? `<p class="advice-ack">${escapeHtml(advice.acknowledgement)}</p>` : ''}
      ${advice.wisdom ? `<p class="advice-wisdom">${escapeHtml(advice.wisdom)}</p>` : ''}
      ${advice.advice && advice.advice.length ? `<ul class="advice-list">${advice.advice.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}
      ${advice.closing ? `<p class="advice-closing">${escapeHtml(advice.closing)}</p>` : ''}
    </article>`;
  document.querySelector('#hear-advice').addEventListener('click', () => speakText(adviceToSpeech(model.advice)));
  if (!options || options.scroll !== false) slot.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// --- Speech recognition (voice input) ---

function toggleRecognition() {
  if (model.listening) stopRecognition();
  else startRecognition();
}

function startRecognition() {
  if (!SpeechRecognition) return;
  stopRecognition();

  const textarea = document.querySelector('#day-input');
  const baseText = textarea.value.trim();
  const recognition = new SpeechRecognition();
  recognition.lang = 'es-ES';
  recognition.continuous = true;
  recognition.interimResults = true;
  model.recognition = recognition;

  recognition.onstart = () => {
    model.listening = true;
    updateMicState('Escuchando… habla con calma');
  };

  recognition.onresult = (event) => {
    let finalText = '';
    let interimText = '';
    for (let index = 0; index < event.results.length; index += 1) {
      const text = event.results[index][0].transcript;
      if (event.results[index].isFinal) finalText += `${text} `;
      else interimText += text;
    }
    textarea.value = [baseText, finalText.trim(), interimText.trim()].filter(Boolean).join(' ');
  };

  recognition.onerror = (event) => {
    if (event.error !== 'aborted' && event.error !== 'no-speech') {
      showError(`No pudimos usar el micrófono: ${event.error}`);
    }
  };

  recognition.onend = () => {
    model.listening = false;
    model.recognition = null;
    updateMicState('Pulsa MIC para seguir hablando');
  };

  try {
    recognition.start();
  } catch (error) {
    showError('El reconocimiento de voz ya estaba activo. Intenta nuevamente.');
  }
}

function stopRecognition() {
  if (model.recognition) {
    const recognition = model.recognition;
    model.recognition = null;
    model.listening = false;
    try { recognition.stop(); } catch (error) { /* Already stopped. */ }
  }
  updateMicState(SpeechRecognition ? 'Pulsa MIC y habla; no te preocupes por los detalles.' : 'Dictado no disponible.');
}

function updateMicState(statusText) {
  const button = document.querySelector('#mic-button');
  const status = document.querySelector('#speech-status');
  if (button) {
    button.classList.toggle('listening', model.listening);
    button.textContent = model.listening ? 'STOP' : 'MIC';
    button.setAttribute('aria-label', model.listening ? 'Detener' : 'Comenzar a hablar');
  }
  if (status) status.textContent = statusText;
}

// --- Speech synthesis (reading aloud) ---

function teachingToSpeech(teaching) {
  if (!teaching) return '';
  return [teaching.title, teaching.teaching, teaching.reflection].filter(Boolean).join('. ');
}

const KIND_LABELS = {
  meditation: 'Meditación',
  breathing: 'Respiración',
  movement: 'Movimiento'
};

function kindLabel(kind) {
  return KIND_LABELS[kind] || KIND_LABELS.movement;
}

function practiceToSpeech(practice) {
  if (!practice) return '';
  const steps = (practice.steps || []).map((step, index) => `Paso ${index + 1}. ${step}`);
  return [
    `Pausa consciente. ${practice.title}`,
    practice.purpose,
    `Dura unos ${practice.durationMinutes} minutos`,
    ...steps,
    practice.safetyNote
  ].filter(Boolean).join('. ');
}

function storyToSpeech(story) {
  if (!story) return '';
  return [story.title, ...(story.story || []), story.lesson, story.reflection].filter(Boolean).join('. ');
}

function guideToSpeech(guide) {
  if (!guide) return '';
  const stages = (guide.stages || []).map((stage, index) => [
    `Etapa ${index + 1}. ${stage.title}`,
    stage.explanation,
    ...(stage.practice || []),
    stage.sign
  ].filter(Boolean).join('. '));
  return [guide.title, guide.intro, ...stages, guide.teacherNote, guide.safetyNote].filter(Boolean).join('. ');
}

function adviceToSpeech(advice) {
  if (!advice) return '';
  return [advice.acknowledgement, advice.wisdom, ...(advice.advice || []), advice.closing]
    .filter(Boolean)
    .join('. ');
}

// Splits text into chunks of at most `limit` characters, breaking at sentence
// ends first, then at commas, then at spaces.
function splitForSpeech(text, limit) {
  const max = limit || 180;
  const sentences = String(text).match(/[^.!?;:]+[.!?;:]*\s*/g) || [String(text)];
  const chunks = [];
  let current = '';
  const flush = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
  };
  sentences.forEach((sentence) => {
    if (sentence.length > max) {
      flush();
      let rest = sentence;
      while (rest.length > max) {
        let cut = Math.max(rest.lastIndexOf(',', max), rest.lastIndexOf(' ', max));
        if (cut < max / 2) cut = max;
        chunks.push(rest.slice(0, cut + 1).trim());
        rest = rest.slice(cut + 1);
      }
      current = rest;
      return;
    }
    if (current.length + sentence.length > max) flush();
    current += sentence;
  });
  flush();
  return chunks.filter(Boolean);
}

// Reads any text aloud using the browser's built-in speech synthesis
// (Web Speech API). On Linux, Brave/Chrome expose system voices through
// speech-dispatcher, which is configured here to use the natural-sounding
// Piper neural voice. This runs entirely in the browser — no server call.
function speakText(text, options) {
  const silent = Boolean(options && options.silent);
  if (!text) return;

  if (!window.speechSynthesis) {
    if (!silent) showError('Tu navegador no soporta lectura en voz alta.');
    return;
  }

  // Browsers refuse to speak before the first user interaction. If this is an
  // automatic reading and the user hasn't interacted yet, remember it and show
  // a gentle hint instead of failing silently.
  if (silent && !model.userInteracted) {
    model.pendingSpeech = text;
    showSpeechHint();
    return;
  }

  let spoken = false;
  const utter = (voices) => {
    if (spoken) return;
    spoken = true;
    window.speechSynthesis.cancel();
    const voice = pickCalmSpanishVoice(voices);
    // Natural, flowing delivery. Keep rate near normal so it never drags, and
    // pitch at 1.0 so good neural voices sound human rather than robotic.
    // Long texts (the whole path to enlightenment) are split into short
    // utterances: Chrome/Brave stop or stay silent on long ones, especially
    // with online voices.
    splitForSpeech(text).forEach((chunk) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      if (voice) utterance.voice = voice;
      // Follow the chosen voice's own locale (e.g. es-MX, es-US) so Latin
      // American voices keep their accent instead of being forced to es-ES.
      utterance.lang = (voice && voice.lang) || 'es-US';
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    });
  };

  // Voices load asynchronously in Chromium-based browsers (Brave, Chrome). On
  // Linux especially they can arrive well after page load, so we poll a few
  // times and also listen for `voiceschanged` instead of giving up after a
  // single short timeout. We only surface the "no voices" hint once every
  // retry has come back empty.
  const maxAttempts = 20; // ~5s total at 250ms each
  let attempts = 0;
  let settled = false;

  const trySpeak = () => {
    if (settled) return;
    const voices = window.speechSynthesis.getVoices();
    if (voices.length) {
      settled = true;
      window.speechSynthesis.removeEventListener('voiceschanged', trySpeak);
      utter(voices);
      return;
    }
    attempts += 1;
    if (attempts >= maxAttempts) {
      settled = true;
      window.speechSynthesis.removeEventListener('voiceschanged', trySpeak);
      if (!silent) {
        showError('Tu navegador no expone voces de síntesis. En Brave/Chrome en Linux lanza el navegador con el flag --enable-speech-dispatcher (o añádelo a ~/.config/brave-flags.conf) y reinícialo.');
      }
      return;
    }
    setTimeout(trySpeak, 250);
  };

  window.speechSynthesis.addEventListener('voiceschanged', trySpeak);
  trySpeak();
}

// Builds the voice dropdown so the user can pick the voice they like best.
// Browser TTS quality varies wildly, so letting the user choose is the most
// reliable fix for a bad default voice.
function setupVoicePicker() {
  const select = document.querySelector('#voice-select');
  if (!select || !window.speechSynthesis) {
    if (select) select.style.display = 'none';
    return;
  }

  const fill = () => populateVoiceList(select);
  fill();
  window.speechSynthesis.addEventListener('voiceschanged', fill);

  select.addEventListener('change', () => {
    model.voiceURI = select.value;
    if (model.voiceURI) localStorage.setItem('dg-voice', model.voiceURI);
    else localStorage.removeItem('dg-voice');
    // Preview the chosen voice right away.
    speakText('Hola. Soy tu guru. Que tu día esté lleno de calma.');
  });
}

function populateVoiceList(select) {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return;

  const latinLocale = /^es[-_](us|mx|419|ar|co|cl|pe|ve|gt|ec|bo|cr|do|hn|ni|pa|py|pr|sv|uy)/i;
  const maleNames = /(álvaro|alvaro|jorge|diego|carlos|enrique|gonzalo|pablo|dar[ií]o|yago|liam|miguel|\bmale\b|hombre)/i;
  const femaleNames = /(elvira|dalia|sabina|paloma|m[oó]nica|paulina|helena|laura|luc[ií]a|female|mujer)/i;

  // Human-friendly region label so the user can tell Latin American voices
  // apart from the European (Spain) ones.
  const regionLabel = (lang) => {
    const code = String(lang || '').toLowerCase();
    if (/^es[-_]es/.test(code)) return 'España';
    if (/^es[-_]mx/.test(code)) return 'México';
    if (/^es[-_]us/.test(code)) return 'Latino (EE. UU.)';
    if (/^es[-_]419/.test(code)) return 'Latinoamérica';
    if (/^es[-_]ar/.test(code)) return 'Argentina';
    if (/^es[-_]co/.test(code)) return 'Colombia';
    if (/^es[-_]cl/.test(code)) return 'Chile';
    if (/^es[-_]pe/.test(code)) return 'Perú';
    if (/^es[-_]ve/.test(code)) return 'Venezuela';
    if (latinLocale.test(code)) return 'Latino';
    if (/^es/.test(code)) return 'Español';
    return lang || 'Otro';
  };

  // Guess gender from the voice name so the user can pick a female voice.
  const genderTag = (name) => {
    if (femaleNames.test(name)) return ' ♀';
    if (maleNames.test(name)) return ' ♂';
    return '';
  };

  // Show every Spanish voice first (there can be many), then all remaining
  // voices so the user has the widest possible choice.
  const spanish = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('es'));
  const others = voices.filter((v) => !(v.lang && v.lang.toLowerCase().startsWith('es')));

  // Rank nicer voices toward the top: natural/online and female first.
  const rank = (voice) => {
    const name = voice.name || '';
    let value = 0;
    if (voice.localService === false) value += 100;
    if (/google/i.test(name)) value += 55;
    if (/microsoft.*(natural|online)/i.test(name)) value += 50;
    if (femaleNames.test(name)) value += 20;
    if (maleNames.test(name)) value -= 10;
    if (/espeak|compact|eloquence|pico|festival/i.test(name)) value -= 50;
    return value;
  };
  const orderedSpanish = spanish.slice().sort((a, b) => rank(b) - rank(a));
  const orderedOthers = others.slice().sort((a, b) => rank(b) - rank(a));

  const current = model.voiceURI;
  const addOption = (voice) => {
    const option = document.createElement('option');
    option.value = voice.voiceURI;
    const quality = voice.localService === false ? ' ✦' : '';
    option.textContent = `${regionLabel(voice.lang)} · ${voice.name}${genderTag(voice.name)}${quality}`;
    if (voice.voiceURI === current) option.selected = true;
    select.appendChild(option);
  };

  select.innerHTML = '<option value="">Voz automática</option>';
  orderedSpanish.forEach(addOption);
  if (orderedOthers.length) {
    const sep = document.createElement('option');
    sep.disabled = true;
    sep.textContent = '──────── Otros idiomas ────────';
    select.appendChild(sep);
    orderedOthers.forEach(addOption);
  }
}

function pickCalmSpanishVoice(voices) {
  // If the user explicitly chose a voice, always honor it.
  if (model.voiceURI) {
    const chosen = (voices || []).find((voice) => voice.voiceURI === model.voiceURI);
    if (chosen) return chosen;
  }
  const spanish = (voices || []).filter((voice) => voice.lang && voice.lang.toLowerCase().startsWith('es'));
  const pool = spanish.length ? spanish : (voices || []);
  if (!pool.length) return null;

  // Names that are typically male — we want a female voice by default, so we
  // push these down.
  const maleNames = /(álvaro|alvaro|jorge|diego|carlos|enrique|gonzalo|pablo|dar[ií]o|yago|liam|miguel|male)/i;
  // Names/markers that are typically female.
  const femaleNames = /(elvira|dalia|sabina|paloma|m[oó]nica|paulina|helena|laura|lucia|luc[ií]a|female|mujer)/i;

  // Low-quality engines that sound robotic — avoid these.
  const roboticPattern = /espeak|festival|pico|flite|mbrola|robo|compact|eloquence/i;

  const score = (voice) => {
    const name = voice.name || '';
    const lang = (voice.lang || '').toLowerCase();
    let value = 0;

    // Default behaviour mirrors the original: a Spain (es-ES) voice.
    if (/^es[-_]es/.test(lang)) value += 60;

    // Prefer female voices.
    if (femaleNames.test(name)) value += 40;
    if (maleNames.test(name)) value -= 40;

    // Google/online voices are the most natural (and female by default on
    // Chrome/Brave for es-ES), so rank them high.
    if (/google/i.test(name)) value += 50;
    if (/microsoft.*(natural|online)/i.test(name)) value += 45;

    // Cloud/neural voices are consistently the most human-sounding.
    if (voice.localService === false) value += 25;
    if (roboticPattern.test(name)) value -= 60;

    return value;
  };

  return pool.slice().sort((a, b) => score(b) - score(a))[0];
}

// --- UI helpers ---

// Shows a dismissible hint telling the user to interact so the guru can speak.
function showSpeechHint() {
  if (document.querySelector('#speech-hint')) return;
  const hint = document.createElement('button');
  hint.id = 'speech-hint';
  hint.type = 'button';
  hint.className = 'speech-hint';
  hint.innerHTML = '🔊 Toca para escuchar al guru';
  hint.addEventListener('click', registerUserGesture);
  document.body.appendChild(hint);
}

function hideSpeechHint() {
  const hint = document.querySelector('#speech-hint');
  if (hint) hint.remove();
}

function setBusy(busy, label) {
  const existing = document.querySelector('#busy-overlay');
  if (!busy) {
    if (existing) existing.remove();
    return;
  }
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'busy-overlay';
  overlay.className = 'busy-overlay';
  overlay.innerHTML = `
    <div class="busy-dialog" role="status" aria-live="polite">
      <span class="spinner"></span>
      <h3>${escapeHtml(label)}</h3>
      <p>Un momento de calma mientras el guru responde.</p>
    </div>`;
  document.body.appendChild(overlay);
}

async function api(url, options) {
  const request = options || {};
  const response = await fetch(url, {
    method: request.method || 'GET',
    headers: request.body ? { 'content-type': 'application/json' } : {},
    body: request.body ? JSON.stringify(request.body) : undefined
  });

  let payload;
  try {
    payload = await response.json();
  } catch (error) {
    throw new Error(`El servidor respondió con HTTP ${response.status}`);
  }

  if (!response.ok) throw new Error(payload.error || `Error HTTP ${response.status}`);
  return payload;
}

function updateConnection(status) {
  const label = connectionStatus.querySelector('span:last-child');
  connectionStatus.classList.toggle('offline', status === 'stopped');
  label.textContent = status === 'ready' ? 'Kiro conectado' : 'Local';
}

function showError(message) {
  clearTimeout(model.toastTimer);
  messageBox.textContent = message;
  messageBox.hidden = false;
  model.toastTimer = setTimeout(() => { messageBox.hidden = true; }, 7000);
  announce(message);
}

function announce(message) {
  liveRegion.textContent = '';
  setTimeout(() => { liveRegion.textContent = message; }, 20);
}

function focusApp() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
  app.focus({ preventScroll: true });
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
