import { Component } from 'react'

export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="page narrow">
        <div className="card error-card">
          <h1>Something went wrong</h1>
          <p>{this.state.error.message || 'Unexpected error.'}</p>
          <button className="btn primary" onClick={() => window.location.assign('/')}>
            Back to the dashboard
          </button>
        </div>
      </div>
    )
  }
}
