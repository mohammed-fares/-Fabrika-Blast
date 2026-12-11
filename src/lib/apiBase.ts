export function getApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (typeof window !== 'undefined') {
    const wpApi = (window as unknown as { __FABRIKA_WP_API__?: string }).__FABRIKA_WP_API__;
    if (wpApi && normalized.startsWith('/api/')) {
      const base = wpApi.replace(/\/+$/, '');
      const sub = normalized.slice('/api'.length);
      return `${base}${sub}`;
    }
  }
  return normalized;
}

export function resolveAssetUrl(src: string): string {
  if (!src) return src;
  if (typeof window !== 'undefined') {
    const wpAssetBase = (window as unknown as { __FABRIKA_ASSET_BASE__?: string }).__FABRIKA_ASSET_BASE__;
    if (wpAssetBase && src.startsWith('/assets/')) {
      const base = wpAssetBase.replace(/\/+$/, '');
      return `${base}/${src.slice('/assets/'.length)}`;
    }
  }
  return src;
}
