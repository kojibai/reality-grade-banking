const ignoredWords = new Set([
  'a', 'an', 'and', 'are', 'can', 'do', 'does', 'for', 'from', 'how', 'i', 'in',
  'is', 'it', 'me', 'my', 'of', 'on', 'please', 'show', 'that', 'the', 'to',
  'up', 'use', 'want', 'what', 'when', 'where', 'with', 'you', 'your',
]);

const relatedWords = [
  ['appointment', 'availability', 'booking', 'calendar', 'schedule'],
  ['catalog', 'product', 'shop', 'store', 'storefront'],
  ['agent', 'assistant', 'twin'],
  ['setup', 'configure', 'set', 'setting'],
  ['bill', 'invoice', 'checkout'],
  ['backup', 'recover', 'restore'],
  ['caption', 'subtitle', 'transcript'],
];

function searchWords(value) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function sameWord(a, b) {
  return a === b || (a.length >= 4 && b.startsWith(a)) || (b.length >= 4 && a.startsWith(b));
}

function wordOptions(word) {
  return relatedWords.find(group => group.some(option => sameWord(option, word))) ?? [word];
}

function closeHiddenFilm(card) {
  for (const disclosure of card.querySelectorAll('details[open]')) {
    disclosure.querySelector('video')?.pause();
    disclosure.open = false;
  }
}

let active;

export function init(library = document.querySelector('[data-film-library]')) {
  if (!library || active?.library === library) return;
  const form = library.querySelector('[data-film-search]');
  const input = form?.querySelector('input[type="search"]');
  const clear = form?.querySelector('button[type="reset"]');
  const status = form?.querySelector('[role="status"]');
  if (!input || !clear || !status) return;

  active?.stop();
  const controller = new AbortController();
  const stop = () => {
    controller.abort();
    if (active?.library === library) active = undefined;
  };
  active = {library, stop};
  const options = {signal: controller.signal};
  const categoryLinks = Array.from(library.querySelectorAll('[data-film-category]'));
  const groups = Array.from(library.querySelectorAll('[data-film-group]')).map(group => ({
    group,
    category: group.id,
    cards: Array.from(group.querySelectorAll('[data-film-key]')).map(card => ({
      card,
      file: card.dataset.filmKey,
      words: searchWords([card.dataset.filmTitle, card.dataset.filmKeywords, group.dataset.filmGroup].join(' ')),
    })),
  }));
  let category = '';
  let searchIndex;
  let indexRequest;

  function render() {
    const query = input.value.trim();
    const terms = searchWords(query).filter(word => !ignoredWords.has(word));
    const wanted = (terms.length ? terms : searchWords(query)).map(wordOptions);
    clear.hidden = !query;
    let count = 0;
    for (const {group, category: groupCategory, cards} of groups) {
      let visible = 0;
      for (const {card, file, words} of cards) {
        const transcript = searchIndex?.get(file) ?? [];
        const match = (!category || category === groupCategory) && wanted.every(alternatives =>
          alternatives.some(term => words.some(word => sameWord(term, word)) || transcript.some(word => sameWord(term, word))),
        );
        if (!match && !card.hidden) closeHiddenFilm(card);
        card.hidden = !match;
        visible += Number(match);
      }
      group.hidden = visible === 0;
      count += visible;
    }
    for (const link of categoryLinks) {
      if (link.dataset.filmCategory === category) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    status.textContent = query && indexRequest && !searchIndex
      ? 'Searching captions…'
      : query || category
        ? count === 0 ? 'No matching films. Try a different phrase or category.' : `${count} ${count === 1 ? 'film' : 'films'}`
        : '';
  }

  function updateQuery() {
    if (searchWords(input.value).length && !indexRequest && !searchIndex) {
      indexRequest = fetch(library.dataset.filmIndex, options)
        .then(response => {
          if (!response.ok) throw Error('Film index unavailable');
          return response.json();
        })
        .then(entries => {
          searchIndex = new Map(Object.entries(entries).map(([file, text]) => [file, searchWords(text)]));
        })
        .catch(() => {})
        .finally(() => {
          indexRequest = undefined;
          if (library.isConnected && !controller.signal.aborted) render();
        });
    }
    render();
  }

  function syncCategory() {
    if (!library.isConnected) return stop();
    category = categoryLinks.find(link => link.hash === location.hash)?.dataset.filmCategory ?? '';
    render();
  }

  form.addEventListener('input', updateQuery, options);
  form.addEventListener('submit', event => event.preventDefault(), options);
  form.addEventListener('reset', event => {
    event.preventDefault();
    input.value = '';
    input.focus();
    render();
  }, options);
  window.addEventListener('hashchange', syncCategory, options);
  syncCategory();
  form.inert = false;
  return stop;
}
