import { describe, expect, it } from 'vitest';
import { APP_ENTRY, contentSecurityPolicy, isAllowedRequest, secureWebPreferences } from '../electron/main/security';
import { appInfoSchema, validateAppInfoRequest } from '../electron/ipc/contracts';

describe('Segurança e contratos IPC', () => {
  it('configura sandbox e isolamento sem acesso Node no renderer', () => {
    expect(secureWebPreferences('/app/preload.cjs')).toEqual({
      preload: '/app/preload.cjs', contextIsolation: true, nodeIntegration: false,
      sandbox: true, webSecurity: true, allowRunningInsecureContent: false, webviewTag: false,
    });
  });
  it('permite somente recursos locais próprios em produção', () => {
    expect(isAllowedRequest(APP_ENTRY, false)).toBe(true);
    for (const url of ['https://example.com', 'file:///etc/passwd', 'javascript:alert(1)', 'inlote://other/index.html', 'inlote://user@app/index.html', 'http://127.0.0.1:5173/', 'invalid']) {
      expect(isAllowedRequest(url, false)).toBe(false);
    }
  });
  it('restringe desenvolvimento ao loopback e porta fixa', () => {
    expect(isAllowedRequest('http://127.0.0.1:5173/src/app/main.tsx', true)).toBe(true);
    expect(isAllowedRequest('ws://127.0.0.1:5173/', true)).toBe(true);
    for (const url of ['http://127.0.0.1:9999/', 'http://127.0.0.1.evil:5173/', 'https://example.com', 'http://user@127.0.0.1:5173/']) {
      expect(isAllowedRequest(url, true)).toBe(false);
    }
  });
  it('CSP de produção não autoriza código inline nem conexões', () => {
    const csp = contentSecurityPolicy(false);
    expect(csp).toContain("connect-src 'none'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("img-src 'self' data:");
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|https:|\*/);
    expect(contentSecurityPolicy(true)).toContain('ws://127.0.0.1:5173');
  });
  it('rejeita remetentes não confiáveis e qualquer argumento IPC', () => {
    expect(() => validateAppInfoRequest(true, [])).not.toThrow();
    expect(() => validateAppInfoRequest(false, [])).toThrow();
    expect(() => validateAppInfoRequest(true, [undefined])).toThrow();
    expect(() => validateAppInfoRequest(true, [{ path: '/etc/passwd' }])).toThrow();
  });
  it('valida a resposta e impede propriedades privilegiadas', () => {
    const info = { name: 'InLote', version: '0.1.0', platform: 'linux' };
    expect(appInfoSchema.parse(info)).toEqual(info);
    expect(appInfoSchema.safeParse({ ...info, ipcRenderer: {} }).success).toBe(false);
    expect(appInfoSchema.safeParse({ ...info, version: 'unknown' }).success).toBe(false);
  });
});
