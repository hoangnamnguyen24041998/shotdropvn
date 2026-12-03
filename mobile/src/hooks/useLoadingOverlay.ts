import { useCallback, useReducer } from 'react';

export type LoadingOverlayIcon =
  | 'google'
  | 'default';

export interface LoadingOverlayState {
  visible: boolean;
  title: string;
  subtitle?: string;
  icon: LoadingOverlayIcon;
}

export type LoadingOverlayAction =
  | {
      type: 'SHOW';
      title: string;
      subtitle?: string;
      icon?: LoadingOverlayIcon;
    }
  | { type: 'HIDE' };

const INITIAL_LOADING_STATE: LoadingOverlayState = {
  visible: false,
  title: '',
  subtitle: undefined,
  icon: 'default',
};

function loadingOverlayReducer(
  state: LoadingOverlayState,
  action: LoadingOverlayAction
): LoadingOverlayState {
  switch (action.type) {
    case 'SHOW':
      return {
        visible: true,
        title: action.title,
        subtitle: action.subtitle,
        icon: action.icon ?? 'default',
      };
    case 'HIDE':
      return state.visible ? INITIAL_LOADING_STATE : state;
    default:
      return state;
  }
}

export type DispatchLoadingAction = (action: LoadingOverlayAction) => void;

/**
 * Centralized fullscreen loading dispatcher shared across all mobile screens and hooks.
 */
export function useLoadingOverlay() {
  const [loadingState, dispatchLoading] = useReducer(
    loadingOverlayReducer,
    INITIAL_LOADING_STATE
  );

  const showLoading = useCallback(
    (title: string, subtitle?: string, icon?: LoadingOverlayIcon) => {
      dispatchLoading({ type: 'SHOW', title, subtitle, icon });
    },
    []
  );

  const hideLoading = useCallback(() => {
    dispatchLoading({ type: 'HIDE' });
  }, []);

  return {
    loadingState,
    dispatchLoading,
    showLoading,
    hideLoading,
  };
}
