class StubClass {
  readonly stub = true;
}

export const Color = StubClass;

export const Frame = StubClass;

export const GridLayout = StubClass;

export const ImageSource = StubClass;

export const Page = StubClass;

export const Placeholder = StubClass;

export const Application = {
  getRootView: () => null,
  off: () => null,
  on: () => null,
  orientationChangedEvent: "orientationChanged",
  resumeEvent: "resume",
  run: () => null,
  suspendEvent: "suspend",
  systemAppearance: () => "light",
  systemAppearanceChangedEvent: "systemAppearanceChanged",
};

export const colorProperty = {};

export const CSSType = () => (cls: new () => object) => cls;

export const Dialogs = {
  action: () => Promise.resolve(null),
};

export const IOSHelper = {
  UILayoutViewController: {
    initWithOwner: () => null,
  },
};

export const knownFolders = {
  currentApp: () => ({ path: "" }),
};

export const Screen = {
  mainScreen: { heightDIPs: 844, widthDIPs: 390 },
};

export const Utils = {
  android: {
    enableEdgeToEdge: () => null,
    getCurrentActivity: () => null,
  },
  layout: {
    getDisplayDensity: () => 1,
    toDeviceIndependentPixels: (value: number) => value,
  },
  openUrl: () => null,
};
