import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useGLTF } from '@react-three/drei';

interface ModelErrorBoundaryProps {
  children: ReactNode;
  modelUrl?: string | null;
  onBack?: () => void;
  backLabel?: string;
  variant?: 'light' | 'dark';
}

interface ModelErrorBoundaryState {
  hasError: boolean;
  retryCount: number;
}

export class ModelErrorBoundary extends Component<
  ModelErrorBoundaryProps,
  ModelErrorBoundaryState
> {
  state: ModelErrorBoundaryState = {
    hasError: false,
    retryCount: 0,
  };

  static getDerivedStateFromError(): Partial<ModelErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ModelErrorBoundary] Failed to render 3D model:', error, info);
  }

  private handleRetry = () => {
    if (this.props.modelUrl) {
      try {
        useGLTF.clear(this.props.modelUrl);
      } catch {
        // ignore cache clear errors
      }
    }
    this.setState((prev) => ({
      hasError: false,
      retryCount: prev.retryCount + 1,
    }));
  };

  render() {
    if (this.state.hasError) {
      const isDark = this.props.variant === 'dark';
      return (
        <div
          className={`w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3 ${
            isDark
              ? 'bg-black/75 text-white z-10'
              : 'min-h-[260px] lg:min-h-[420px] bg-[#f8f9fa] text-neutral-800 rounded-xl'
          }`}
        >
          <p className="text-sm font-semibold">3D model couldn&apos;t be loaded</p>
          <p className={`text-xs max-w-xs ${isDark ? 'text-white/70' : 'text-neutral-500'}`}>
            Please check your connection or try again in a moment.
          </p>
          <div className="flex items-center gap-2.5 mt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                isDark
                  ? 'bg-white text-neutral-900 hover:bg-neutral-200'
                  : 'bg-[#3D0324] text-white hover:bg-[#5A0A2B]'
              }`}
            >
              Retry
            </button>
            {this.props.onBack && (
              <button
                type="button"
                onClick={this.props.onBack}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold border transition-colors ${
                  isDark
                    ? 'border-white/30 text-white hover:bg-white/10'
                    : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                {this.props.backLabel || 'Back'}
              </button>
            )}
          </div>
        </div>
      );
    }

    return <div key={this.state.retryCount} className="w-full h-full contents">{this.props.children}</div>;
  }
}

export default ModelErrorBoundary;
