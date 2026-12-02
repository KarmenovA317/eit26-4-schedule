import { useCallback, useMemo, useState } from 'react'
import Sheet, { Section, Segmented } from './Sheet'
import { SpeakerIcon } from './icons'
import { useT } from '../lib/i18n'
import { usePersistentState } from '../lib/storage'
import {
  DEFAULT_PROGRESS,
  LEVEL_OPTIONS,
  WORD_BY_ID,
  buildDeck,
  canSpeak,
  exampleTranslation,
  makeQuestion,
  requeue,
  sanitizeProgress,
  scoreAnswer,
  speak,
  stopSpeaking,
  translation,
  withArticle,
  wordsOf,
} from '../lib/deutsch'

const ART_COLOR = { der: 'var(--c-lecture)', die: 'var(--c-danger)', das: 'var(--c-practice)' }

function Word({ w, size = 30, article = true }) {
  return (
    <span className="font-bold tracking-[-0.01em]" style={{ fontSize: size, lineHeight: 1.15 }}>
      {article && w.art && <span style={{ color: ART_COLOR[w.art] }}>{w.art} </span>}
      {w.de}
    </span>
  )
}

function Speak({ text, label, small }) {
  if (!canSpeak()) return null
  return (
    <button
      type="button"
      className={`icon-btn press ${small ? '!h-7 !w-7' : ''}`}
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation()
        speak(text)
      }}
    >
      <SpeakerIcon width={small ? 15 : 20} height={small ? 15 : 20} />
    </button>
  )
}

function Tags({ w, t }) {
  return (
    <div className="flex gap-1.5">
      <span className="chip" style={{ '--cc': 'var(--c-DEU)' }}>
        {w.level}
      </span>
      <span className="chip" style={{ '--cc': 'var(--c-other)' }}>
        {t(`de.${w.kind}`)}
      </span>
    </div>
  )
}

// ---------- flashcards ----------
function Flashcards({ level, learned, setP }) {
  const { t, lang } = useT()
  const [deck, setDeck] = useState(() => buildDeck(level, learned))
  const [pos, setPos] = useState(0)
  const [flipped, setFlipped] = useState(false)

  const restart = () => {
    setDeck(buildDeck(level, learned))
    setPos(0)
    setFlipped(false)
  }

  if (pos >= deck.length) {
    const total = wordsOf(level).length
    const known = wordsOf(level).filter((w) => learned.includes(w.id)).length
    return (
      <div className="card flex flex-col items-center px-6 py-10 text-center">
        <div className="text-[48px] leading-none">🎉</div>
        <div className="mt-3 text-[20px] font-bold">{t('de.deckDone')}</div>
        <div className="mt-1 text-[14px] text-label2">{t('de.deckDoneHint', known, total)}</div>
        <button className="primary-btn press mt-5 w-full" onClick={restart}>
          {t('de.restart')}
        </button>
      </div>
    )
  }

  const w = WORD_BY_ID.get(deck[pos])
  const know = () => {
    setP((p) => (p.learned.includes(w.id) ? p : { ...p, learned: [...p.learned, w.id] }))
    setFlipped(false)
    setPos(pos + 1)
  }
  const again = () => {
    setP((p) => ({ ...p, learned: p.learned.filter((id) => id !== w.id) }))
    setFlipped(false)
    setDeck(requeue(deck, pos))
  }
  const flip = () => setFlipped((f) => !f)

  return (
    <div>
      <div className="mb-2 flex items-center justify-between px-1 text-[13px] text-label2 tnum">
        <span>{t('de.cardOf', pos + 1, deck.length)}</span>
        {learned.includes(w.id) && <span style={{ color: 'var(--c-practice)' }}>✓ {t('de.know')}</span>}
      </div>
      {/* key: a new card mounts face-up instead of animating the previous card back */}
      <div
        key={w.id}
        className="flip"
        role="button"
        tabIndex={0}
        aria-pressed={flipped}
        aria-label={t('de.tapToFlip')}
        onClick={flip}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), flip())}
      >
        <div className={`flip-inner ${flipped ? 'is-flipped' : ''}`}>
          <div className="flip-face card" aria-hidden={flipped}>
            <div className="absolute top-3 left-3">
              <Tags w={w} t={t} />
            </div>
            <div className="absolute top-2.5 right-2.5">
              <Speak text={withArticle(w)} label={t('de.listen')} />
            </div>
            <Word w={w} />
            <div className="absolute bottom-3 text-[12.5px] text-label3">{t('de.tapToFlip')}</div>
          </div>
          <div className="flip-face flip-back card" aria-hidden={!flipped}>
            <div className="text-[13px] text-label2">
              <Word w={w} size={15} />
            </div>
            <div className="mt-1 text-[24px] leading-tight font-bold">{translation(w, lang)}</div>
            <div className="my-3 h-px w-16 bg-sep" />
            <div className="flex items-start gap-2 text-left">
              <p className="m-0 text-[15px] leading-snug italic">{w.ex}</p>
              <Speak text={w.ex} label={t('de.listen')} small />
            </div>
            <p className="m-0 mt-1 text-[13.5px] leading-snug text-label2">{exampleTranslation(w, lang)}</p>
          </div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="press h-12 rounded-xl border-0 bg-fill text-[16px] font-semibold" style={{ color: 'var(--c-lab)' }} onClick={again}>
          ↺ {t('de.again')}
        </button>
        <button className="primary-btn press !h-12" style={{ background: 'var(--c-practice)' }} onClick={know}>
          ✓ {t('de.know')}
        </button>
      </div>
    </div>
  )
}

// ---------- quiz ----------
function Quiz({ level, setP }) {
  const { t, lang } = useT()
  const [q, setQ] = useState(() => makeQuestion(level, lang))
  const [picked, setPicked] = useState(null)
  const w = q.word
  const answered = picked !== null
  const right = picked === q.answer

  const choose = (opt) => {
    if (answered) return
    setPicked(opt)
    setP((p) => scoreAnswer(p, opt === q.answer))
  }
  const next = () => {
    setQ(makeQuestion(level, lang, w.id))
    setPicked(null)
  }
  const optClass = (opt) => `quiz-opt press ${answered && opt === q.answer ? 'is-right' : ''} ${answered && opt === picked && !right ? 'is-wrong' : ''}`

  return (
    <div>
      <div className="card relative flex min-h-[150px] flex-col items-center justify-center px-5 pt-10 pb-5 text-center">
        <div className="absolute top-3 left-3">
          <Tags w={w} t={t} />
        </div>
        <div className="absolute top-2.5 right-2.5">
          <Speak text={q.kind === 'article' && !answered ? w.de : withArticle(w)} label={t('de.listen')} />
        </div>
        <div className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-label2">{q.kind === 'article' ? t('de.qArticle') : t('de.qTranslate')}</div>
        {q.kind === 'article' ? (
          <>
            <span className="text-[30px] font-bold leading-tight">
              {answered ? <span style={{ color: ART_COLOR[w.art] }}>{w.art} </span> : <span className="text-label3">___ </span>}
              {w.de}
            </span>
            <span className="mt-1 text-[14px] text-label2">{translation(w, lang)}</span>
          </>
        ) : (
          <Word w={w} />
        )}
      </div>

      {q.kind === 'article' ? (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {q.options.map((opt) => (
            <button key={opt} className={`${optClass(opt)} !text-[18px] !font-bold`} style={{ color: ART_COLOR[opt] }} disabled={answered} onClick={() => choose(opt)}>
              {opt}
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          {q.options.map((opt) => (
            <button key={opt} className={optClass(opt)} disabled={answered} onClick={() => choose(opt)}>
              {opt}
            </button>
          ))}
        </div>
      )}

      {answered && (
        <div className="mt-3">
          <div className="px-1 text-[15px] font-semibold" style={{ color: right ? 'var(--c-practice)' : 'var(--c-danger)' }} role="status">
            {right ? `✓ ${t('de.correct')}` : t('de.wrong', q.answer)}
          </div>
          <div className="mt-1 px-1 text-[14px] leading-snug">
            <span className="italic">{w.ex}</span>
            <span className="block text-label2">{exampleTranslation(w, lang)}</span>
          </div>
          <button className="primary-btn press mt-3 w-full" onClick={next}>
            {t('de.next')} →
          </button>
        </div>
      )}
    </div>
  )
}

// ---------- sheet ----------
export default function DeutschTrainer({ open, onClose }) {
  const { t, lang } = useT()
  const [p, setP] = usePersistentState('deutsch', DEFAULT_PROGRESS, sanitizeProgress)
  const close = useCallback(() => {
    stopSpeaking()
    onClose()
  }, [onClose])

  const words = wordsOf(p.level)
  const learnedSet = useMemo(() => new Set(p.learned), [p.learned])
  const learnedHere = words.filter((w) => learnedSet.has(w.id)).length
  const accuracy = p.answered ? Math.round((p.correct / p.answered) * 100) : null

  const reset = () => {
    if (!confirm(t('de.resetConfirm'))) return
    setP((x) => ({ ...DEFAULT_PROGRESS, level: x.level, mode: x.mode }))
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title={t('de.title')}
      z={60}
      right={
        <button className="press border-0 bg-transparent p-0 text-[17px] font-semibold text-accent" onClick={close}>
          {t('de.close')}
        </button>
      }
    >
      <div style={{ '--card': 'var(--tile)' }}>
      <Section title={t('de.level')}>
        <Segmented
          label={t('de.level')}
          value={p.level}
          onChange={(level) => setP((x) => ({ ...x, level }))}
          options={LEVEL_OPTIONS.map((l) => ({ value: l, label: l === 'all' ? t('settings.all') : l }))}
        />
        <div className="mt-3 flex items-center justify-between text-[13px] text-label2 tnum">
          <span>{t('de.progress', learnedHere, words.length)}</span>
          <span>{Math.round((learnedHere / words.length) * 100)}%</span>
        </div>
        <div className="progress mt-1.5" style={{ '--sc': 'var(--c-practice)' }}>
          <i style={{ width: `${(learnedHere / words.length) * 100}%`, transitionDuration: '.4s' }} />
        </div>
      </Section>

      <div className="mb-3 grid grid-cols-3 gap-2 tnum">
        <div className="stat">
          <div className="text-[20px] font-bold">🔥 {p.streak}</div>
          <div className="text-[12px] text-label2">{t('de.streak')}</div>
        </div>
        <div className="stat">
          <div className="text-[20px] font-bold">🏆 {p.best}</div>
          <div className="text-[12px] text-label2">{t('de.best')}</div>
        </div>
        <div className="stat">
          <div className="text-[20px] font-bold">{accuracy == null ? '—' : `${accuracy}%`}</div>
          <div className="text-[12px] text-label2">{t('de.accuracy')}</div>
        </div>
      </div>

      <div className="mb-3">
        <Segmented
          label={t('de.title')}
          value={p.mode}
          onChange={(mode) => setP((x) => ({ ...x, mode }))}
          options={[
            { value: 'cards', label: t('de.cards') },
            { value: 'quiz', label: t('de.quiz') },
          ]}
        />
      </div>

      {/* keys: a new level / language starts a fresh deck or question */}
      {p.mode === 'cards' ? <Flashcards key={p.level} level={p.level} learned={p.learned} setP={setP} /> : <Quiz key={`${p.level}-${lang}`} level={p.level} setP={setP} />}

      {!canSpeak() && <p className="mt-3 text-center text-[12.5px] text-label3">{t('de.noVoice')}</p>}

      <button className="press mt-6 mb-2 w-full rounded-xl border-0 bg-card py-3 text-[15px] text-[var(--c-danger)]" onClick={reset}>
        {t('de.reset')}
      </button>
      <p className="mb-2 px-4 text-center text-[12px] leading-snug text-label3">{t('de.footer')}</p>
      </div>
    </Sheet>
  )
}
