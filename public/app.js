const elements = {
  input: document.getElementById('playlistInput'),
  extractBtn: document.getElementById('extractBtn'),
  resultsArea: document.getElementById('resultsArea'),
  errorBanner: document.getElementById('errorBanner'),
  errorText: document.getElementById('errorText'),
  statTotal: document.getElementById('statTotal'),
  statFiltered: document.getElementById('statFiltered'),
  statPlaylistName: document.getElementById('statPlaylistName'),
  searchInput: document.getElementById('searchInput'),
  copyAllBtn: document.getElementById('copyAllBtn'),
  exportCsvBtn: document.getElementById('exportCsvBtn'),
  videoList: document.getElementById('videoList'),
  listFooter: document.getElementById('listFooter')
};

let allVideos = [];

// Events
elements.extractBtn.addEventListener('click', handleExtraction);
elements.searchInput.addEventListener('input', renderVideos);
elements.copyAllBtn.addEventListener('click', copyAllLinks);
elements.exportCsvBtn.addEventListener('click', exportCSV);
elements.input.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') handleExtraction();
});

function showError(msg) {
  elements.errorText.textContent = msg;
  elements.errorBanner.classList.remove('hidden');
}

function hideError() {
  elements.errorBanner.classList.add('hidden');
}

function setExtractingState(isExtracting) {
  if (isExtracting) {
    elements.extractBtn.disabled = true;
    elements.extractBtn.classList.add('loading');
    elements.extractBtn.innerHTML = '<span class="spinner"></span> Extraindo...';
    hideError();
    elements.resultsArea.classList.add('hidden');
  } else {
    elements.extractBtn.disabled = false;
    elements.extractBtn.classList.remove('loading');
    elements.extractBtn.innerHTML = 'Extrair Vídeos da Playlist';
  }
}

async function handleExtraction() {
  const playlist = elements.input.value.trim();

  if (!playlist) {
    showError('Por favor, informe a URL ou o ID da playlist.');
    return;
  }

  setExtractingState(true);

  try {
    const response = await fetch(`/api/extract?playlist=${encodeURIComponent(playlist)}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Erro ao extrair vídeos da playlist.');
    }

    allVideos = data.videos || [];
    elements.statPlaylistName.textContent = data.playlist || 'Playlist';
    elements.statTotal.textContent = allVideos.length;
    elements.searchInput.value = '';

    elements.resultsArea.classList.remove('hidden');
    renderVideos();

  } catch (error) {
    showError(error.message);
  } finally {
    setExtractingState(false);
  }
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function renderVideos() {
  const searchTerm = elements.searchInput.value.toLowerCase();
  
  const filtered = allVideos.filter(video => 
    video.title.toLowerCase().includes(searchTerm)
  );

  elements.statFiltered.textContent = filtered.length;

  if (filtered.length === 0) {
    if (allVideos.length === 0) {
      elements.videoList.innerHTML = `
        <div class="empty-state">
          <p>Nenhum vídeo encontrado nesta playlist.</p>
        </div>
      `;
    } else {
      elements.videoList.innerHTML = `
        <div class="empty-state">
          <p>Nenhum vídeo corresponde ao filtro.</p>
        </div>
      `;
    }
    elements.listFooter.classList.add('hidden');
    return;
  }

  elements.videoList.innerHTML = filtered.map((video, index) => `
    <div class="video-item">
      <div class="video-index">${index + 1}</div>
      <div class="video-content">
        <div class="video-title-row">
          <a href="${video.url}" target="_blank" rel="noopener noreferrer" class="video-title" title="${escapeHtml(video.title)}">
            ${escapeHtml(video.title)}
          </a>
          <span class="video-duration-badge">${video.duration}</span>
        </div>
        <div class="video-url">${video.url}</div>
      </div>
      <button class="video-copy" onclick="copyLink(this, '${video.url}')" title="Copiar link">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
        </svg>
      </button>
    </div>
  `).join('');

  elements.listFooter.textContent = `Mostrando ${filtered.length} de ${allVideos.length} vídeos.`;
  elements.listFooter.classList.remove('hidden');
}

window.copyLink = function(btn, text) {
  navigator.clipboard.writeText(text).then(() => {
    const originalHtml = btn.innerHTML;
    btn.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
    `;
    btn.classList.add('copied');
    setTimeout(() => {
      btn.innerHTML = originalHtml;
      btn.classList.remove('copied');
    }, 1500);
  });
};

function copyAllLinks() {
  const searchTerm = elements.searchInput.value.toLowerCase();
  const filteredUrls = allVideos
    .filter(v => v.title.toLowerCase().includes(searchTerm))
    .map(v => v.url)
    .join('\\n');

  if (!filteredUrls) return;

  navigator.clipboard.writeText(filteredUrls).then(() => {
    const originalText = elements.copyAllBtn.innerHTML;
    elements.copyAllBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
      Copiado!
    `;
    elements.copyAllBtn.classList.add('copied');
    
    setTimeout(() => {
      elements.copyAllBtn.innerHTML = originalText;
      elements.copyAllBtn.classList.remove('copied');
    }, 2000);
  });
}

function exportCSV() {
  const searchTerm = elements.searchInput.value.toLowerCase();
  const filtered = allVideos.filter(v => v.title.toLowerCase().includes(searchTerm));
  
  if (filtered.length === 0) return;

  const header = 'URL,Título,Duração\\n';
  const csvContent = filtered.map(v => {
    const titleClean = v.title.replace(/"/g, '""');
    return \`\${v.url},"\${titleClean}",\${v.duration}\`;
  }).join('\\n');

  const blob = new Blob(["\\ufeff" + header + csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute("download", \`playlist_export_\${new Date().getTime()}.csv\`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
