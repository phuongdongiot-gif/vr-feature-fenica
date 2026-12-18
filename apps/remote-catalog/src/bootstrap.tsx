import { createRoot } from 'react-dom/client'

createRoot(document.getElementById('root')!).render(
  <div style={{ padding: 32, fontFamily: 'system-ui', color: '#e2e8f0', background: '#09121d', minHeight: '100vh' }}>
    <h1>remote_catalog (MF 2.0)</h1>
    <p>Exposed module: <code>./ModalHost</code></p>
    <p>Manifest: <a href="/mf-manifest.json" style={{ color: '#f7e1a0' }}>/mf-manifest.json</a></p>
  </div>
)
