/**
 * Registers the service worker (served from the site root) so every page works offline once visited.
 * `root` is the path from this page to the site root: './' on the landing page, '../' on a model page.
 */
export function registerServiceWorker(root: string): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || location.protocol === 'file:') return
  window.addEventListener('load', () => {
    const sw = new URL(`${root}sw.js`, document.baseURI)
    const scope = new URL(root, document.baseURI).pathname
    navigator.serviceWorker.register(sw.href, { scope }).catch(() => {})
  })
}
