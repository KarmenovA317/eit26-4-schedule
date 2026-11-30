import { mergeSchedule } from './merge.js'

// ============================================================================
//  ADMIN PASSWORD — SHA-256 hash of the admin password (the password itself is
//  never stored). Default password: eit26admin
//  To change it: run   printf 'NEW_PASSWORD' | shasum -a 256
//  and paste the hex string below, then rebuild/deploy (npm run deploy).
// ============================================================================
export const ADMIN_PASSWORD_SHA256 = '3ee4b2ad1b8754a09e25f5c1af71d19cc49b2a7028ec086c35efc66d8a4d5933'

// GitHub repository that hosts the site. "Опубликовать для всех" writes the
// schedule to both branches: gh-pages (live site) and main (source of truth).
export const GITHUB = {
  owner: 'KarmenovA317',
  repo: 'eit26-4-schedule',
  targets: [
    { branch: 'gh-pages', path: 'data/schedule.json' },
    { branch: 'main', path: 'public/data/schedule.json' },
  ],
}

const SESSION_KEY = 'eit264.admin'
const TOKEN_KEY = 'eit264.ghToken'

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function checkPassword(pw) {
  return (await sha256(pw)) === ADMIN_PASSWORD_SHA256
}

// Session stores the hash it was opened with, so changing the password logs everyone out.
export const isAdminSession = () => localStorage.getItem(SESSION_KEY) === ADMIN_PASSWORD_SHA256
export const startAdminSession = () => localStorage.setItem(SESSION_KEY, ADMIN_PASSWORD_SHA256)
export const endAdminSession = () => localStorage.removeItem(SESSION_KEY)

export const getToken = () => localStorage.getItem(TOKEN_KEY) || ''
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t.trim()) : localStorage.removeItem(TOKEN_KEY))

function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

async function gh(path, token, init = {}) {
  const res = await fetch(`https://api.github.com/repos/${GITHUB.owner}/${GITHUB.repo}${path}`, {
    cache: 'no-store', // GitHub lets browsers cache reads for 60 s: a stale copy here would hide newer edits
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  })
  if (!res.ok) {
    let msg = `${res.status}`
    try {
      msg += ` ${(await res.json()).message}`
    } catch {
      /* ignore */
    }
    if (res.status === 401) msg = 'Токен недействителен или истёк (401)'
    if (res.status === 403 || res.status === 404) msg += ' — проверьте, что у токена есть доступ Contents: Read and write к этому репозиторию'
    if (res.status === 409) msg = 'Кто-то опубликовал изменения прямо сейчас. Нажмите «Опубликовать» ещё раз.'
    const err = new Error(msg)
    err.status = res.status
    throw err
  }
  return res.json()
}

/** Live schedule (gh-pages) with the file's sha. */
async function fetchRemote(token) {
  const t = GITHUB.targets[0]
  const file = await gh(`/contents/${t.path}?ref=${t.branch}`, token)
  // files over 1 MB come without content here
  const content = file.content || (await gh(`/git/blobs/${file.sha}`, token)).content
  const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(content.replace(/\n/g, '')), (c) => c.charCodeAt(0))))
  return { data, sha: file.sha }
}

/** Commit schedule JSON to every target branch via the GitHub Contents API. */
async function commitSchedule(data, token, liveSha, onStep) {
  const content = toBase64Utf8(`${JSON.stringify(data, null, 1)}\n`)
  const message = `Обновление расписания v${data.meta.version} (${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC)`
  for (const [i, t] of GITHUB.targets.entries()) {
    onStep(`${t.branch}: ${t.path}`)
    // live file: keep the sha we merged against, so GitHub rejects the write if it changed since
    let sha = i === 0 ? liveSha : undefined
    if (i > 0) {
      try {
        sha = (await gh(`/contents/${t.path}?ref=${t.branch}`, token)).sha
      } catch (e) {
        if (e.status !== 404) throw e
      }
    }
    await gh(`/contents/${t.path}`, token, {
      method: 'PUT',
      body: JSON.stringify({ message, content, branch: t.branch, ...(sha ? { sha } : {}) }),
    })
  }
}

/**
 * Publish the admin's draft on top of the CURRENT live schedule.
 * base = the published version the draft started from.
 * → { status: 'ok', data, merged } | { status: 'conflict', data, remote, conflicts } | { status: 'outdated' }
 * Nothing is written unless the status is 'ok'.
 */
export async function publishDraft({ base, draft, token, onStep = () => {} }) {
  const remote = await fetchRemote(token)
  const siteChanged = remote.data.meta?.updatedAt !== (base || draft).meta?.updatedAt
  // drafts saved by the previous app version have no base to merge from
  if (!base && siteChanged) return { status: 'outdated' }

  const { data, conflicts } = base ? mergeSchedule(base, draft, remote.data) : { data: draft, conflicts: [] }
  if (conflicts.length) return { status: 'conflict', data, remote: remote.data, conflicts }

  const next = {
    ...data,
    meta: {
      ...data.meta,
      version: Math.max(remote.data.meta?.version || 0, draft.meta?.version || 0) + 1,
      updatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    },
  }
  await commitSchedule(next, token, remote.sha, onStep)
  return { status: 'ok', data: next, merged: siteChanged }
}

export function downloadJson(data, name = 'schedule.json') {
  const blob = new Blob([`${JSON.stringify(data, null, 1)}\n`], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
