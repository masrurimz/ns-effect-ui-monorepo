interface NativeObserver {
  readonly isAlive: () => boolean;
  readonly addOnPreDrawListener: (
    listener: android.view.ViewTreeObserver.OnPreDrawListener
  ) => void;
  readonly removeOnPreDrawListener: (
    listener: android.view.ViewTreeObserver.OnPreDrawListener
  ) => void;
}

export interface NativeLayoutView {
  readonly getViewTreeObserver: () => NativeObserver;
  readonly isInLayout: () => boolean;
}

export const beforeNextDraw = (
  view: NativeLayoutView,
  run: () => void
): void => {
  const observer = view.getViewTreeObserver();

  const listener = new android.view.ViewTreeObserver.OnPreDrawListener({
    onPreDraw: () => {
      const current = observer.isAlive()
        ? observer
        : view.getViewTreeObserver();

      current.removeOnPreDrawListener(listener);
      run();

      return true;
    },
  });

  observer.addOnPreDrawListener(listener);
};
