const spotlights = document.querySelector('#spotlights');
const graph = document.querySelector('#graph');
const detail = document.querySelector('#detail');
const search = document.querySelector('#search');
const category = document.querySelector('#category');
const tagFilter = document.querySelector('#tag-filter');
const tags = {
  'ollama': ['Ollama', 'Ollama'],
  'pipeline': ['Pipeline', 'パイプライン'],
  'parallel': ['Parallel steps', '並列ステップ'],
  'filesystem': ['Filesystem tools', 'ファイル操作ツール'],
  'csv': ['CSV', 'CSV'],
  'tool-gate': ['Required tool calls', 'ツール呼び出し必須'],
  'python': ['Python', 'Python'],
  'cli': ['CLI tools', 'CLIツール'],
  'policy-check': ['Deterministic policy checks', '固定ルールによる判定'],
  'multi-agent': ['Multi-agent handoffs', 'エージェント間の引き継ぎ'],
  'rakitsu-http': ['Rakitsu HTTP API', 'Rakitsu HTTP API'],
  'laya': ['Laya', 'Laya'],
  'jev': ['Jev', 'Jev'],
  'openai': ['OpenAI', 'OpenAI'],
  'gemini': ['Gemini', 'Gemini'],
  'paper-study': ['Paper study', '論文輪読'],
  'runtime-question': ['Runtime question', '実行時の質問'],
  'robotics': ['Robotics', 'ロボット工学'],
  'typed-decisions': ['Typed decisions', '型付き意思決定'],
  'vue': ['Vue', 'Vue'],
  'codex': ['Codex', 'Codex'],
  'vision': ['Image input', '画像入力'],
  'project-memory': ['Project memory', 'プロジェクトメモリ'],
  'auto-recall': ['Auto recall', '自動検索'],
  'chrome': ['Chrome', 'Chrome'],
  'puppeteer': ['Puppeteer', 'Puppeteer']
};
const count = document.querySelector('#result-count');
const catalogTotal = document.querySelector('#catalog-total');
const languageToggle = document.querySelector('#language-toggle');
const svgNamespace = 'http://www.w3.org/2000/svg';

let catalog = [];
let selected;
let edges = [];
let graphLines;
let language = 'en';

const japanesePatterns = {
  'Draft, then review': '下書きとレビュー',
  'Extract, then reconcile': '抽出と照合',
  'Parallel analysis': '並行分析',
  'Read, reconcile, write': '読み込み・照合・保存',
  'Deterministic policy check': '固定ルールによる確認',
  'Typed decisions': '選択肢に基づく意思決定',
  'Generate, verify, repair, learn': '生成・検証・修正・学習'
};

function japanese(item) {
  return {
    ...item, ...window.RakitsuJa.recipes[item.id], ...item.ja,
    category: window.RakitsuJa.categories[item.category] || item.category,
    pattern: item.ja?.pattern || japanesePatterns[item.pattern] || item.pattern,
  };
}

function copy(item) {
  return language === 'ja' ? japanese(item) : item;
}

function text(key, ...args) {
  const value = language === 'ja' ? window.RakitsuJa?.ui?.[key] : null;
  return typeof value === 'function' ? value(...args) : (value || ({
    showing: `Showing ${args[0]} of ${args[1]} recipes`, recipes: `${args[0]} recipe${args[0] === 1 ? '' : 's'}`, noMatch: 'No matching recipes. Try “review”, “parallel”, or “support”.', clearSearch: 'Clear the search to explore all recipes.', couldNotLoad: 'Could not load the catalog. Open this preview through its local server.',
    switchJapanese: 'Switch to Japanese', placeholder: 'Search problems, recipes, patterns…', searchLabel: 'Search recipes', filterLabel: 'Filter by category', allCategories: 'All categories', graphLabel: 'Problem, recipe, and pattern graph', testedBuild: 'Rakitsu tested build', runFolder: 'Run from the extracted folder', download: 'Download ZIP', downloadProject: 'Download project ZIP', playthrough: 'Tested playthrough', exampleOutput: 'Example output'
  }[key] || key));
}

const staticLabels = { 'private-catalog-label': 'privateCatalog', 'tested-recipes-label': 'testedRecipes', 'hero-title-main': 'titleMain', 'hero-lede': 'lede', 'release-target-label': 'releaseTarget', 'routes-label': 'routes', 'legend-problem': 'problem', 'legend-recipe': 'recipe', 'legend-pattern': 'pattern', 'graph-hint': 'graphHint', 'footer-copy': 'privateFooter' };
const englishLabels = Object.fromEntries(Object.keys(staticLabels).map(id => [id, document.getElementById(id).textContent]));

function recordEvent(recipe, event) {
  fetch('/analytics/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ recipe, event }),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
  }).catch(() => {});
}

function tagLabel(id) {
  return tags[id][language === 'ja' ? 1 : 0];
}

function renderSpotlights() {
  const featured = catalog.filter(item => item.spotlight);
  spotlights.hidden = !featured.length;
  spotlights.replaceChildren();
  if (!featured.length) return;
  const ja = language === 'ja';
  const links = element('div', 'spotlight-links');
  for (const item of featured) {
    const localized = copy(item);
    const card = element('article', 'spotlight-card');
    const link = element('a', 'spotlight-title', localized.title);
    link.href = `?recipe=${item.id}${ja ? "&lang=ja" : ""}#detail`;
    const report = element('a', 'spotlight-report', ja ? '実行レポート' : 'Run report');
    report.href = `?recipe=${item.id}&preview=report${ja ? '&lang=ja' : ''}#detail`;
    card.append(link, element('p', '', localized.spotlight), report);
    links.append(card);
  }
  spotlights.append(element('h2', '', ja ? '注目の実行結果' : 'Featured runs'), links);
}

function applyUi() {
  const ja = language === 'ja';
  document.documentElement.lang = ja ? 'ja' : 'en';
  for (const [id, key] of Object.entries(staticLabels)) {
    document.getElementById(id).textContent = ja ? text(key) : englishLabels[id];
  }
  if (document.documentElement.dataset.catalog === 'public') {
    document.getElementById('private-catalog-label').textContent = ja ? '公開カタログ' : 'Public catalog';
  }
  document.querySelector('.search input').placeholder = text('placeholder');
  document.querySelector('.search input').setAttribute('aria-label', text('searchLabel'));
  category.setAttribute('aria-label', text('filterLabel'));
  graph.setAttribute('aria-label', text('graphLabel'));
  for (const option of category.options) option.textContent = option.value ? (language === 'ja' ? (window.RakitsuJa?.categories?.[option.value] || option.value) : option.value) : text('allCategories');
  tagFilter.setAttribute('aria-label', ja ? '技術・機能で絞り込む' : 'Filter by technology or feature');
  for (const option of tagFilter.options) {
    option.textContent = option.value ? tagLabel(option.value) : (ja ? 'すべての技術・機能' : 'All technologies and features');
  }
  languageToggle.textContent = ja ? 'English' : '日本語';
  languageToggle.lang = ja ? 'en' : 'ja';
  const analytics = document.getElementById('analytics-link');
  if (analytics) analytics.textContent = ja ? '利用状況' : 'Analytics';
  document.getElementById('gallery-title').textContent = ja ? 'レシピ一覧' : 'Recipe gallery';
  document.getElementById('map-toggle').textContent = ja ? '課題と解決策のグラフを見る' : 'Explore the problem and solution graph';
  renderSpotlights();
  languageToggle.setAttribute('aria-label', text(ja ? 'switchEnglish' : 'switchJapanese'));
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeNode(kind, label, note, column, row, onSelect) {
  const button = element('button', 'node ' + kind);
  button.type = 'button';
  button.style.gridColumn = column;
  button.style.gridRow = row;
  const kinds = language === 'ja' ? { problem: '問題', recipe: 'レシピ', pattern: 'パターン' } : {};
  button.append(element('span', 'node-type', kinds[kind] || kind), element('span', 'node-title', label));
  if (note) button.append(element('span', 'node-meta', note));
  button.addEventListener('click', () => {
    selected = onSelect();
    syncRecipeUrl();
    recordEvent(selected, 'view');
    updateSelection();
    showRecipeDetail();
  });
  graph.append(button);
  return button;
}

function drawEdges() {
  if (!graphLines) return;
  const bounds = graph.getBoundingClientRect();
  graphLines.replaceChildren();
  for (const { from, to, id } of edges) {
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    const x1 = a.right - bounds.left;
    const x2 = b.left - bounds.left;
    const y1 = a.top + a.height / 2 - bounds.top;
    const y2 = b.top + b.height / 2 - bounds.top;
    const mid = (x1 + x2) / 2;
    const path = document.createElementNS(svgNamespace, 'path');
    path.setAttribute('d', `M ${x1},${y1} C ${mid},${y1} ${mid},${y2} ${x2},${y2}`);
    if (id === selected) path.classList.add('active');
    graphLines.append(path);
  }
}

function storyArtUrl(item) {
  return `recipes/${item.id}/problem-story.svg?v=thumb-fill996`;
}

function renderRecipeCards(items) {
  const gallery = document.getElementById('recipe-cards');
  const ja = language === 'ja';
  gallery.replaceChildren();
  for (const item of items) {
    const localized = copy(item);
    const card = element('article', 'recipe-card');
    const title = element('h3', '', localized.title);
    card.dataset.recipe = item.id;
    const artwork = element('img', 'recipe-card-svg');
    artwork.src = storyArtUrl(item);
    artwork.alt = '';
    artwork.loading = 'lazy';
    const link = element('a', 'recipe-card-link');
    link.append(artwork, title);
    link.href = `?recipe=${item.id}${ja ? '&lang=ja' : ''}#detail`;
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      selected = item.id;
      syncRecipeUrl();
      recordEvent(item.id, 'view');
      updateSelection();
      showRecipeDetail();
    });
    card.append(link);
    gallery.append(card);
  }
  if (!items.length) gallery.append(element('p', 'empty', text('noMatch')));
}

function render(initialPreview) {
  const terms = search.value.toLowerCase().trim().split(/\s+/);
  const items = catalog.filter(item => {
    if (category.value && item.category !== category.value) return false;
    if (tagFilter.value && !item.tags.includes(tagFilter.value)) return false;
    const labels = item.tags.flatMap(id => [id, ...tags[id]]);
    const localized = japanese(item);
    const words = [item.problem, item.title, item.category, item.description, item.pattern, item.flow, localized.problem, localized.title, localized.category, localized.description, localized.pattern, localized.flow, ...labels]
      .join(' ').toLowerCase().split(/[^\p{L}\p{N}]+/u);
    return terms.every(term => words.some(word => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(term)
      ? word.includes(term) : word.startsWith(term)));
  });
  if (!items.some(item => item.id === selected)) selected = items[0]?.id;
  count.textContent = text('showing', items.length, catalog.length);
  renderRecipeCards(items);
  graph.replaceChildren();
  edges = [];
  graphLines = document.createElementNS(svgNamespace, 'svg');
  graphLines.setAttribute('class', 'graph-lines');
  graphLines.setAttribute('aria-hidden', 'true');
  graph.append(graphLines);

  if (!items.length) graph.append(element('p', 'empty', text('noMatch')));

  const patterns = new Map();
  items.forEach((item, index) => {
    const localized = copy(item);
    if (!patterns.has(localized.pattern)) patterns.set(localized.pattern, []);
    patterns.get(localized.pattern).push({ item, row: index + 1 });
    const problem = makeNode('problem', localized.problem, '', 1, index + 1, () => item.id);
    const recipe = makeNode('recipe', localized.title, localized.category, 2, index + 1, () => item.id);
    problem.dataset.recipes = item.id;
    recipe.dataset.recipes = item.id;
    edges.push({ from: problem, to: recipe, id: item.id });
  });

  for (const [label, entries] of patterns) {
    const ids = entries.map(entry => entry.item.id);
    const pattern = makeNode('pattern', label, language === 'ja' ? text('recipes', ids.length) : `${ids.length} ${ids.length === 1 ? 'recipe' : 'recipes'}`, 3, entries[0].row, () => {
      const current = ids.indexOf(selected);
      return ids[(current + 1) % ids.length];
    });
    pattern.dataset.recipes = ids.join(' ');
    for (const id of ids) {
      const from = graph.querySelector(`.recipe[data-recipes="${CSS.escape(id)}"]`);
      edges.push({ from, to: pattern, id });
    }
  }

  updateSelection(initialPreview);
}

function configPreview(item) {
  const ja = language === 'ja';
  const root = `recipes/${item.id}`;
  const settings = element('div', 'workflow-settings');
  const code = element('pre', 'config-source', ja ? '設定を読み込み中…' : 'Loading configuration…');
  code.tabIndex = 0;
  code.setAttribute('aria-label', ja ? '設定ファイルの内容' : 'Configuration source');
  settings.append(code);
  fetch(`${root}/settings-preview.json?v=${encodeURIComponent(item.version)}`).then(response => {
    if (!response.ok) throw new Error('Configuration unavailable');
    return response.json();
  }).then(files => {
    const picker = element('select', 'config-picker');
    picker.setAttribute('aria-label', ja ? '設定ファイル' : 'Configuration file');
    for (const [index, config] of files.entries()) {
      const option = element('option', '', config.file);
      option.value = index;
      picker.append(option);
    }
    code.textContent = files[0].source;
    if (files.length > 1) {
      picker.addEventListener('change', () => {
        code.textContent = files[picker.value].source;
        code.scrollTop = 0;
        recordEvent(item.id, 'preview');
      });
      settings.prepend(picker);
    } else {
      settings.prepend(element('span', 'config-name', files[0].file));
    }
  }).catch(() => {
    code.textContent = ja ? '設定を読み込めませんでした。' : 'Could not load the configuration.';
  });

  return settings;
}

function syncRecipeUrl() {
  const url = new URL(location.href);
  url.searchParams.set('recipe', selected);
  url.searchParams.delete('preview');
  url.hash = 'detail';
  history.replaceState(null, '', url);
}

function showRecipeDetail() {
  detail.parentElement.classList.add('has-selection');
  detail.querySelector('h2')?.focus({ preventScroll: true });
  const mobile = window.matchMedia('(max-width: 760px)').matches;
  detail.scrollIntoView({ block: mobile ? 'start' : 'nearest' });
}

function recipePreviews(item, initial) {
  const ja = language === 'ja';
  const section = element('section', 'recipe-previews');
  const controls = element('div', 'preview-controls');
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', ja ? 'レシピの資料' : 'Recipe previews');
  const panel = element('div', 'preview-content');
  const options = [
    { id: 'workflow', label: ja ? 'Rakitsu 設定' : 'Rakitsu configuration' },
    { id: 'report', label: ja ? '実行レポート' : 'Run report', file: 'example-output.md' },
    { id: 'guide', label: ja ? 'セットアップガイド' : 'Setup guide', file: 'README.md' },
  ];

  function show(option) {
    for (const button of controls.children) {
      button.setAttribute('aria-pressed', String(button.dataset.preview === option.id));
    }
    if (!option.file) {
      panel.replaceChildren(configPreview(item));
      return;
    }
    const path = `recipes/${item.id}/${option.file}?v=${encodeURIComponent(item.version)}`;
    const original = element('a', 'document-source', ja ? '元の Markdown を開く' : 'Open original Markdown');
    original.href = path;
    const documentText = element('pre', 'recipe-document', ja ? '読み込み中…' : 'Loading…');
    documentText.tabIndex = 0;
    panel.replaceChildren(original, documentText);
    fetch(path).then(response => {
      if (!response.ok) throw new Error('Document unavailable');
      return response.text();
    }).then(source => {
      documentText.textContent = source;
    }).catch(() => {
      documentText.textContent = ja ? '資料を読み込めませんでした。' : 'Could not load this document.';
    });
  }

  for (const option of options) {
    const button = element('button', 'button secondary', option.label);
    button.type = 'button';
    button.dataset.preview = option.id;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      recordEvent(item.id, 'preview');
      show(option);
    });
    controls.append(button);
  }
  section.append(controls, panel);
  const requested = options.find(option => option.id === initial);
  if (requested) show(requested);
  return section;
}

let storyManifest;

function recipeStory(item) {
  const ja = language === 'ja';
  const local = pair => pair[ja ? 1 : 0];
  const label = (en, jp) => ja ? jp : en;
  const section = element('section', 'recipe-story');
  const heading = element('h3', '', label('Problem story', '課題のストーリー'));
  const status = element('p', 'story-caption', label('Loading illustration…', 'イラストを読み込み中…'));
  section.append(heading, status);
  const artPath = storyArtUrl(item);
  async function read(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error('Illustration unavailable');
    return response;
  }

  storyManifest ||= read('stories.json?v=study998').then(response => response.json());
  Promise.all([storyManifest, read(artPath).then(response => response.text())]).then(([stories, source]) => {
    const story = stories[item.id];
    const image = document.importNode(new DOMParser().parseFromString(source, 'image/svg+xml').documentElement, true);
    const scenes = Array.from(image.querySelectorAll('.story-beat'));
    if (image.localName !== 'svg' || scenes.length !== 3) throw new Error('Invalid illustration');
    image.setAttribute('aria-hidden', 'true');

    const display = element('div', 'story-display');
    const controls = element('div', 'story-controls');
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', label('Story scenes', 'ストーリーの場面'));
    const next = element('button', 'button primary story-play', label('Play story', 'ストーリーを再生'));
    next.type = 'button';
    const caption = element('p', 'story-caption');
    caption.setAttribute('aria-live', 'polite');
    const narrow = matchMedia('(max-width: 660px)');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    image.dataset.fullView = image.getAttribute('viewBox');
    let timer;

    const choices = story.beats.map((beat, index) => {
      const button = element('button', 'story-scene-button', local(beat.title));
      button.type = 'button';
      button.addEventListener('click', () => {
        stop();
        show(index, true);
        recordEvent(item.id, 'preview');
      });
      return button;
    });

    function show(index, motion) {
      image.setAttribute('viewBox', narrow.matches ? scenes[index].dataset.view : image.dataset.fullView);
      caption.textContent = local(story.beats[index].caption);
      scenes.forEach((scene, i) => {
        scene.classList.toggle('current', i === index);
        choices[i].setAttribute('aria-pressed', String(i === index));
      });
      const actor = scenes[index].querySelector('.actor');
      actor.getAnimations().forEach(animation => animation.cancel());
      if (motion && !reduced.matches) {
        const [dx, dy] = story.beats[index].motion;
        actor.animate([
          { transform: `translate(${dx}px, ${dy}px)`, opacity: .52 },
          { transform: 'translate(0, 0)', opacity: 1 },
        ], { duration: 590, easing: 'cubic-bezier(.17,.67,.24,1)' });
      }
    }

    function stop() {
      clearTimeout(timer);
      timer = undefined;
      next.textContent = label('Play story', 'ストーリーを再生');
    }

    next.addEventListener('click', () => {
      if (timer) {
        stop();
        return;
      }
      recordEvent(item.id, 'preview');
      next.textContent = label('Stop story', '再生を停止');
      function play(index) {
        if (!section.isConnected || index === scenes.length) {
          stop();
          return;
        }
        show(index, true);
        timer = setTimeout(() => play(index + 1), 2400);
      }
      play(0);
    });

    display.append(image);
    heading.textContent = local(story.title);
    controls.append(...choices);
    section.replaceChildren(heading, display, controls, caption, next);
    show(0, false);
  }).catch(() => {
    storyManifest = undefined;
    status.textContent = label('Could not load this illustration. The captured run is below.', 'イラストを表示できませんでした。下の実行結果をご覧ください。');
  });
  return section;
}


window.addEventListener('resize', () => {
  const image = detail.querySelector('.story-display > svg');
  const scene = image?.querySelector('.story-beat.current');
  if (scene) image.setAttribute('viewBox',
    matchMedia('(max-width: 660px)').matches ? scene.dataset.view : image.dataset.fullView);
});

const problemIcons = {
  alert: 'M12 3 2 21h20L12 3zm0 6v5m0 3v1',
  receipt: 'M5 3h14v18l-3-2-4 2-4-2-3 2V3zm3 5h8m-8 4h8m-8 4h5',
  edit: 'm4 16-1 5 5-1L21 7l-4-4L4 16zm10-10 4 4',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4m-4 4v2',
  unlock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0m-4 8v2',
  refresh: 'M4 9a8 8 0 1 1 0 6m0-11v5h5',
  rollback: 'M3 10h12a5 5 0 0 1 0 10h-3M8 5l-5 5 5 5',
  truck: 'M2 5h12v12H2zm12 5h4l4 4v3h-8M5 17a2 2 0 1 0 4 0m7 0a2 2 0 1 0 4 0',
  check: 'M5 12l5 5L20 7',
  price: 'M4 3h9l8 8-8 9-9-9V3zm4 4h1',
  box: 'm3 7 9-4 9 4v10l-9 4-9-4V7zm0 0 9 4 9-4m-9 4v10',
  laptop: 'M5 5h14v11H5zm0 11-3 4h20l-3-4',
  badge: 'M4 6h16v14H4zm8 0V3m-4 9h2m3 0h4m-9 4h9',
  water: 'M12 3C9 7 6 11 6 15a6 6 0 0 0 12 0c0-4-3-8-6-12z',
  screen: 'M3 4h18v13H3zm9 13v4m-5 0h10',
  tool: 'M14 4a6 6 0 0 0-7 7l-4 4 5 5 4-4a6 6 0 0 0 7-7l-4 4-4-4 3-5z',
  archive: 'M3 4h18v5H3zm2 5v11h14V9m-10 4h6',
  duplicate: 'M8 8h12v12H8zM4 16V4h12',
  missing: 'M4 4h16v16H4zm4 8h8',
  keyboard: 'M2 6h20v12H2zm4 4h1m4 0h1m4 0h1m-11 4h12',
  search: 'M15 15l6 6M17 10a7 7 0 1 0-14 0 7 7 0 0 0 14 0z',
  clock: 'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0zm-9-5v5l3 2',
  export: 'M11 4H4v16h7m1-8h9m-4-4 4 4-4 4',
  mouse: 'M6 9a6 6 0 0 1 12 0v6a6 6 0 0 1-12 0V9zm6-6v6',
  radio: 'M3 8h18v12H3zm2 0 13-5m-1 9h1m-1 4h1m-10-4h5v5H7z',
  heater: 'M3 8h18v10H3zm4 3v4m5-4v4m5-4v4M6 18v3m12-3v3',
  robot: 'M4 20h16m-13 0v-4l5-5m0 0 5-5 3 2m-8 3-4-4m12 1v5',
};

function problemInfographic(sample, ja) {
  const figure = element('figure', `problem-infographic problem-${sample.graphic.layout}`);
  figure.append(element('figcaption', '', ja ? '問題の図解' : 'The problem at a glance'));
  const scene = element('ul', 'problem-scene');
  sample.evidence.forEach((fact, index) => {
    const node = element('li', `problem-node ${fact.state}`);
    const svg = document.createElementNS(svgNamespace, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svgNamespace, 'path');
    path.setAttribute('d', problemIcons[sample.graphic.icons[index]]);
    svg.append(path);
    node.append(svg, element('strong', '', fact.label[ja ? 1 : 0]), element('span', '', fact.value[ja ? 1 : 0]));
    scene.append(node);
  });
  figure.append(scene);
  return figure;
}

function changeGraphic(problem, result, ja) {
  const graphic = element('div', 'change-graphic');
  function card(kind, label, copy) {
    const block = element('div', `change-card ${kind}`);
    block.append(element('span', 'change-label', label), element('strong', '', copy));
    return block;
  }
  const input = card('problem', ja ? '問題' : 'Problem', problem);
  const output = card('result', ja ? '記録された結果' : 'Captured outcome', result);
  const track = element('div', 'change-track');
  track.setAttribute('aria-hidden', 'true');
  track.append(element('span', 'change-arrow', '→'), element('span', 'change-token'));
  graphic.append(input, track, output);
  return graphic;
}

function animateChange(graphic) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const source = graphic.querySelector('.change-card.problem');
  const destination = graphic.querySelector('.change-card.result');
  const token = graphic.querySelector('.change-token');
  for (const piece of [source, token, destination]) {
    piece.getAnimations().forEach(animation => animation.cancel());
  }
  const from = source.getBoundingClientRect();
  const to = destination.getBoundingClientRect();
  const track = token.parentElement.getBoundingClientRect();
  const stacked = Math.abs(from.y - to.y) > 8;
  const start = stacked
    ? { x: track.width / 2 - 5, y: from.bottom - track.top }
    : { x: from.right - track.left, y: track.height / 2 - 5 };
  const end = stacked
    ? { x: start.x, y: to.top - track.top - 10 }
    : { x: to.left - track.left - 10, y: start.y };
  source.animate([{ outlineColor: '#b56824' }, { outlineColor: 'transparent' }], { duration: 400 });
  token.animate([
    { transform: `translate(${start.x}px,${start.y}px)`, opacity: 1 },
    { transform: `translate(${end.x}px,${end.y}px)`, opacity: 1 },
    { transform: `translate(${end.x}px,${end.y}px)`, opacity: 0 },
  ], { delay: 180, duration: 580, easing: 'ease-in-out' });
  destination.animate([
    { backgroundColor: '#c8e8d5', outlineColor: '#227153' },
    { backgroundColor: '#edf7ef', outlineColor: 'transparent' },
  ], { delay: 650, duration: 450 });
}

let replayData;

function evidenceReplay(item) {
  const ja = language === 'ja';
  const label = (en, jp) => ja ? jp : en;
  const localized = pair => pair[ja ? 1 : 0];
  const demo = element('section', 'evidence-replay');
  const heading = element('h3', '', label('Sample run', '実行例'));
  const note = element('p', 'evidence-caption', label('Loading the sample…', '実行例を読み込み中…'));
  demo.append(heading, note);

  function rowsPanel(title, rows, style) {
    const panel = element('section', `evidence-sheet ${style}`);
    const list = element('dl', '');
    for (const row of rows) {
      const entry = element('div', `evidence-entry ${row.state}`);
      entry.append(element('dt', '', localized(row.label)), element('dd', '', localized(row.value)));
      list.append(entry);
    }
    panel.append(element('h4', '', title), list);
    return panel;
  }

  replayData ||= fetch('replays.json', { cache: 'no-cache' }).then(response => {
    if (!response.ok) throw new Error('Sample replay unavailable');
    return response.json();
  });
  replayData.then(data => {
    const sample = data[item.id];
    heading.textContent = localized(sample.title);
    note.textContent = label('From the bundled sample input and captured output.', '同梱のサンプル入力と実行結果に基づきます。');
    const change = changeGraphic(localized(sample.atGlance.problem), localized(sample.atGlance.result), ja);
    const board = element('div', 'evidence-board');
    const outcome = element('div', 'evidence-outcome');
    const lesson = element('p', 'evidence-lesson', localized(sample.lesson));
    const cases = sample.cases || [sample];
    const controls = element('div', 'evidence-controls');
    const result = element('div', 'evidence-result');
    result.id = 'evidence-result';
    result.hidden = true;
    let selectedCase;
    for (const option of cases) {
      const reveal = element('button', 'button primary reveal-outcome', localized(option.trigger));
      reveal.type = 'button';
      reveal.setAttribute('aria-expanded', 'false');
      reveal.setAttribute('aria-controls', 'evidence-result');
      reveal.addEventListener('click', () => {
        const open = result.hidden || selectedCase !== option;
        selectedCase = option;
        result.hidden = !open;
        for (const button of controls.children) {
          button.setAttribute('aria-expanded', String(open && button === reveal));
        }
        if (open) {
          const output = rowsPanel(label('Captured result', '記録された結果'), option.result, 'output');
          result.replaceChildren(output, lesson);
          if (change.isConnected) animateChange(change);
          recordEvent(item.id, 'preview');
        }
      });
      controls.append(reveal);
    }
    outcome.append(controls, result);
    board.append(outcome);
    demo.append(change);
    if (sample.graphic) demo.append(problemInfographic(sample, ja));
    demo.append(board);
  }).catch(() => {
    replayData = undefined;
    note.textContent = label('Could not load the sample. The run report is still available.', '実行例を表示できませんでした。実行レポートをご覧ください。');
  });
  return demo;
}

const reportContexts = {
  'accessibility-review': ['Repair proposals from a sample · Verification steps are recommendations', 'サンプルからの修正案 · 確認手順は提案'],
  'change-review': ['Review of a synthetic change · The proposed server test was not executed', '模擬変更のレビュー · 提案したサーバーテストは未実施'],
  'all-agent-company': ['Captured decision packet · Synthetic order', '記録された判定 · 架空の注文'],
  'contractor-access-cleanup': ['Captured CSV output · Synthetic access records', '記録された CSV · 架空のアクセス記録'],
  'flood-relief-replan': ['Captured local tool output · Fictional disaster exercise', '記録されたローカルツール出力 · 架空の災害訓練'],
  'gemini-decision': ['Live Gemini response · Synthetic report', '実際の Gemini 応答 · 模擬報告'],
  'image-to-ui-verified-lessons': ['Browser test results · Recorded experiment', 'ブラウザテスト結果 · 記録された実験'],
  'invoice-payment-holds': ['Captured reconciliation report · Synthetic invoices', '記録された照合レポート · 架空の請求書'],
  'jev-decision': ['Live Jev response and local checklist output · Synthetic change', '実際の Jev 応答とローカルチェックリスト · 模擬変更'],
  'night-shift': ['Recorded playthrough · Live local Laya · Fictional game', '記録されたプレイ · 実際のローカル Laya · 架空のゲーム'],
  'openai-decision': ['Live OpenAI response · Synthetic report', '実際の OpenAI 応答 · 模擬報告'],
  'paper-study-bloom': ['Recorded model discussion and four executed tests', '記録されたモデルの議論と実行済みの４件のテスト'],
  'robot-cell-recovery-decisions': ['Simulated workcell · Live local Laya · Simulated Jev, OpenAI, and Gemini responses', '模擬作業セル · 実際のローカル Laya · Jev、OpenAI、Gemini の応答はシミュレーション'],
  'runtime-question-decision': ['Two live local Laya responses · Same synthetic state', 'ローカル Laya の実際の２応答 · 同じ模擬状態'],
  'shipment-customer-escalations': ['Captured contact decisions · Synthetic delivery records', '記録された連絡判定 · 架空の配送記録'],
};

function reportInline(parent, source) {
  const tokens = /(`([^`]+)`|\*\*([^*]+)\*\*)/g;
  let start = 0;
  for (const token of source.matchAll(tokens)) {
    parent.append(source.slice(start, token.index), element(token[2] ? 'code' : 'strong', '', token[2] || token[3]));
    start = token.index + token[0].length;
  }
  parent.append(source.slice(start));
  return parent;
}

function renderRecordedReport(target, markdown) {
  const lines = markdown.trim().split(/\r?\n/);
  const tableRow = line => line.trim().startsWith('|') && line.trim().endsWith('|');
  const cellValues = line => line.trim().slice(1, -1).split('|').map(cell => cell.trim());
  const bullet = line => /^\s*(?:[-*]|\d+\.)\s+/.test(line);
  const fenced = line => line.trim().startsWith('```');
  for (let index = 0; index < lines.length;) {
    const line = lines[index++];
    if (!line.trim()) continue;
    if (fenced(line)) {
      const source = [];
      while (index < lines.length && !fenced(lines[index])) source.push(lines[index++]);
      index++;
      const block = element('pre', 'recorded-code');
      block.tabIndex = 0;
      block.append(element('code', '', source.join('\n')));
      target.append(block);
    } else if (line.startsWith('#')) {
      target.append(reportInline(element('h4', ''), line.replace(/^#+\s+/, '')));
    } else if (tableRow(line) && index < lines.length && /^\|[\s:|-]+\|$/.test(lines[index].trim())) {
      const table = element('table', 'recorded-table');
      const head = table.createTHead().insertRow();
      for (const value of cellValues(line)) {
        const cell = reportInline(element('th', ''), value);
        cell.scope = 'col';
        head.append(cell);
      }
      index++;
      const body = table.createTBody();
      while (index < lines.length && tableRow(lines[index])) {
        const row = body.insertRow();
        for (const value of cellValues(lines[index++])) reportInline(row.insertCell(), value);
      }
      const frame = element('div', 'recorded-table-frame');
      frame.tabIndex = 0;
      frame.append(table);
      target.append(frame);
    } else if (bullet(line)) {
      const list = element(/^\s*\d+\./.test(line) ? 'ol' : 'ul', '');
      let item = line;
      for (;;) {
        list.append(reportInline(element('li', ''), item.replace(/^\s*(?:[-*]|\d+\.)\s+/, '')));
        if (index >= lines.length || !bullet(lines[index])) break;
        item = lines[index++];
      }
      target.append(list);
    } else {
      const paragraph = [line.trim()];
      while (index < lines.length && lines[index].trim() && !fenced(lines[index]) &&
             !lines[index].startsWith('#') && !tableRow(lines[index]) && !bullet(lines[index])) {
        paragraph.push(lines[index++].trim());
      }
      target.append(reportInline(element('p', ''), paragraph.join(' ')));
    }
  }
}

function recordedEvidence(item) {
  const ja = language === 'ja';
  const section = element('section', 'recorded-evidence');
  section.id = 'recorded-evidence';
  const context = reportContexts[item.id] || ['Captured output · Sample inputs', '記録された出力 · サンプル入力'];
  const source = element('a', 'recorded-source', ja ? '元の実行レポートを開く' : 'Open original run report');
  source.href = `recipes/${item.id}/example-output.md?v=${encodeURIComponent(item.version)}`;
  const body = element('div', 'recorded-evidence-body', ja ? '記録を読み込み中…' : 'Loading the captured report…');
  body.lang = 'en';
  const label = element('p', 'recorded-context', context[ja ? 1 : 0]);
  if (item.id === 'robot-cell-recovery-decisions') label.classList.add('has-simulation');
  section.append(element('h3', '', ja ? '実行の記録' : 'Recorded evidence'), label, body, source);
  fetch(source.href).then(response => {
    if (!response.ok) throw new Error('Report unavailable');
    return response.text();
  }).then(report => {
    body.replaceChildren();
    renderRecordedReport(body, item.id === 'paper-study-bloom' ? report.split('## Captured discussion')[0] : report);
  }).catch(() => {
    body.textContent = ja ? '記録を表示できませんでした。' : 'Could not load the captured report.';
  });
  return section;
}

function studyDiscussion(item) {
  const ja = language === 'ja';
  const label = (en, jp) => ja ? jp : en;
  const chat = element('section', 'study-chat');
  const source = element('a', 'study-chat-source', label('Open the original run report', '元の実行レポートを開く'));
  source.href = `recipes/${item.id}/example-output.md?v=${encodeURIComponent(item.version)}`;
  const messages = element('ol', 'study-messages');
  const status = element('p', 'study-chat-note', label('Loading the transcript…', '議論の記録を読み込み中…'));
  chat.append(
    element('h3', '', label('The study group discussion', '輪読会の議論')),
    element('p', 'study-chat-note', label(
      'Three messages captured before the implementer started. Shown in the original English.',
      '実装前に記録された３つの発言です。英語の原文を表示しています。',
    )),
    status, messages, source,
  );

  const turns = [
    ['PaperReader opening', 'PaperReader', 'PR', label('Explains the paper', '論文を説明')],
    ['DesignReviewer critique', 'DesignReviewer', 'DR', label('Challenges the design', '設計に問いかける')],
    ['PaperReader reply', 'PaperReader', 'PR', label('Answers the challenge', '質問に回答')],
  ];
  fetch(source.href).then(response => {
    if (!response.ok) throw new Error('Transcript unavailable');
    return response.text();
  }).then(markdown => {
    const transcript = markdown.split(/^## Captured discussion\s*$/m)[1];
    const entries = new Map(Array.from(transcript?.matchAll(/^### ([^\n]+)\n([\s\S]*?)(?=^#{2,3} |$\n?(?![\s\S]))/gm) || [],
      entry => [entry[1].trim(), entry[2].trim()]));
    if (!turns.every(([key]) => entries.get(key))) throw new Error('Incomplete transcript');

    for (const [key, speaker, initials, action] of turns) {
      const turn = element('li', `study-message ${initials.toLowerCase()}`);
      const avatar = element('span', 'study-avatar', initials);
      avatar.setAttribute('aria-hidden', 'true');
      const bubble = element('div', 'study-bubble');
      const meta = element('p', 'study-meta');
      meta.append(element('strong', '', speaker), element('span', '', action));
      const quote = element('p', 'study-quote', entries.get(key).replace(/\*\*([^*]+)\*\*/g, '$1'));
      quote.lang = 'en';
      bubble.append(meta, quote);
      turn.append(avatar, bubble);
      messages.append(turn);
    }
    status.remove();
    const handoff = element('div', 'study-handoff');
    handoff.append(
      element('h4', '', label('Design handed to Implementer', '実装役に渡した設計')),
      element('p', '', label(
        'The reader confirmed the reviewer’s collision case: a set bit means possible membership, and only the exact lookup can confirm it. The implementation brief also required skipping that lookup when the precheck is negative.',
        '読解役はレビュー役の衝突例を確認しました。ビットが立っていても一致候補であり、完全一致の照合で確定します。実装指示では、事前判定が陰性なら照合を省略することも求めました。',
      )),
      element('p', '', label(
        'The launcher passed this transcript to the third orchestrator. Its generated methods passed all four tests.',
        'ランチャーがこの議論を３つ目のオーケストレーターへ渡しました。生成されたメソッドは４件のテストに合格しました。',
      )),
    );
    chat.insertBefore(handoff, source);
  }).catch(() => {
    status.textContent = label('Could not load the discussion. Open the run report below.', '議論を表示できませんでした。下の実行レポートをご覧ください。');
  });
  return chat;
}

function floodReplay(item) {
  const ja = language === 'ja';
  const label = (en, jp) => ja ? jp : en;
  const replay = element('section', 'flood-replay');
  replay.setAttribute('aria-label', label('Flood relief run replay', '洪水支援の実行リプレイ'));
  const map = document.createElementNS(svgNamespace, 'svg');
  map.setAttribute('viewBox', '0 0 640 300');
  map.setAttribute('aria-hidden', 'true');
  const headline = element('h3', '', label('What happens when the bridge closes?', '橋が通行止めになると？'));
  const controls = element('div', 'replay-controls');
  const before = element('button', 'button secondary', label('Before closure', '通行止め前'));
  const after = element('button', 'button secondary', label('Close the bridge', '橋を通行止めにする'));
  before.type = after.type = 'button';
  before.disabled = after.disabled = true;
  controls.append(before, after);
  const results = element('div', 'replay-results');
  results.setAttribute('aria-live', 'polite');
  const reason = element('p', 'replay-reason', label('Loading the captured run…', '実行記録を読み込み中…'));
  const report = element('a', 'replay-source', label('Captured run report', '実行レポート'));
  report.href = `recipes/${item.id}/example-output.md?v=${encodeURIComponent(item.version)}`;
  replay.append(headline, element('p', 'replay-caption', label(
    'Two tested runs on a fictional map. Switch scenarios to see where supplies move.',
    '架空の地図で、テスト済みの２つの実行結果を比較できます。',
  )), changeGraphic(
    label('North Bridge closes while shelters still need supplies', '避難所が物資を待つ中、北の橋が通行止めに'),
    label('Trucks reroute, but 55 units remain unmet', '別ルートで配送するが、55 単位が不足'),
    ja,
  ), controls, map, results, reason, report);

  const routes = {
    'North Bridge': { d: 'M100 146 Q224 146 266 65 H500', name: label('North Bridge', '北の橋') },
    'Ridge Lane': { d: 'M100 146 Q220 270 344 235 T500 65', name: label('Ridge Lane', '尾根道') },
    'East Road': { d: 'M100 146 H500', name: label('East Road', '東の道路') },
  };
  const shelters = [
    { name: 'North School', title: label('North School', '北の学校'), y: 65 },
    { name: 'East Hall', title: label('East Hall', '東の集会所'), y: 146 },
    { name: 'Hill Library', title: label('Hill Library', '丘の図書館'), y: 234 },
  ];
  function draw(tag, attrs, name) {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (name) node.textContent = name;
    return node;
  }

  function renderRun(run, closed, animate) {
    before.setAttribute('aria-pressed', String(!closed));
    after.setAttribute('aria-pressed', String(closed));
    map.replaceChildren(draw('path', { d: 'M315 0 Q265 70 332 138 T320 300', class: 'replay-river' }));
    for (const [name, route] of Object.entries(routes)) {
      const blocked = closed && name === 'North Bridge';
      map.append(draw('path', { d: route.d, class: blocked ? 'replay-road replay-closed' : 'replay-road' }));
    }
    if (closed) {
      map.append(draw('text', { x: 313, y: 49, class: 'replay-blocked-label' }, label('× Bridge closed', '× 橋は通行止め')));
    }
    for (const trip of run.trips) {
      const route = routes[trip.road];
      const kind = trip.truck === 'heavy' ? 'heavy' : 'light';
      map.append(draw('path', { d: route.d, class: `replay-trip ${kind}` }));
      if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const truck = draw('circle', { r: 8, class: `replay-truck ${kind}` });
        const motion = draw('animateMotion', { path: route.d, dur: kind === 'heavy' ? '1.2s' : '1.8s', fill: 'freeze', begin: 'indefinite' });
        truck.append(motion);
        map.append(truck);
        motion.beginElement();
      }
    }
    map.append(
      draw('circle', { cx: 100, cy: 146, r: 13, class: 'replay-node' }),
      draw('text', { x: 100, y: 122, 'text-anchor': 'middle' }, label('Warehouse', '倉庫')),
    );
    for (const site of shelters) {
      map.append(
        draw('circle', { cx: 500, cy: site.y, r: 8, class: 'replay-node' }),
        draw('text', { x: 515, y: site.y + 5 }, site.title),
      );
    }
    const delivered = run.trips.reduce((total, trip) => total + trip.units, 0);
    const unmet = Object.values(run.unmet).reduce((total, units) => total + units, 0);
    const numbers = element('div', 'replay-numbers');
    for (const [value, title] of [
      [delivered, label('units delivered', '配送済み')],
      [unmet, label('units unmet', '不足')],
      [run.remaining_stock, label('units at warehouse', '倉庫の残量')],
    ]) {
      const stat = element('div', 'replay-stat');
      stat.append(element('strong', '', String(value)), element('span', '', title));
      numbers.append(stat);
    }
    const trips = element('ul', 'replay-trip-list');
    for (const trip of run.trips) {
      const truck = trip.truck === 'heavy' ? label('Heavy truck', '大型車') : label('Light truck', '小型車');
      const site = shelters.find(site => site.name === trip.site).title;
      trips.append(element('li', trip.truck, `${truck} → ${site} · ${routes[trip.road].name} · ${trip.units}`));
    }
    const short = shelters.filter(site => run.unmet[site.name])
      .map(site => `${site.title} ${run.unmet[site.name]}`).join(' / ');
    results.replaceChildren(numbers, trips, element('p', 'replay-short', `${label('Still short', '不足している避難所')}: ${short}`));
    reason.textContent = closed
      ? label('The 09:00 closure overrides the stale reopening report. Only the light truck can use Ridge Lane. The verifier also rejected a test plan that tried the closed bridge.',
        '09:00 の通行止めが古い再開報告より優先されます。尾根道を使えるのは小型車だけです。検証役は、閉鎖された橋を使うテスト計画も却下しました。')
      : label('The heavy truck crosses North Bridge with 70 units. Intake counts the duplicate North School request only once.', '大型車は北の橋を渡って 70 単位を運びます。北の学校の重複した要請は１件として扱います。');
  }

  fetch(report.href).then(response => {
    if (!response.ok) throw new Error('Report unavailable');
    return response.text();
  }).then(markdown => {
    const runs = Array.from(markdown.matchAll(/```json\s+([\s\S]*?)```/g), match => JSON.parse(match[1]));
    if (runs.length !== 2) throw new Error('Expected two captured runs');
    renderRun(runs[0], false, false);
    [before, after].forEach((button, index) => {
      button.disabled = false;
      button.addEventListener('click', () => {
        renderRun(runs[index], index === 1, true);
        recordEvent(item.id, 'preview');
      });
    });
  }).catch(() => {
    reason.textContent = label('Could not load the replay. The run report is available below.', 'リプレイを読み込めませんでした。下の実行レポートをご確認ください。');
  });
  return replay;
}

function recipeGuide(localized) {
  const ja = language === 'ja';
  const guide = element('section', 'recipe-guide');
  guide.append(
    element('h3', '', ja ? '仕組み' : 'How it works'),
    element('p', 'recipe-how', localized.how),
    element('h4', 'recipe-walkthrough-title', ja ? 'サンプルを追う' : 'Walk through the sample'),
    element('p', 'recipe-how recipe-walkthrough', localized.walkthrough),
    element('h3', '', ja ? '使う場面' : 'When to use it'),
    element('p', 'recipe-when', localized.when),
  );
  return guide;
}

function updateSelection(initialPreview) {
  for (const node of graph.querySelectorAll('button')) {
    node.setAttribute('aria-pressed', String(node.dataset.recipes.split(' ').includes(selected)));
  }
  drawEdges();
  for (const card of document.querySelectorAll('.recipe-card')) {
    const link = card.querySelector('a');
    if (card.dataset.recipe === selected) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  const item = catalog.find(recipe => recipe.id === selected);
  detail.replaceChildren();
  if (!item) {
    detail.append(element('p', 'empty', text('clearSearch')));
    return;
  }

  const localized = copy(item);
  const technical = element('div', 'detail-section');
  technical.append(
    element('p', 'requirement', localized.runtime || `${language === 'ja' ? 'ローカル Ollama' : 'Local Ollama'} · ${item.model}`),
    element('div', 'detail-label', text('runFolder')),
    element('pre', 'command', item.command),
  );
  if (item.toolAccess) {
    technical.append(element('p', 'requirement', localized.toolAccess));
  }
  const tagList = element('div', 'recipe-tags');
  tagList.setAttribute('role', 'group');
  tagList.setAttribute('aria-label', language === 'ja' ? '技術・機能タグ' : 'Technology and feature tags');
  for (const id of item.tags) {
    const chip = element('button', 'recipe-tag', tagLabel(id));
    chip.type = 'button';
    chip.setAttribute('aria-pressed', String(tagFilter.value === id));
    chip.addEventListener('click', () => {
      tagFilter.value = tagFilter.value === id ? '' : id;
      filterRecipes();
      tagFilter.focus();
    });
    tagList.append(chip);
  }
  const actions = element('div', 'actions');
  const download = element('a', 'button primary', item.projectFiles ? text('downloadProject') : text('download'));
  const licensed = item.version === 'v0.4.0-alpha.1';
  download.href = `downloads/${item.id}.zip?v=${encodeURIComponent(item.version)}${licensed ? '-mit1' : ''}`;
  download.download = '';
  download.addEventListener('click', () => recordEvent(item.id, 'download'));
  const evidenceLink = element('a', 'button secondary', language === 'ja' ? '実行の記録' : 'Recorded evidence');
  evidenceLink.href = '#recorded-evidence';
  evidenceLink.addEventListener('click', event => {
    event.preventDefault();
    detail.querySelector('#recorded-evidence').scrollIntoView({ block: 'start' });
    recordEvent(item.id, 'preview');
  });
  actions.append(download, evidenceLink);
  const title = element('h2', '', localized.title);
  title.tabIndex = -1;
  const back = element('button', 'back-to-recipes', language === 'ja' ? 'レシピ一覧に戻る' : 'Back to recipes');
  back.type = 'button';
  back.addEventListener('click', () => {
    detail.parentElement.classList.remove('has-selection');
    (document.querySelector('.recipe-card a[aria-current="true"]') || search).focus();
  });
  const summary = element('div', 'recipe-summary');
  summary.append(
    element('span', 'detail-kicker', localized.category),
    title,
    element('h3', 'recipe-what', language === 'ja' ? 'できること' : 'What it does'),
    element('p', 'detail-copy', localized.description),
    element('p', 'recipe-build', `${text('testedBuild')}: ${item.version}`),
  );
  if (licensed) {
    const notice = element('p', 'requirement', language === 'ja'
      ? 'オリジナルのレシピコードと YAML は MIT ライセンスです。Rakitsu 本体には BSL 1.1 が適用され、第三者の素材には個別の利用条件が適用されます。その他のオリジナル素材の権利は Rakitsu Team が留保します。'
      : 'Original recipe code and YAML are MIT licensed. Rakitsu uses BSL 1.1, and third-party terms still apply. All rights reserved by the Rakitsu Team for other original materials.');
    const licenseLink = element('a', '', language === 'ja' ? 'ライセンス全文' : 'Read the license');
    licenseLink.href = 'LICENSE-RECIPES.txt';
    notice.append(' ', licenseLink);
    summary.append(notice);
  }
  summary.append(actions);
  detail.append(back, summary, recipeStory(item));
  if (item.id === 'paper-study-bloom') detail.append(studyDiscussion(item));
  detail.append(item.id === 'flood-relief-replan' ? floodReplay(item) : evidenceReplay(item));
  detail.append(recordedEvidence(item), recipeGuide(localized), tagList, recipePreviews(item, initialPreview), technical);
}

function filterRecipes() {
  detail.parentElement.classList.remove('has-selection');
  render();
}

search.addEventListener('input', filterRecipes);
category.addEventListener('change', filterRecipes);
tagFilter.addEventListener('change', filterRecipes);
languageToggle.addEventListener('click', () => { language = language === 'en' ? 'ja' : 'en'; applyUi(); render(); });
document.addEventListener('keydown', event => {
  if (event.key === '/' && event.target === document.body) {
    event.preventDefault();
    search.focus();
  }
});
new ResizeObserver(drawEdges).observe(graph);

async function init() {
  const response = await fetch('catalog.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Catalog unavailable');
  catalog = await response.json();
  catalogTotal.textContent = catalog.length;
  const requested = new URLSearchParams(location.search).get('recipe');
  if (catalog.some(item => item.id === requested)) {
    selected = requested;
    recordEvent(selected, 'view');
  }
  if (new URLSearchParams(location.search).get('lang') === 'ja') language = 'ja';
  for (const value of [...new Set(catalog.map(item => item.category))].sort()) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = language === 'ja' ? (window.RakitsuJa?.categories?.[value] || value) : value;
    category.append(option);
  }
  const usedTags = new Set(catalog.flatMap(item => item.tags));
  for (const id of [...usedTags].sort((a, b) => tags[a][0].localeCompare(tags[b][0]))) {
    const option = document.createElement('option');
    option.value = id;
    tagFilter.append(option);
  }
  applyUi();
  const preview = new URLSearchParams(location.search).get('preview');
  render(preview);
  if (requested === selected && location.hash === '#detail') {
    if (preview === 'report' || preview === 'guide') recordEvent(selected, 'preview');
    showRecipeDetail();
  }
}

init().catch(() => {
  count.textContent = '';
  graph.replaceChildren(element('p', 'empty', text('couldNotLoad')));
});
