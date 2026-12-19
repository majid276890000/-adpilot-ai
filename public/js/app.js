const form = document.getElementById("productForm");
const list = document.getElementById("productList");
const count = document.getElementById("productCount");

const campaignForm = document.getElementById("campaignForm");
const campaignProduct = document.getElementById("campaignProduct");
const campaignList = document.getElementById("campaignList");
const campaignMessage = document.getElementById("campaignMessage");
const campaignCount = document.querySelector(".stats article:nth-child(2) strong");

let products = [];
let campaigns = [];

function renderProducts() {
  list.replaceChildren();
  count.textContent = products.length;

  const selectedProduct = campaignProduct.value;
  campaignProduct.replaceChildren(new Option("Select product", ""));

  products.forEach((product) => {
    const option = new Option(product.name, product.id);
    campaignProduct.append(option);
  });

  if (products.some((product) => String(product.id) === selectedProduct)) {
    campaignProduct.value = selectedProduct;
  }

  products.forEach((product) => {
    const card = document.createElement("article");
    card.className = "product-item";

    const name = document.createElement("strong");
    name.textContent = product.name;

    const description = document.createElement("p");
    description.textContent = product.description || "No description";

    const link = document.createElement("a");
    link.href = product.website;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Open product";

    card.append(name, description, link);
    list.append(card);
  });
}

function renderCampaigns() {
  campaignList.replaceChildren();
  campaignCount.textContent = campaigns.length;

  if (campaigns.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No campaigns created yet.";
    campaignList.append(empty);
    return;
  }

  campaigns.forEach((campaign) => {
    const card = document.createElement("article");
    card.className = "product-item";

    const name = document.createElement("strong");
    name.textContent = campaign.name;

    const details = document.createElement("p");
    details.textContent =
      `${campaign.product_name} · ${campaign.platform} · ${campaign.language.toUpperCase()}`;

    const status = document.createElement("p");
    status.textContent = `Status: ${campaign.status}`;

    card.append(name, details, status);
    campaignList.append(card);
  });
}

async function loadProducts() {
  const response = await fetch("/api/products");
  if (!response.ok) throw new Error("Could not load products");

  const data = await response.json();
  products = data.products;
  renderProducts();
}

async function loadCampaigns() {
  const response = await fetch("/api/campaigns");
  if (!response.ok) throw new Error("Could not load campaigns");

  const data = await response.json();
  campaigns = data.campaigns;
  renderCampaigns();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const button = form.querySelector("button[type='submit']");
  button.disabled = true;

  try {
    const response = await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: document.getElementById("productName").value.trim(),
        website: document.getElementById("productUrl").value.trim(),
        description: document.getElementById("productDescription").value.trim()
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Save failed");

    form.reset();
    await loadProducts();
    alert("Product saved successfully.");
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
  }
});

campaignForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const button = campaignForm.querySelector("button[type='submit']");
  button.disabled = true;
  campaignMessage.textContent = "";

  try {
    const response = await fetch("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_id: Number(campaignProduct.value),
        name: document.getElementById("campaignName").value.trim(),
        platform: document.getElementById("campaignPlatform").value,
        language: document.getElementById("campaignLanguage").value
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Campaign creation failed");

    document.getElementById("campaignName").value = "";
    await loadCampaigns();
    campaignMessage.textContent = "Campaign created successfully.";
  } catch (error) {
    campaignMessage.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

Promise.all([loadProducts(), loadCampaigns()]).catch((error) => {
  console.error(error);
  campaignMessage.textContent = "Could not load dashboard data. Please refresh.";
});
