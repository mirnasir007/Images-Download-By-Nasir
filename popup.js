document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('image-container');
  const downloadBtn = document.getElementById('download-btn');
  const formatSelect = document.getElementById('format-select');
  const selectAllCheckbox = document.getElementById('select-all');
  const minWidthInput = document.getElementById('min-width');
  const countDisplay = document.getElementById('count-display');

  let allImages = [];
  let selectedImages = new Set();

  // 1. Load Settings
  const savedFormat = localStorage.getItem('downloadFormat');
  if (savedFormat) {
    formatSelect.value = savedFormat;
  }

  formatSelect.addEventListener('change', (e) => {
    localStorage.setItem('downloadFormat', e.target.value);
  });

  // 2. Inject Script and Fetch Images
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0].id) return;

    chrome.scripting.executeScript({
      target: { tabId: tabs[0].id },
      files: ['content.js']
    }, () => {
      if (chrome.runtime.lastError) {
        container.innerHTML = `<p style="padding:10px; color:red;">Error: Cannot access page.</p>`;
        return;
      }

      chrome.tabs.sendMessage(tabs[0].id, { action: "extractImages" }, (response) => {
        if (chrome.runtime.lastError) {
          container.innerHTML = '<p style="padding:10px;">Please refresh the page and try again.</p>';
          return;
        }

        if (response && response.length > 0) {
          allImages = response;
          renderImages();
        } else {
          container.innerHTML = '<p style="padding:10px;">No images found.</p>';
          countDisplay.textContent = '(0 images)';
        }
      });
    });
  });

  // 3. Render Images
  function renderImages() {
    container.innerHTML = '';
    const minW = parseInt(minWidthInput.value) || 0;
    let visibleCount = 0;

    allImages.forEach((imgData, index) => {
      if (imgData.width >= minW || (imgData.width === 0 && minW === 0)) {
        visibleCount++;
        const div = document.createElement('div');
        div.className = 'img-box';
        
        // Structure for Image + Checkbox + Size Text
        const imgWrapper = document.createElement('div');
        imgWrapper.className = 'img-wrapper';

        const img = document.createElement('img');
        img.src = imgData.src;
        img.onerror = () => { div.style.display = 'none'; };
        
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.dataset.idx = index;
        
        if (selectedImages.has(imgData.src)) {
          checkbox.checked = true;
          div.classList.add('selected');
        }

        // Size Display Element
        const sizeSpan = document.createElement('div');
        sizeSpan.className = 'img-meta';
        sizeSpan.textContent = '...'; // Loading state

        // Fetch Size asynchronously
        fetchImageSize(imgData.src, sizeSpan);

        div.onclick = (e) => {
          if (e.target !== checkbox) {
            checkbox.checked = !checkbox.checked;
          }
          toggleSelection(imgData.src, checkbox.checked, div);
        };

        imgWrapper.appendChild(img);
        div.appendChild(checkbox);
        div.appendChild(imgWrapper);
        div.appendChild(sizeSpan);
        container.appendChild(div);
      }
    });
    countDisplay.textContent = `(${visibleCount} found)`;
  }

  // Helper to fetch file size
  function fetchImageSize(url, element) {
    if(url.startsWith('data:')) {
        element.textContent = 'Data URI';
        return;
    }
    
    fetch(url, { method: 'HEAD' })
      .then(res => {
        const size = res.headers.get('content-length');
        if (size) {
          element.textContent = formatBytes(size);
        } else {
          element.textContent = 'N/A';
        }
      })
      .catch(() => {
        element.textContent = '?';
      });
  }

  function formatBytes(bytes, decimals = 1) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  }

  function toggleSelection(src, isChecked, divElement) {
    if (isChecked) {
      selectedImages.add(src);
      divElement.classList.add('selected');
    } else {
      selectedImages.delete(src);
      divElement.classList.remove('selected');
    }
    updateDownloadButton();
  }

  function updateDownloadButton() {
    const count = selectedImages.size;
    downloadBtn.textContent = count > 0 ? `Download Selected (${count})` : 'Download Selected';
    downloadBtn.disabled = count === 0;
  }

  minWidthInput.addEventListener('input', renderImages);

  selectAllCheckbox.addEventListener('change', (e) => {
    const isChecked = e.target.checked;
    const inputs = container.querySelectorAll('input[type="checkbox"]');
    inputs.forEach(input => {
      // Only select visible ones
      if (input.closest('.img-box').style.display !== 'none') {
        input.checked = isChecked;
        const parent = input.closest('.img-box');
        const img = parent.querySelector('img');
        toggleSelection(img.src, isChecked, parent);
      }
    });
  });

  // 4. Download Handover to Background Script
  downloadBtn.addEventListener('click', () => {
    const format = formatSelect.value;
    const urls = Array.from(selectedImages);

    if (urls.length === 0) return;

    // Send message to background script to handle downloads
    // This allows the popup to be closed without stopping downloads
    chrome.runtime.sendMessage({
      action: "downloadImages",
      urls: urls,
      format: format
    });

    // Feedback to user
    downloadBtn.textContent = 'Started in Background!';
    downloadBtn.disabled = true;
    setTimeout(() => {
        window.close(); // Optional: close popup automatically
    }, 1000);
  });
});