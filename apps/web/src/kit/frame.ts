const copyAttrs = (target: Element, source: Element): void => {
  for (const name of ["class", "data-os", "data-theme"] as const) {
    const value = source.getAttribute(name);

    if (target.getAttribute(name) !== value) {
      if (value === null) {
        target.removeAttribute(name);
      } else {
        target.setAttribute(name, value);
      }
    }
  }
};

const parentRoot = (): Element | null => {
  try {
    return globalThis.parent.document.documentElement;
  } catch {
    return null;
  }
};

/**
 * Copies `class` (the hue colour and the dark/system class), `data-os`
 * and `data-theme` from the parent document root onto this frame's
 * root, and follows later changes. Returns a stop function.
 */
export const syncFrameRootAttrs = (): (() => void) => {
  const source = parentRoot();

  if (source === null) {
    return () => {
      globalThis.document.title = document.title;
    };
  }

  copyAttrs(document.documentElement, source);

  const observer = new MutationObserver(() => {
    copyAttrs(document.documentElement, source);
  });

  observer.observe(source, {
    attributes: true,
    attributeFilter: ["class", "data-os", "data-theme"],
  });

  return () => {
    observer.disconnect();
  };
};
