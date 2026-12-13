import { useEffect, useState } from 'react'
import App from './App.tsx'
import AdminPanel from './AdminPanel.tsx'

/** Shows the admin panel at #admin, the simulator everywhere else. */
export default function Root() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const onHash = () => setHash(location.hash)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return hash === '#admin' ? <AdminPanel /> : <App />
}
