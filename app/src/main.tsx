import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import React from 'react';

// Shows the error instead of a blank white page if any screen crashes.
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { err: any }> {
  state = { err: null as any };
  static getDerivedStateFromError(err: any) { return { err }; }
  componentDidCatch(err: any, info: any) { console.error('[screen error]', err, info?.componentStack); }
  render() {
    if (!this.state.err) return this.props.children;
    return (<div style={{ fontFamily: 'Arial', padding: 32, maxWidth: 720, margin: '40px auto' }}>
      <h2 style={{ color: '#530093' }}>This screen hit an error</h2>
      <p>Please send this message to support:</p>
      <pre style={{ background: '#FAF8FC', border: '1px solid #ECE4F3', padding: 12, whiteSpace: 'pre-wrap', fontSize: 12 }}>{String(this.state.err?.message || this.state.err)}</pre>
      <button onClick={() => { this.setState({ err: null }); location.href = '/'; }} style={{ background: '#530093', color: '#fff', border: 0, borderRadius: 8, padding: '8px 16px' }}>Go back to the dashboard</button>
    </div>);
  }
}
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </StrictMode>,
);
