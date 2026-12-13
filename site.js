(() => {
  const root = document.documentElement;
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const text = (en, zh) => root.dataset.lang === 'zh' ? zh : en;
  function save(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  }
  function label(button, value) {
    button.setAttribute('aria-label', value);
    button.title = value;
  }

  const nav = $('#primary');
  const menu = $('#menu');
  function toggleMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    menu.querySelector('use').setAttribute('href', open ? '#x' : '#menu-icon');
    nav.classList.toggle('open', open);
  }
  menu.onclick = () => toggleMenu(!nav.classList.contains('open'));
  document.addEventListener('click', event => {
    if (nav.classList.contains('open') && !menu.contains(event.target)) toggleMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('open')) {
      toggleMenu(false);
      menu.focus();
    }
  });
  document.addEventListener('focusin', event => {
    if (nav.classList.contains('open') && !event.target.closest('.bar')) toggleMenu(false);
  });

  const anchors = [...nav.querySelectorAll('a')];
  const sections = anchors.map(link => $(link.hash));
  function currentSection() {
    let current = 0;
    sections.forEach((section, index) => {
      if (section.getBoundingClientRect().top < 135) current = index;
    });
    if (sections[1].offsetTop === sections[2].offsetTop && current === 2) current = 1;
    if (window.innerHeight + window.scrollY >= root.scrollHeight - 2) current = sections.length - 1;
    if (anchors[current].hasAttribute('aria-current')) return;
    nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
    anchors[current].setAttribute('aria-current', 'location');
  }
  window.addEventListener('scroll', currentSection, {passive: true});
  window.addEventListener('resize', currentSection);

  const theme = $('#theme');
  function themeLabel() {
    label(theme, root.dataset.theme === 'dark' ? text('Light theme', '浅色模式') : text('Dark theme', '深色模式'));
  }
  function localize() {
    const lang = root.dataset.lang;
    root.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = text('Ji-Xuan He 何继轩 | Xi’an Jiaotong University', '何继轩 Ji-Xuan He | 西安交通大学');
    $$('[data-en]').forEach(el => label(el, el.dataset[lang]));
    nav.setAttribute('aria-label', text('Main', '主导航'));
    $('.filters').setAttribute('aria-label', text('Award categories', '奖项分类'));
    $$('.bib-copy').forEach(b => b.textContent = text('Copy', '复制'));
    $('#cv-link').href = `?view=cv&lang=${lang}`;
    $('.cv-tools a').href = `?lang=${lang}`;
    themeLabel();
    sourceLabels();
    musicLabels();
    currentSection();
  }
  theme.onclick = () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    save('theme', root.dataset.theme);
    themeLabel();
  };
  $('#language').onclick = () => {
    root.dataset.lang = root.dataset.lang === 'zh' ? 'en' : 'zh';
    const lang = root.dataset.lang;
    save('lang', lang);
    localize();
    const url = new URL(location.href);
    url.searchParams.set('lang', lang);
    try { history.replaceState(null, '', url); } catch { /* file: may disallow URL edits */ }
  };
  $('#print').onclick = () => window.print();

  // The archive and the condensed homepage share one accessible list.
  const archive = $('#archive');
  const body = $('.archive-body');
  const filters = $$('.filters button');
  function filterEntries(category) {
    filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === category)));
    body.querySelectorAll('li').forEach(item => {
      item.hidden = category !== 'all' && item.dataset.category !== category;
    });
    body.scrollTop = 0;
  }
  function showArchive(id) {
    const home = document.getElementById(id);
    $('#archive-title').textContent = home.querySelector('h2 .' + root.dataset.lang).textContent;
    $('.filters').hidden = id !== 'awards';
    body.replaceChildren(home.querySelector('.entries').cloneNode(true));
    filterEntries('all');
    archive.showModal();
  }
  filters.forEach(button => button.onclick = () => filterEntries(button.dataset.filter));
  $$('[data-archive]').forEach(opener => {
    opener.hidden = false;
    opener.onclick = event => {
      event.preventDefault();
      if (nav.classList.contains('open')) menu.focus();
      showArchive(opener.dataset.archive);
    };
  });
  archive.onclose = () => body.replaceChildren();
  body.onclick = event => { if (event.target.closest('a')) archive.close(); };

  const songs = $('#songs');
  const options = $$('.song-list button');
  const titles = options.map(option => option.querySelector('span').textContent);
  const music = $('.music');
  const player = $('#player');
  const record = $('.record');
  const audition = $('#audition');
  const embed = $('#embed');
  const audio = $('#audio');
  const volume = $('#volume');
  const mute = $('#mute');
  const seek = $('#seek');
  const waveform = $('.waveform');
  const elapsed = $('#elapsed');
  const duration = $('#duration');
  const retry = $('#retry');
  const localTracks = new Map();
  const sources = options.map(option => option.appendChild(document.createElement('small')));
  const onDevice = location.protocol === 'file:';
  const picker = $('#pick-files');
  const forget = $('#forget-files');
  let fileStatus = '';
  let track = 0, loadingTimer;

  function sourceLabels() {
    sources.forEach((source, i) => {
      const local = localTracks.get(i);
      const type = local ? text('Local', '本地') : text('Preview', '试听');
      source.textContent = local?.duration ? `${type} · ${local.duration}` : type;
    });
    forget.hidden = onDevice || !localTracks.size;
    const count = `${localTracks.size} / ${options.length}`;
    const messages = {
      saving: text('Saving in this browser…', '正在保存到此浏览器…'),
      saved: text(`${count} saved in this browser`, `${count} 首已保存在此浏览器`),
      session: text('Storage unavailable. New songs are for this tab only.', '无法保存。新导入的歌曲仅在本次打开时可用。'),
      local: text(`${count} available locally`, `已匹配 ${count} 首本地音频`),
      unmatched: text('No filenames matched this playlist.', '文件名没有匹配到歌单里的歌名。'),
      failed: text('Could not clear browser copies. Try again.', '清除失败，请重试。'),
      cleared: text('Browser copies cleared. Original files unchanged.', '已清除浏览器副本，原文件未变。')
    };
    $('#file-status').textContent = messages[fileStatus] || (onDevice ? '' : text('Saved in this browser only. No uploads.', '只保存在此浏览器，不会上传。'));
  }

  function setLocal(index, entry) {
    const old = localTracks.get(index);
    if (old?.src.startsWith('blob:')) URL.revokeObjectURL(old.src);
    localTracks.set(index, entry);
    options[index].classList.add('local');
  }

  function clock(seconds) {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  // Keep the seek bar usable before amplitude data is available.
  function drawWaveform(levels) {
    const path = /^[0-9a-f]{96}$/i.test(levels) ? [...levels].map((level, i) => {
      const height = 1 + parseInt(level, 16);
      return `M${4 * i + 2} ${18 - height}v${2 * height}`;
    }).join('') : 'M1 18H383';
    $('#wave-bars').setAttribute('d', path);
  }

  // Decode only the current import, at a low sample rate and one track at a time.
  let analyzing = false;
  async function analyzeTrack() {
    const entry = localTracks.get(track);
    if (analyzing || !entry?.blob || entry.levels || entry.blob.size > 32 * 1024 * 1024) return;
    analyzing = true;
    try {
      const context = new OfflineAudioContext(1, 1, 8000);
      const decoded = await context.decodeAudioData(await entry.blob.arrayBuffer());
      const samples = decoded.getChannelData(0);
      const width = Math.floor(samples.length / 96);
      if (!width) return;
      const bars = Array.from({length: 96}, (_, i) => {
        let power = 0;
        for (let j = i * width; j < (i + 1) * width; j++) power += samples[j] ** 2;
        return Math.sqrt(power / width);
      });
      const peak = Math.max(...bars) || 1;
      entry.levels = bars.map(bar => Math.round(bar * 15 / peak).toString(16)).join('');
      if (localTracks.get(track) === entry) drawWaveform(entry.levels);
    } catch { /* Native playback and seeking do not require a waveform. */ }
    finally {
      analyzing = false;
      if (localTracks.get(track) !== entry && !audio.paused) analyzeTrack();
    }
  }

  function progress() {
    const entry = localTracks.get(track);
    if (!entry) return;
    const total = Number.isFinite(audio.duration) ? audio.duration : 0;
    const time = total ? audio.currentTime : 0;
    seek.disabled = !total;
    seek.max = total || 1;
    seek.value = time;
    elapsed.textContent = clock(Math.floor(time));
    duration.textContent = total ? clock(Math.round(total)) : entry.duration || '–:––';
    seek.setAttribute('aria-valuetext', `${elapsed.textContent} / ${duration.textContent}`);
    waveform.style.setProperty('--played', `${total ? time / total * 100 : 0}%`);
  }
  seek.oninput = () => {
    audio.currentTime = seek.valueAsNumber;
    progress();
  };
  seek.onchange = () => { if (player.dataset.state === 'cued') playLocal(); };
  audio.ontimeupdate = audio.ondurationchange = progress;
  audio.onloadedmetadata = () => {
    const entry = localTracks.get(track);
    if (!entry || !Number.isFinite(audio.duration)) return;
    entry.duration = clock(Math.round(audio.duration));
    sourceLabels();
  };

  function volumeLabels() {
    const silent = audio.muted || !audio.volume;
    label(mute, silent ? text('Unmute', '取消静音') : text('Mute', '静音'));
    mute.querySelector('use').setAttribute('href', silent ? '#muted' : '#speaker');
    volume.value = silent ? 0 : Math.round(audio.volume * 100);
  }
  audio.volume = volume.valueAsNumber / 100;
  audio.onvolumechange = volumeLabels;
  mute.onclick = () => {
    if (!audio.volume) {
      audio.volume = Number(volume.defaultValue) / 100;
      audio.muted = false;
    } else audio.muted = !audio.muted;
  };
  volume.oninput = () => {
    audio.volume = volume.valueAsNumber / 100;
    audio.muted = false;
  };

  function musicLabels() {
    const local = localTracks.has(track);
    const open = !local && !!player.dataset.state;
    const action = local ? (audio.paused ? text('Play', '播放') : text('Pause', '暂停'))
      : open ? text('Close', '关闭') : text('Preview', '试听');
    const title = titles[track];
    label($('.track'), text(`${title} · Joker Xue, song list`, `${title} · 薛之谦，打开歌单`));
    audition.querySelector('use').setAttribute('href', local && !audio.paused ? '#pause' : open ? '#x' : '#play');
    $('.timeline-audio').hidden = $('.volume').hidden = !local;
    volumeLabels();
    for (const button of [audition, record]) {
      label(button, `${action} ${title}${local ? '' : ' · Apple Music'}`);
      if (local) button.removeAttribute('aria-expanded');
      else button.setAttribute('aria-expanded', String(open));
    }
    audio.setAttribute('aria-label', `${title} · ${text('Joker Xue', '薛之谦')}`);
    const status = {
      loading: text('Loading preview…', '正在载入试听…'),
      slow: text('Preview delayed', '试听加载较慢'),
      offline: text('Offline', '网络未连接'),
      preview: text('Song preview', '在线试听'),
      error: text('Cannot play this file', '此文件无法播放')
    };
    $('.player-status').hidden = !status[player.dataset.state];
    $('.player-status [role=status]').textContent = status[player.dataset.state] || '';
    retry.hidden = !['preview', 'slow', 'offline', 'error'].includes(player.dataset.state);
  }

  function state(value) {
    player.dataset.state = value;
    musicLabels();
  }

  // Removing the old frame stops its audio, even during rapid track changes.
  function stop() {
    clearTimeout(loadingTimer);
    embed.replaceChildren();
    music.classList.remove('playing');
    if (audio.hasAttribute('src')) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    player.dataset.state = '';
  }

  function playLocal() {
    const src = audio.src;
    state('local');
    audio.play().catch(error => {
      if (error.name === 'AbortError' || audio.src !== src) return;
      // Autoplay permission is optional; the record stays cued for a tap.
      state(error.name === 'NotAllowedError' ? 'cued' : 'error');
    });
  }

  function openPlayer(play = true) {
    const entry = localTracks.get(track);
    if (entry) {
      drawWaveform(entry.levels);
      audio.src = entry.src;
      progress();
      if (play) playLocal();
      else state('local');
    } else if (!navigator.onLine) {
      state('offline');
    } else {
      state('loading');
      const frame = document.createElement('iframe');
      frame.title = `Apple Music · ${titles[track]}`;
      frame.allow = 'autoplay; encrypted-media';
      frame.referrerPolicy = 'no-referrer';
      frame.src = 'https://embed.music.apple.com/us/album/' + options[track].dataset.apple;
      frame.onload = () => {
        if (!frame.isConnected) return;
        clearTimeout(loadingTimer);
        state(navigator.onLine ? 'preview' : 'offline');
      };
      loadingTimer = setTimeout(() => state('slow'), 15000);
      embed.replaceChildren(frame);
    }
  }

  function togglePlayer() {
    if (localTracks.has(track)) {
      if (audio.error || !audio.hasAttribute('src')) openPlayer();
      else if (audio.paused) playLocal();
      else audio.pause();
    } else if (player.dataset.state) {
      stop();
      musicLabels();
    } else {
      openPlayer();
      player.scrollIntoView({block: 'nearest'});
    }
  }

  function showTrack(index) {
    track = index;
    options.forEach((option, i) => option.setAttribute('aria-pressed', String(track === i)));
    $('#song').textContent = titles[track];
    $('#listen').href = 'https://music.apple.com/us/album/' + options[track].dataset.apple;
    $('#open-track').href = $('#netease').href = 'https://music.163.com/song?id=' + options[track].dataset.netease;
    root.dataset.scene = options[track].dataset.scene;
    musicLabels();
  }

  function select(index, play = !audio.paused) {
    const next = (index + options.length) % options.length;
    const changed = next !== track;
    const previewOpen = !localTracks.has(track) && !!player.dataset.state;
    if (changed) stop();
    showTrack(next);
    if (localTracks.has(track)) {
      if (!audio.hasAttribute('src') || audio.error) return openPlayer(play);
      if (play && audio.paused) playLocal();
    } else if (previewOpen && changed) openPlayer();
  }

  record.disabled = player.hidden = false;
  audition.onclick = record.onclick = togglePlayer;
  // On browsers that require activation, accept a tap on the hero backdrop.
  // A deliberate pause leaves the player in 'local', so it stays paused.
  $('.hero').addEventListener('click', event => {
    if (player.dataset.state === 'cued' && event.target.matches('.hero, .composition, .intro') && !getSelection()?.toString()) playLocal();
  });
  function showSongs() {
    songs.showModal();
    options[track].focus();
  }
  $('.track').onclick = showSongs;
  options.forEach((option, i) => option.onclick = () => {
    songs.close();
    select(i, true);
    if (!localTracks.has(track) && !player.dataset.state) togglePlayer();
  });
  $('#previous').onclick = () => select(track - 1, !audio.paused || player.dataset.state === 'cued');
  $('#next').onclick = () => select(track + 1, !audio.paused || player.dataset.state === 'cued');
  retry.onclick = () => { stop(); openPlayer(); };
  audio.onplay = musicLabels;
  audio.onplaying = () => {
    music.classList.toggle('playing', !audio.paused);
    analyzeTrack();
  };
  audio.onwaiting = audio.onpause = () => {
    music.classList.remove('playing');
    musicLabels();
  };
  audio.onerror = () => {
    if (!audio.hasAttribute('src')) return;
    music.classList.remove('playing');
    state('error');
  };
  audio.onended = () => {
    for (let step = 1; step < options.length; step++) {
      const next = (track + step) % options.length;
      if (localTracks.has(next)) return select(next, true);
    }
  };

  // The optional, git-ignored library is never requested on the public site.
  if (onDevice && !root.classList.contains('cv')) {
    function localUrl(path) {
      if (!path) return;
      const url = new URL(path, location.href);
      if (url.protocol === 'file:' && !url.host) return url.href;
    }
    const library = document.createElement('script');
    library.src = 'music.local.js';
    library.onload = () => {
      titles.forEach((title, index) => {
        const entry = window.localMusic?.[title];
        if (!entry?.src || localTracks.has(index)) return;
        const src = localUrl(entry.src);
        if (src) setLocal(index, {...entry, src});
      });
      sourceLabels();
      // Only local audio may start on entry. Never autoplay a third-party frame.
      if (localTracks.has(track) && !player.dataset.state) openPlayer(track === 0);
      else musicLabels();
    };
    document.head.append(library);
  }

  // Only matching audio blobs are stored, keyed by song title. No file paths.
  async function libraryStore(mode, operation) {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('turntable', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('tracks');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('tracks', mode);
        tx.onabort = () => reject(tx.error);
        const result = operation(tx.objectStore('tracks'));
        tx.oncomplete = () => resolve(result?.result);
      });
    } finally {
      db.close();
    }
  }

  async function restoreLibrary() {
    try {
      const saved = await libraryStore('readonly', store => store.getAll());
      for (const {title, blob} of saved) {
        const index = titles.indexOf(title);
        if (index < 0 || !(blob instanceof Blob) || (index === track && player.dataset.state)) continue;
        setLocal(index, {src: URL.createObjectURL(blob), blob});
      }
      if (!localTracks.size) return;
      fileStatus = 'saved';
      sourceLabels();
      if (localTracks.has(track)) openPlayer(track === 0);
    } catch { /* Without persistent storage the file picker still works. */ }
  }

  if (!root.classList.contains('cv')) {
    const files = $('#local-files');
    $('.library').hidden = false;
    if (!onDevice) {
      picker.disabled = true;
      restoreLibrary().finally(() => { picker.disabled = false; });
    }
    picker.onclick = () => files.click();
    files.onchange = async () => {
      const imported = new Map();
      for (const file of files.files) {
        if (!file.size || !/\.(mp3|mp4|m4a|aac|wav|flac|ogg|opus|webm)$/i.test(file.name)) continue;
        const title = file.name.normalize('NFKC').replace(/\.[^.]+$/, '').trim()
          .replace(/^\d+[. _-]+/, '').replace(/^(薛之谦|Joker Xue)\s*[-–—_]\s*/i, '');
        const i = titles.indexOf(title);
        if (i >= 0) imported.set(i, file.slice(0, file.size, file.type));
      }
      files.value = '';
      if (!imported.size) {
        fileStatus = 'unmatched';
        return sourceLabels();
      }
      if (imported.has(track)) stop();
      for (const [i, blob] of imported) setLocal(i, {src: URL.createObjectURL(blob), blob});
      fileStatus = onDevice ? 'local' : 'saving';
      sourceLabels();
      if (imported.has(track)) openPlayer();
      if (onDevice) return;
      picker.disabled = forget.disabled = true;
      try {
        await libraryStore('readwrite', store => {
          for (const [i, blob] of imported) store.put({title: titles[i], blob}, titles[i]);
        });
        fileStatus = 'saved';
      } catch {
        fileStatus = 'session';
      } finally {
        picker.disabled = forget.disabled = false;
        sourceLabels();
      }
    };
    forget.onclick = async () => {
      picker.disabled = forget.disabled = true;
      try {
        await libraryStore('readwrite', store => store.clear());
        fileStatus = 'cleared';
      } catch {
        fileStatus = 'failed';
      } finally {
        picker.disabled = forget.disabled = false;
      }
      if (localTracks.has(track)) stop();
      for (const [index, entry] of localTracks) {
        URL.revokeObjectURL(entry.src);
        options[index].classList.remove('local');
      }
      localTracks.clear();
      sourceLabels();
      musicLabels();
    };
  }
  select(0);

  const figure = $('#figure');
  $$('[data-lightbox]').forEach(link => link.onclick = event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const image = figure.querySelector('img');
    image.src = link.href;
    image.alt = link.querySelector('img').alt;
    $('#caption').textContent = link.dataset.lightbox;
    figure.showModal();
  });
  $$('dialog').forEach(dialog => {
    dialog.querySelector('.close').onclick = () => dialog.close();
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
  });

  let timer;
  async function copy(source) {
    const toast = $('.toast');
    try {
      await navigator.clipboard.writeText(source.textContent.trim());
      toast.textContent = text('Copied', '已复制');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(source);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      toast.textContent = text('Text selected. Copy it from the selection.', '已选中文字，请手动复制。');
    }
    clearTimeout(timer);
    timer = setTimeout(() => { toast.textContent = ''; }, 2200);
  }
  $('#copy-email').onclick = () => copy($('footer a'));
  $$('.bib-toggle').forEach(button => {
    const box = document.getElementById(button.dataset.target);
    box.hidden = true;
    button.setAttribute('aria-controls', box.id);
    button.onclick = () => {
      box.hidden = !box.hidden;
      button.setAttribute('aria-expanded', String(!box.hidden));
    };
    box.querySelector('.bib-copy').onclick = () => copy(box.querySelector('pre'));
  });
  for (const el of $$('.utilities, #copy-email')) el.hidden = false;
  root.classList.add('ready');
  localize();
  if (location.hash === '#awards' && !root.classList.contains('cv')) showArchive('awards');
  if (location.hash === '#songs' && !root.classList.contains('cv')) showSongs();
})();
