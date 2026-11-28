export const isApkWebView = () => {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('apk') === '1') return true;
    if (params.get('web') === '1') return false;

    const isCapacitor = Boolean(window.Capacitor) || window.location.protocol === 'capacitor:';
    const isAndroidWv = /; wv\)/i.test(navigator.userAgent || '');
    return isCapacitor || isAndroidWv;
  } catch {
    return false;
  }
};
