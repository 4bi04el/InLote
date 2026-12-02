export const DEV_ORIGIN = 'http://127.0.0.1:5173';
export const APP_ORIGIN = 'inlote://app';
export const APP_ENTRY = `${APP_ORIGIN}/index.html`;

export function secureWebPreferences(preload: string) {
  return {
    preload, contextIsolation: true, nodeIntegration: false,
    sandbox: true, webSecurity: true, allowRunningInsecureContent: false,
    webviewTag: false,
  } as const;
}

export function isAllowedRequest(rawUrl: string, development: boolean): boolean {
  try {
    const url = new URL(rawUrl);
    if (development) {
      return (url.protocol === 'http:' || url.protocol === 'ws:') &&
        url.hostname === '127.0.0.1' && url.port === '5173' && !url.username && !url.password;
    }
    return url.protocol === 'inlote:' && url.hostname === 'app' && !url.port && !url.username && !url.password;
  } catch { return false; }
}

export function contentSecurityPolicy(development: boolean): string {
  return [
    "default-src 'none'", "script-src 'self'",
    development ? "style-src 'self' 'unsafe-inline'" : "style-src 'self'",
    "img-src 'self' data:", "font-src 'self'",
    development ? `connect-src ${DEV_ORIGIN} ws://127.0.0.1:5173` : "connect-src 'none'",
    "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-src 'none'", "frame-ancestors 'none'",
  ].join('; ');
}
