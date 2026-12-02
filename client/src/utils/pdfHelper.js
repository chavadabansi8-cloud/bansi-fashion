export const blobToBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

export const savePdfBlob = async (pdfBlob, filename) => {
  if (!pdfBlob) return false;

  if (typeof window !== 'undefined' && window.AndroidPDF?.savePdf) {
    const base64 = await blobToBase64(pdfBlob);
    return Boolean(window.AndroidPDF.savePdf(base64, filename));
  }

  const url = URL.createObjectURL(pdfBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
};

export const sharePdfBlob = async ({ pdfBlob, filename, title, text, fallbackPhone = '' }) => {
  if (!pdfBlob) return false;

  // 1. Native Android APK WebView Bridge -> attaches real .pdf file directly to Worker's WhatsApp chat
  if (typeof window !== 'undefined' && window.AndroidPDF?.sharePdf) {
    const base64 = await blobToBase64(pdfBlob);
    const cleanPhone = String(fallbackPhone || '').replace(/\D/g, '');
    const shared = window.AndroidPDF.sharePdf(base64, filename, text || '', cleanPhone);
    if (shared) return true;
  }

  // 2. Web Share API with Files (Android Chrome / Safari)
  try {
    if (typeof navigator !== 'undefined' && navigator.canShare) {
      const pdfFile = new File([pdfBlob], filename, { type: 'application/pdf' });
      if (navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({
          title: title || filename,
          text: text || '',
          files: [pdfFile]
        });
        return true;
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') return false;
  }

  // 3. Desktop fallback: download .pdf + open WhatsApp
  await savePdfBlob(pdfBlob, filename);
  if (text) {
    const cleanPhone = String(fallbackPhone || '').replace(/\D/g, '');
    const encoded = encodeURIComponent(text);
    const waUrl = cleanPhone.length === 10
      ? `https://wa.me/91${cleanPhone}?text=${encoded}`
      : cleanPhone.length > 10
        ? `https://wa.me/${cleanPhone}?text=${encoded}`
        : `https://wa.me/?text=${encoded}`;
    window.open(waUrl, '_blank');
  }
  return true;
};
