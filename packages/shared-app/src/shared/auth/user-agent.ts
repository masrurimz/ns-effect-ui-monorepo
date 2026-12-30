import { DateTime } from "effect";
import * as Str from "effect/String";

export interface DeviceName {
  readonly browser: string;
  readonly operatingSystem: string;
}

const browserFor = (agent: string): string => {
  if (Str.includes(agent, "Edg/") || Str.includes(agent, "EdgiOS/")) {
    return "Edge";
  }

  if (Str.includes(agent, "OPR/") || Str.includes(agent, "Opera")) {
    return "Opera";
  }

  if (Str.includes(agent, "SamsungBrowser/")) {
    return "Samsung Internet";
  }

  if (Str.includes(agent, "FxiOS/") || Str.includes(agent, "Firefox/")) {
    return "Firefox";
  }

  if (Str.includes(agent, "CriOS/") || Str.includes(agent, "Chrome/")) {
    return "Chrome";
  }

  if (Str.includes(agent, "Safari/")) {
    return "Safari";
  }

  return "Browser";
};

const operatingSystemFor = (agent: string): string => {
  if (Str.includes(agent, "Windows NT")) {
    return "Windows";
  }

  if (Str.includes(agent, "CrOS")) {
    return "ChromeOS";
  }

  if (Str.includes(agent, "iPhone") || Str.includes(agent, "iPod")) {
    return "iPhone";
  }

  if (Str.includes(agent, "iPad")) {
    return "iPad";
  }

  if (Str.includes(agent, "Android")) {
    return "Android";
  }

  if (Str.includes(agent, "Mac OS X") || Str.includes(agent, "Macintosh")) {
    return "macOS";
  }

  if (Str.includes(agent, "Linux")) {
    return "Linux";
  }

  return "Unknown system";
};

export const parseUserAgent = (
  agent: string | null | undefined
): DeviceName => {
  if (agent === null || agent === undefined || Str.trim(agent) === "") {
    return { browser: "Unknown device", operatingSystem: "" };
  }

  return {
    browser: browserFor(agent),
    operatingSystem: operatingSystemFor(agent),
  };
};

export const deviceTitle = (agent: string | null | undefined): string => {
  const { browser, operatingSystem } = parseUserAgent(agent);

  return operatingSystem === "" ? browser : `${browser} on ${operatingSystem}`;
};

export const formatDeviceDate = (date: DateTime.Utc): string =>
  DateTime.formatUtc(date, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
