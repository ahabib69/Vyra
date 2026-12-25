import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import './friendly.css';

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('VYRA render error:', error, info);
  }

  render() {
    if (this.state.error) {
      return React.createElement('main', {
        style: {
          minHeight: '100vh', padding: '40px 24px', background: '#090a12',
          color: '#fff', fontFamily: 'system-ui, sans-serif'
        }
      },
        React.createElement('h1', null, 'VYRA could not start'),
        React.createElement('p', { style: { color: '#ff9b9b' } }, String(this.state.error?.message || this.state.error)),
        React.createElement('p', { style: { color: '#aaa' } }, 'Please share a screenshot of this message so the issue can be fixed.')
      );
    }
    return this.props.children;
  }
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    React.createElement(React.StrictMode, null,
      React.createElement(AppErrorBoundary, null, React.createElement(App))
    )
  );
} else {
  document.body.innerHTML = '<pre style="color:white;background:#090a12;padding:24px">VYRA startup error: #root element is missing from index.html</pre>';
}
