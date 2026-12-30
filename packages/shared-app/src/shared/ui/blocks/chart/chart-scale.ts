export const linearScale = (
  domainMin: number,
  domainMax: number,
  rangeMin: number,
  rangeMax: number
): ((value: number) => number) => {
  const domainSpan = domainMax - domainMin;

  if (domainSpan <= 0) {
    return () => rangeMin;
  }

  return (value: number) =>
    rangeMin + ((value - domainMin) / domainSpan) * (rangeMax - rangeMin);
};

export const niceTicks = (
  maxValue: number,
  count = 4,
  options: { readonly integer?: boolean } = {}
): readonly number[] => {
  if (!Number.isFinite(maxValue) || maxValue <= 0) {
    return [0, 1];
  }

  const rawStep = maxValue / Math.max(1, count);

  const magnitude = 10 ** Math.floor(Math.log10(rawStep));

  const normalized = rawStep / magnitude;

  let niceNormalized = 10;

  if (normalized <= 1) {
    niceNormalized = 1;
  } else if (normalized <= 2) {
    niceNormalized = 2;
  } else if (normalized <= 2.5) {
    niceNormalized = 2.5;
  } else if (normalized <= 5) {
    niceNormalized = 5;
  }

  const niceStep = niceNormalized * magnitude;

  let step = niceStep;

  if (options.integer === true && !Number.isInteger(niceStep)) {
    step =
      niceNormalized === 2.5 && magnitude >= 1
        ? 5 * magnitude
        : Math.max(1, Math.ceil(niceStep));
  }

  const tickCount = Math.ceil(maxValue / step);

  return Array.from({ length: tickCount + 1 }, (_, index) =>
    Number((index * step).toFixed(10))
  );
};

export interface BandScale {
  readonly bandwidth: number;
  readonly center: (index: number) => number;
  readonly position: (index: number) => number;
  readonly step: number;
}

export const bandScale = (
  count: number,
  width: number,
  padding = 0.2
): BandScale => {
  const safeCount = Math.max(1, count);

  const step = width / safeCount;

  const bandwidth = step * (1 - padding);

  const offset = (step - bandwidth) / 2;

  return {
    bandwidth,
    center: (index: number) => offset + index * step + bandwidth / 2,
    position: (index: number) => offset + index * step,
    step,
  };
};

export const tickLabel = (value: number): string => {
  const size = Math.abs(value);

  if (size >= 1_000_000_000) {
    return `${Number((value / 1_000_000_000).toFixed(2))}B`;
  }

  if (size >= 1_000_000) {
    return `${Number((value / 1_000_000).toFixed(2))}M`;
  }

  return size >= 1000 ? `${Number((value / 1000).toFixed(2))}K` : String(value);
};
