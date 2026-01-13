// content.js
// Extracts all images (Shadow DOM, Meta Tags, CSS Backgrounds, etc.)

// 1. Global flag check to prevent re-injection
if (!window.hasImageDownloaderListener) {
  window.hasImageDownloaderListener = true;

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "extractImages") {
      const images = extractAllImages();
      sendResponse(images);
    }
    return true;
  });
}

function extractAllImages() {
  const imageMap = new Map();

  // 1. Helper: Search deeply within Shadow DOM
  function querySelectorAllDeep(selector, root = document) {
    let elements = [];
    try {
      elements.push(...root.querySelectorAll(selector));
    } catch (e) {}

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null, false);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.shadowRoot) {
        elements.push(...querySelectorAllDeep(selector, node.shadowRoot));
      }
    }
    return elements;
  }

  // 2. Helper: Validate URL and convert to absolute
  function relativeUrlToAbsolute(url) {
    if (!url || url.startsWith('data:')) return url;
    try {
      return new URL(url, window.location.href).href;
    } catch (e) {
      return null;
    }
  }

  // 3. Helper: Get the largest image from srcset
  function getBestSourceFromSrcset(srcset) {
    if (!srcset) return null;
    try {
      const sources = srcset.split(',').map(s => {
        const parts = s.trim().split(/\s+/);
        return {
          url: parts[0],
          size: parts[1] ? parseFloat(parts[1]) : 1
        };
      });
      sources.sort((a, b) => b.size - a.size);
      return sources[0]?.url;
    } catch (e) { return null; }
  }

  // 4. Helper: Extract URL from CSS string
  function extractURLFromStyle(style) {
    return style.replace(/^.*url\(["']?/, '').replace(/["']?\).*$/, '');
  }

  // --- Main Extraction Logic ---

  // A. Scan standard tags
  const elements = querySelectorAllDeep('img, image, a, [class], [style], source');

  elements.forEach(el => {
    let src = null;
    let width = el.naturalWidth || el.clientWidth || 0;
    let height = el.naturalHeight || el.clientHeight || 0;

    const tagName = el.tagName.toLowerCase();

    if (tagName === 'img') {
      src = getBestSourceFromSrcset(el.srcset) || el.src;
    } 
    else if (tagName === 'source') {
      src = getBestSourceFromSrcset(el.srcset);
    }
    else if (tagName === 'image') { // SVG
      src = el.getAttribute('xlink:href') || el.getAttribute('href');
    }
    else if (tagName === 'a') {
      if (/\.(jpg|jpeg|png|gif|webp|svg)$/i.test(el.href)) {
        src = el.href;
      }
    }
    else { // Check background images
      const bg = window.getComputedStyle(el).backgroundImage;
      if (bg && bg !== 'none') {
        const url = extractURLFromStyle(bg);
        if (url && url.startsWith('http')) {
          src = url;
        }
      }
    }

    if (src) {
      const absoluteSrc = relativeUrlToAbsolute(src);
      if (absoluteSrc && !imageMap.has(absoluteSrc)) {
        imageMap.set(absoluteSrc, { src: absoluteSrc, width, height });
      }
    }
  });

  // B. Scan Meta Tags
  const metaSelectors = [
    'meta[property="og:image"]',
    'meta[property="og:image:secure_url"]',
    'meta[name="twitter:image"]',
    'meta[itemprop="image"]'
  ];

  metaSelectors.forEach(sel => {
    document.querySelectorAll(sel).forEach(meta => {
      const content = meta.getAttribute('content');
      if (content) {
        const absoluteSrc = relativeUrlToAbsolute(content);
        if (absoluteSrc && !imageMap.has(absoluteSrc)) {
          // Assume high res for meta images
          imageMap.set(absoluteSrc, { src: absoluteSrc, width: 1000, height: 1000 });
        }
      }
    });
  });

  return Array.from(imageMap.values());
}