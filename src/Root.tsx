import { useEffect, useState } from 'react'
import App from './App.tsx'
import AdminPanel from './AdminPanel.tsx'
import Community from './Community.tsx'
import { parseRoute } from './games'

/** Hash router: simulator by default, plus #admin, #builds, #teams, #forum pages. */
export default function Root() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const onHash = () => setHash(location.hash)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const route = parseRoute(hash)
  if (route.page === 'admin') return <AdminPanel />
  if (route.page === 'sim') return <App />
  return <Community route={route} />
}
