/**
 * ErrorBoundary.tsx
 * React error boundary component for graceful error handling
 */
import { Component, ReactNode, ErrorInfo } from 'react';
import { toast } from '@/shared/ui/toast';
import { captureError, posthog } from '@/shared/lib/analytics';
import { hideBootSplash } from '@/shared/lib/boot-splash';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[ErrorBoundary]', error, errorInfo);
    // A route that throws never reaches HideBootSplash; don't hide the error
    hideBootSplash();
    toast.error('Something went wrong. Please try again later.');
    posthog.capture('error_boundary_triggered', {
      error_message: error.message,
      error_name: error.name,
    });
    captureError('boundary', error, {
      component_stack: errorInfo.componentStack?.slice(0, 1500),
    });
  }

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="flex flex-col items-center justify-center p-6 border border-red-200 bg-red-50 text-red-800">
          <h2 className="text-lg font-semibold mb-2">Something went wrong</h2>
          <p className="text-sm mb-4">
            {this.state.error?.message || 'An unexpected error occurred'}
          </p>
          <button
            className="px-4 py-2 bg-red-600 text-white hover:bg-red-700 transition-colors"
            onClick={() => this.setState({ hasError: false, error: null })}
          >
            Try again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
