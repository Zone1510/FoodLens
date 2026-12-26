const barcodeInput = document.querySelector("#barcode");
const form = document.querySelector("#barcode-form");
const statusBox = document.querySelector("#status");
const resultBox = document.querySelector("#result");
const startButton = document.querySelector("#start-scan");
const stopButton = document.querySelector("#stop-scan");

let scanner = null;
let isScanning = false;

function setStatus(message, isError = false) {
  statusBox.textContent = message;
  statusBox.classList.toggle("error", isError);
}

function clean(value) {
  return String(value ?? "").trim();
}

function formatNutrient(value, unit = "g") {
  const number = Number(value);
  if (!Number.isFinite(number)) return "Not listed";
  return `${number.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit}`;
}

function nutrientValue(nutrients, key, unit) {
  const value = nutrients?.[key];
  return value === undefined || value === null || value === "" ? "Not listed" : formatNutrient(value, unit);
}

function renderProduct(product) {
  const name = clean(product.product_name) || "Name not listed";
  const brand = clean(product.brands) || "Brand not listed";
  const image = clean(product.image_front_url || product.image_url);
  const quantity = clean(product.quantity);
  const nutrients = product.nutriments || {};
  const serving = clean(product.serving_size);
  const ingredients = clean(product.ingredients_text);

  const facts = [
    ["Energy", nutrientValue(nutrients, "energy-kcal", "kcal")],
    ["Protein", nutrientValue(nutrients, "proteins", "g")],
    ["Carbohydrates", nutrientValue(nutrients, "carbohydrates", "g")],
    ["Sugars", nutrientValue(nutrients, "sugars", "g")],
    ["Fat", nutrientValue(nutrients, "fat", "g")],
    ["Saturated fat", nutrientValue(nutrients, "saturated-fat", "g")],
    ["Fiber", nutrientValue(nutrients, "fiber", "g")],
    ["Salt", nutrientValue(nutrients, "salt", "g")]
  ];

  resultBox.innerHTML = "";
  resultBox.hidden = false;

  const top = document.createElement("div");
  top.className = "product-top";
  if (image) {
    const img = document.createElement("img");
    img.className = "product-image";
    img.src = image;
    img.alt = `${name} package`;
    img.onerror = () => img.remove();
    top.appendChild(img);
  }
  const titleArea = document.createElement("div");
  const title = document.createElement("p");
  title.className = "product-title";
  title.textContent = name;
  const maker = document.createElement("p");
  maker.className = "maker";
  maker.textContent = brand + (quantity ? ` · ${quantity}` : "");
  titleArea.append(title, maker);
  if (serving) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = `Serving size: ${serving}`;
    titleArea.appendChild(tag);
  }
  top.appendChild(titleArea);
  resultBox.appendChild(top);

  const grid = document.createElement("div");
  grid.className = "facts";
  facts.forEach(([label, value]) => {
    const card = document.createElement("div");
    card.className = "fact";
    const labelEl = document.createElement("div");
    labelEl.className = "name";
    labelEl.textContent = label;
    const valueEl = document.createElement("div");
    valueEl.className = "value";
    valueEl.textContent = value;
    card.append(labelEl, valueEl);
    grid.appendChild(card);
  });
  resultBox.appendChild(grid);

  if (ingredients) {
    const heading = document.createElement("h4");
    heading.className = "subhead";
    heading.textContent = "Ingredients";
    const text = document.createElement("p");
    text.className = "ingredients";
    text.textContent = ingredients;
    resultBox.append(heading, text);
  } else {
    const note = document.createElement("p");
    note.className = "ingredients";
    note.style.marginTop = "14px";
    note.textContent = "Ingredients were not available in this product record.";
    resultBox.appendChild(note);
  }

  const source = document.createElement("p");
  source.className = "ingredients";
  source.style.marginTop = "14px";
  source.textContent = "Values are shown as provided by the database; check whether they are per serving or per 100 g.";
  resultBox.appendChild(source);
}

async function lookupBarcode(rawBarcode) {
  const code = clean(rawBarcode).replace(/\s+/g, "");
  if (!/^\d{8,14}$/.test(code)) {
    setStatus("Enter a valid barcode number (8–14 digits).", true);
    return;
  }

  barcodeInput.value = code;
  resultBox.hidden = true;
  resultBox.innerHTML = "";
  setStatus("Looking up product…");

  try {
    const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,quantity,serving_size,image_front_url,image_url,ingredients_text,nutriments`;
    const response = await fetch(url);
    if (!response.ok) throw new Error("The food database could not be reached.");
    const data = await response.json();

    if (data.status !== 1 || !data.product) {
      setStatus("We couldn't find that barcode. Try another product or check the number.", true);
      return;
    }

    renderProduct(data.product);
    setStatus("Product found. Review the nutrition facts below.");
    resultBox.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    setStatus(error.message || "Something went wrong. Please try again.", true);
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  lookupBarcode(barcodeInput.value);
});

async function startScanner() {
  if (!window.Html5Qrcode) {
    setStatus("Scanner library didn't load. Use manual barcode entry.", true);
    return;
  }
  if (isScanning) return;

  scanner = new Html5Qrcode("reader");
  try {
    await scanner.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 260, height: 150 }, formatsToSupport: [Html5QrcodeSupportedFormats.EAN_13, Html5QrcodeSupportedFormats.EAN_8, Html5QrcodeSupportedFormats.UPC_A, Html5QrcodeSupportedFormats.UPC_E] },
      (decodedText) => {
        barcodeInput.value = decodedText;
        stopScanner();
        lookupBarcode(decodedText);
      },
      () => {}
    );
    isScanning = true;
    startButton.disabled = true;
    stopButton.disabled = false;
    setStatus("Scanner is on. Point your camera at the product barcode.");
  } catch (error) {
    scanner = null;
    setStatus("Camera couldn't start. Allow camera access and use HTTPS, or enter the barcode manually.", true);
  }
}

async function stopScanner() {
  if (scanner && isScanning) {
    try { await scanner.stop(); } catch (_) {}
    try { scanner.clear(); } catch (_) {}
  }
  scanner = null;
  isScanning = false;
  startButton.disabled = false;
  stopButton.disabled = true;
}

startButton.addEventListener("click", startScanner);
stopButton.addEventListener("click", stopScanner);
