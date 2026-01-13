// background.js

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "downloadImages") {
    processDownloads(request.urls, request.format);
  }
});

async function processDownloads(urls, format) {
  const mimeType = `image/${format}`;
  const ext = format === 'jpeg' ? 'jpg' : format; // webp or png or jpg

  for (let i = 0; i < urls.length; i++) {
    try {
      await downloadImageAsFormat(urls[i], mimeType, ext, i);
    } catch (err) {
      console.error("Error processing image:", urls[i], err);
    }
  }
}

async function downloadImageAsFormat(url, mimeType, ext, index) {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    
    // Create an ImageBitmap from the blob
    const bitmap = await createImageBitmap(blob);

    // Create an OffscreenCanvas
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');

    // Handle white background for JPEG (transparency becomes black otherwise)
    if (mimeType === 'image/jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.drawImage(bitmap, 0, 0);

    // Convert canvas content to blob in desired format
    const convertedBlob = await canvas.convertToBlob({
      type: mimeType,
      quality: 1.0 // Max quality
    });

    // Convert Blob to Data URL to trigger download
    const reader = new FileReader();
    reader.onloadend = function() {
      const dataUrl = reader.result;
      
      chrome.downloads.download({
        url: dataUrl,
        filename: `image_downloader/img_${Date.now()}_${index}.${ext}`,
        saveAs: false
      });
    };
    reader.readAsDataURL(convertedBlob);

  } catch (e) {
    console.warn("Conversion failed, downloading original.", e);
    // Fallback: Download original if conversion fails
    chrome.downloads.download({
        url: url,
        filename: `image_downloader/original_${Date.now()}_${index}.jpg`, // generic extension
        saveAs: false
    });
  }
}