const MAX_RECEIPT_SIZE_BYTES = 3 * 1024 * 1024; // 3 MB (keeps Base64 under Vercel's 4.5 MB limit)

/**
 * Validates and converts an uploaded image file to a base64 Data URL for submission.
 */
export function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPG, WEBP, GIF).'));
      return;
    }

    if (file.size > MAX_RECEIPT_SIZE_BYTES) {
      reject(new Error('Image size must be 3 MB or smaller.'));
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result;
      if (typeof result === 'string') {
        resolve(result);
      } else {
        reject(new Error('Failed to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}
