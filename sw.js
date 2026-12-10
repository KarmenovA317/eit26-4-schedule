// The site moved to https://karmenova317.github.io/schedule-aiu/.
// Browsers that still run the old app's service worker fetch this file on their next visit:
// it deletes the old app's caches, sends open pages to the new address and removes itself.
const TARGET = 'https://karmenova317.github.io/schedule-aiu/'

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => k.startsWith('eit26-4-')).map((k) => caches.delete(k)))
      await self.clients.claim()
      const pages = await self.clients.matchAll({ type: 'window' })
      await Promise.all(pages.map((c) => c.navigate(TARGET).catch(() => {})))
      await self.registration.unregister()
    })(),
  )
})
