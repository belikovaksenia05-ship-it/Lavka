import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, info: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info);
    this.setState({ info });
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            padding: 16,
            fontFamily:
              'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
            color: '#000',
            background: '#fff',
            minHeight: '100vh',
            overflow: 'auto',
            whiteSpace: 'pre-wrap',
            fontSize: 13,
            lineHeight: 1.4,
          }}
        >
          <h2 style={{ color: '#e64646', marginTop: 0 }}>
            Ошибка при отрисовке приложения
          </h2>
          <div>
            <strong>{String(this.state.error?.message || this.state.error)}</strong>
          </div>
          {this.state.error?.stack && (
            <pre
              style={{
                background: '#f3f3f3',
                padding: 8,
                borderRadius: 6,
                overflowX: 'auto',
              }}
            >
              {this.state.error.stack}
            </pre>
          )}
          {this.state.info?.componentStack && (
            <pre
              style={{
                background: '#f3f3f3',
                padding: 8,
                borderRadius: 6,
                overflowX: 'auto',
              }}
            >
              {this.state.info.componentStack}
            </pre>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}
