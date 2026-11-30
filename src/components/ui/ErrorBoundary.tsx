'use client';

import { Component, type ReactNode } from 'react';
import { Button } from './Button';
import { EmptyState } from './EmptyState';

/** Keeps a failure in one feature from blanking the whole page. */
export class ErrorBoundary extends Component<{ area: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <EmptyState title={`Something went wrong in ${this.props.area}`}>
        <p>Your saved games and analysis are safe.</p>
        <Button onClick={() => this.setState({ failed: false })}>Try again</Button>
      </EmptyState>
    );
  }
}
