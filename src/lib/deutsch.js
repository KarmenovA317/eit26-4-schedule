// German trainer: progress, decks, quiz questions and speech. No React here (tested in Node).
import { LEVELS, WORDS } from '../data/deutsch.js'

export const LEVEL_OPTIONS = ['all', ...LEVELS]
export const DEFAULT_PROGRESS = { level: 'A1', mode: 'cards', learned: [], streak: 0, best: 0, answered: 0, correct: 0 }

export const WORD_BY_ID = new Map(WORDS.map((w) => [w.id, w]))
const KNOWN_IDS = new Set(WORD_BY_ID.keys())
const count = (v) => (Number.isInteger(v) && v >= 0 ? v : 0)

/** Clean up whatever was stored (old versions, manual edits, corruption). */
export function sanitizeProgress(p) {
  const learned = Array.isArray(p?.learned) ? [...new Set(p.learned.filter((id) => KNOWN_IDS.has(id)))] : []
  const answered = count(p?.answered)
  const streak = count(p?.streak)
  return {
    level: LEVEL_OPTIONS.includes(p?.level) ? p.level : DEFAULT_PROGRESS.level,
    mode: p?.mode === 'quiz' ? 'quiz' : 'cards',
    learned,
    streak,
    best: Math.max(count(p?.best), streak),
    answered,
    correct: Math.min(count(p?.correct), answered),
  }
}

export const wordsOf = (level) => (level === 'all' ? WORDS : WORDS.filter((w) => w.level === level))

export function shuffle(arr, rnd = Math.random) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Flashcard deck: words not learned yet; when everything is learned — the whole level again. */
export function buildDeck(level, learned, rnd = Math.random) {
  const words = wordsOf(level)
  const known = new Set(learned)
  const fresh = words.filter((w) => !known.has(w.id))
  return shuffle(fresh.length ? fresh : words, rnd).map((w) => w.id)
}

/** "Again": put the card back a few places later so it comes up again soon. */
export function requeue(deck, pos, gap = 3) {
  const next = [...deck]
  const [id] = next.splice(pos, 1)
  next.splice(Math.min(next.length, pos + gap), 0, id)
  return next
}

export const translation = (w, lang) => (lang === 'en' ? w.en : w.ru)
export const exampleTranslation = (w, lang) => (lang === 'en' ? w.exEn : w.exRu)
export const withArticle = (w) => (w.art ? `${w.art} ${w.de}` : w.de)

/**
 * Quiz question for the level: 'article' (nouns only) or 'translate' (4 options in the app language).
 * `last` = previous word id, so the same word is not asked twice in a row.
 */
export function makeQuestion(level, lang, last = null, rnd = Math.random) {
  const words = wordsOf(level)
  const candidates = words.length > 1 ? words.filter((w) => w.id !== last) : words
  const word = candidates[Math.floor(rnd() * candidates.length)]
  if (word.art && rnd() < 0.45) {
    return { word, kind: 'article', options: ['der', 'die', 'das'], answer: word.art }
  }
  const answer = translation(word, lang)
  // distractors: same kind first (nouns with nouns, verbs with verbs), unique texts
  const seen = new Set([answer])
  const pick = (list) =>
    shuffle(list, rnd)
      .map((w) => translation(w, lang))
      .filter((t) => !seen.has(t) && seen.add(t))
  const sameKind = pick(words.filter((w) => w.kind === word.kind && w.id !== word.id))
  const others = pick(WORDS.filter((w) => w.id !== word.id))
  const distractors = [...sameKind, ...others].slice(0, 3)
  return { word, kind: 'translate', options: shuffle([answer, ...distractors], rnd), answer }
}

/** Progress after answering a quiz question. */
export function scoreAnswer(p, correct) {
  const streak = correct ? p.streak + 1 : 0
  return { ...p, streak, best: Math.max(p.best, streak), answered: p.answered + 1, correct: p.correct + (correct ? 1 : 0) }
}

// ---------- speech (built-in browser voice, no network) ----------
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function'

function germanVoice() {
  const voices = window.speechSynthesis.getVoices() || []
  return voices.find((v) => v.lang === 'de-DE') || voices.find((v) => /^de([-_]|$)/i.test(v.lang || '')) || null
}

export function speak(text) {
  if (!canSpeak() || !text) return false
  try {
    const synth = window.speechSynthesis
    synth.cancel()
    const u = new window.SpeechSynthesisUtterance(text)
    u.lang = 'de-DE'
    u.rate = 0.9
    const voice = germanVoice()
    if (voice) u.voice = voice
    synth.speak(u)
    return true
  } catch {
    return false
  }
}

export function stopSpeaking() {
  try {
    if (canSpeak()) window.speechSynthesis.cancel()
  } catch {
    /* ignore */
  }
}
