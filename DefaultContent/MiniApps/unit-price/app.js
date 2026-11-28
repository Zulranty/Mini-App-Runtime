'use strict';

const storageKey = 'unit-price.rows.v1';
const initialRows = [{}, {}];
const messages = {
  en: {
    title: 'Price Comparison', clear: 'Clear', add: 'Add product',
    quantity: 'Quantity', price: 'Price', result: 'Price per unit', best: 'Best price',
    loadError: 'Saved products could not be loaded.', saveError: 'Changes could not be saved.'
  },
  ru: {
    title: 'Сравнение цен', clear: 'Очистить', add: 'Добавить товар',
    quantity: 'Количество', price: 'Стоимость', result: 'Цена за единицу', best: 'Лучшая цена',
    loadError: 'Не удалось загрузить сохранённые товары.', saveError: 'Не удалось сохранить изменения.'
  }
};

const cards = document.querySelector('.cards');
const clearButton = document.querySelector('.clear');
const addButton = document.querySelector('.add');
const status = document.querySelector('.storage-status');
const template = document.querySelector('#product');
const rows = [];

let activeLocale;
let text;
let storageError;
let priceFormat;
let smallPriceFormat;
let scientificPriceFormat;

async function applyLauncherLocale() {
  let preferred;
  try {
    preferred = (await window.mini?.locale?.get())?.preferred;
  } catch {
    return; // Keep the browser locale when the runtime locale is unavailable.
  }
  if (preferred === 'ru' || preferred === 'en') applyLocale(preferred);
}

function parseDecimal(value) {
  const decimal = value.trim();
  if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(decimal)) return null;

  const [whole, fraction = ''] = decimal.split(/[.,]/);
  return { digits: BigInt(whole + fraction), scale: 10n ** BigInt(fraction.length) };
}

function updatePrice(row) {
  const quantity = parseDecimal(row.quantity.value);
  const price = parseDecimal(row.price.value);
  const hasQuantity = quantity !== null && quantity.digits > 0n;
  row.quantity.setAttribute('aria-invalid', String(row.quantity.value !== '' && !hasQuantity));
  row.price.setAttribute('aria-invalid', String(row.price.value !== '' && price === null));

  if (!hasQuantity || price === null) {
    row.rate = null;
    row.output.value = '—';
    return;
  }

  const numerator = price.digits * quantity.scale;
  const denominator = quantity.digits * price.scale;
  row.rate = { numerator, denominator };
  const amount = Number(numerator) / Number(denominator);
  let format = priceFormat;
  if (amount >= 1e12 || (amount > 0 && amount < 0.0001)) {
    format = scientificPriceFormat;
  } else if (amount > 0 && amount < 0.01) {
    format = smallPriceFormat;
  }
  row.output.value = format.format(amount);
}

function compareRates(left, right) {
  // Cross multiplication preserves ties between decimal inputs even after the display rounds them.
  return left.numerator * right.denominator - right.numerator * left.denominator;
}

function highlightBest() {
  let lowest = null;
  let validCount = 0;
  for (const { rate } of rows) {
    if (!rate) continue;
    validCount++;
    if (!lowest || compareRates(rate, lowest) < 0n) lowest = rate;
  }

  for (const { card, bestLabel, rate } of rows) {
    const best = validCount > 1 && rate !== null && compareRates(rate, lowest) === 0n;
    card.classList.toggle('best', best);
    bestLabel.hidden = !best;
  }
}

function localizeCard(card) {
  card.querySelector('.quantity-label').textContent = text.quantity;
  card.querySelector('.price-label').textContent = text.price;
  card.querySelector('.result-label').textContent = text.result;
  card.querySelector('.best-label').textContent = text.best;
}

function addRow({ quantity = '', price = '' } = {}) {
  const card = template.content.firstElementChild.cloneNode(true);
  localizeCard(card);
  const row = {
    card,
    quantity: card.querySelector('.quantity'),
    price: card.querySelector('.price'),
    output: card.querySelector('output'),
    bestLabel: card.querySelector('.best-label'),
    rate: null
  };
  row.quantity.value = quantity;
  row.price.value = price;
  card.addEventListener('input', () => {
    updatePrice(row);
    highlightBest();
    saveRows();
  });
  updatePrice(row);
  rows.push(row);
  cards.append(card);
  return row;
}

function setStorageError(error) {
  storageError = error;
  status.textContent = error ? text[error] : '';
}

function loadRows() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved === null) return initialRows;
    if (!Array.isArray(saved) || !saved.every(row =>
      typeof row?.quantity === 'string' && row.quantity.length <= 32 &&
      typeof row.price === 'string' && row.price.length <= 32)) {
      throw new TypeError('Invalid saved rows');
    }
    return saved.length === 0 ? initialRows : saved;
  } catch {
    setStorageError('loadError');
    return initialRows;
  }
}

function saveRows() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(rows.map(({ quantity, price }) => ({
      quantity: quantity.value,
      price: price.value
    }))));
    setStorageError(null);
  } catch {
    setStorageError('saveError');
  }
}

function applyLocale(locale) {
  if (locale === activeLocale) return;
  activeLocale = locale;
  text = messages[locale];
  priceFormat = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  smallPriceFormat = new Intl.NumberFormat(locale, { maximumSignificantDigits: 4 });
  scientificPriceFormat = new Intl.NumberFormat(locale, { notation: 'scientific', maximumSignificantDigits: 4 });

  document.documentElement.lang = locale;
  document.title = text.title;
  document.querySelector('h1').textContent = text.title;
  clearButton.textContent = text.clear;
  addButton.setAttribute('aria-label', text.add);
  setStorageError(storageError);

  for (const row of rows) {
    localizeCard(row.card);
    updatePrice(row);
  }
}

function start() {
  applyLocale(navigator.language.split('-')[0] === 'ru' ? 'ru' : 'en');
  for (const row of loadRows()) addRow(row);
  highlightBest();

  clearButton.addEventListener('click', () => {
    rows.length = 0;
    cards.replaceChildren();
    for (const row of initialRows) addRow(row);
    saveRows();
    window.scrollTo(0, 0);
  });
  addButton.addEventListener('click', () => {
    const row = addRow();
    saveRows();
    row.price.focus({ preventScroll: true });
    row.card.scrollIntoView({ block: 'nearest' });
  });
  clearButton.disabled = false;
  addButton.disabled = false;
  void applyLauncherLocale();
}

start();
