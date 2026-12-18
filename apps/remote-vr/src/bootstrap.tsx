import { createRoot } from 'react-dom/client'

createRoot(document.getElementById('root')!).render(
  <div style={{ padding: 32, fontFamily: 'system-ui', color: '#e2e8f0', background: '#09121d', minHeight: '100vh' }}>
    <h1>remote_vr (MF 2.0)</h1>
    <p>Exposed modules: <code>./Reality</code>, <code>./Virtual</code>, <code>./Apartment</code></p>
    <p>Manifest: <a href="/mf-manifest.json" style={{ color: '#f7e1a0' }}>/mf-manifest.json</a></p>
  </div>
)
