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
let clickStats = new Map();
let signupStats = new Map();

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


    const clicks = document.createElement("p");
    clicks.textContent = `Tracked clicks: ${clickStats.get(String(campaign.id)) || 0} · Signups: ${signupStats.get(String(campaign.id)) || 0}`;

    const trackingLink = document.createElement("a");
    trackingLink.href = `/t/${campaign.id}`;
    trackingLink.target = "_blank";
    trackingLink.rel = "noopener noreferrer";
    trackingLink.textContent = `${window.location.origin}/t/${campaign.id}`;

    card.append(name, details, status, clicks, trackingLink);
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

  const analyticsResponse = await fetch("/api/analytics");
  if (!analyticsResponse.ok) throw new Error("Could not load click analytics");

  const analytics = await analyticsResponse.json();
  clickStats = new Map(
    analytics.campaigns.map((item) => [
      String(item.campaign_id),
      Number(item.clicks)
    ])
  );

  signupStats = new Map(
    analytics.campaigns.map((item) => [
      String(item.campaign_id),
      Number(item.signups)
    ])
  );

  document.getElementById("trackedClickCount").textContent =
    analytics.totalClicks;
  document.getElementById("conversionCount").textContent =
    analytics.totalSignups;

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


(async function initContentStudio() {
  const productSelect = document.getElementById("contentProduct");
  const campaignSelect = document.getElementById("contentCampaign");
  const contentForm = document.getElementById("contentForm");
  const output = document.getElementById("contentOutput");
  const titleInput = document.getElementById("contentTitle");
  const saveButton = document.getElementById("saveContent");
  const copyButton = document.getElementById("copyContent");
  const savedList = document.getElementById("savedContentList");

  let generatedText = "";

  async function loadSavedContent() {
    savedList.replaceChildren();
    const campaignId = campaignSelect.value;

    if (!campaignId) return;

    try {
      const response = await fetch(`/api/campaigns/${campaignId}/content`);
      if (!response.ok) throw new Error("Could not load saved versions.");

      const data = await response.json();

      if (!data.variants.length) {
        const empty = document.createElement("p");
        empty.className = "muted";
        empty.textContent = "No saved versions for this campaign yet.";
        savedList.append(empty);
        return;
      }

      data.variants.forEach((variant) => {
        const card = document.createElement("article");
        card.className = "product-item";

        const title = document.createElement("strong");
        title.textContent = variant.title;

        const details = document.createElement("p");
        details.textContent =
          `${variant.language.toUpperCase()} · ${variant.content_type}`;

        const preview = document.createElement("p");
        preview.textContent = variant.content;

        const copy = document.createElement("button");
        copy.type = "button";
        copy.textContent = "Copy Version";
        copy.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(variant.content);
            copy.textContent = "Copied!";
          } catch {
            preview.textContent = variant.content +
              "\n\nClipboard unavailable. Select and copy manually.";
          }
        });

        const edit = document.createElement("button");
        edit.type = "button";
        edit.textContent = "Edit";
        edit.addEventListener("click", async () => {
          const newTitle = prompt("Edit version title:", variant.title);
          if (newTitle === null) return;

          const newContent = prompt("Edit advertising text:", variant.content);
          if (newContent === null) return;

          if (!newTitle.trim() || !newContent.trim()) {
            alert("Title and content cannot be empty.");
            return;
          }

          edit.disabled = true;

          try {
            const response = await fetch(
              `/api/campaigns/${campaignId}/content/${variant.id}`,
              {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  title: newTitle,
                  content: newContent
                })
              }
            );

            const result = await response.json();
            if (!response.ok) {
              throw new Error(result.error || "Could not update version.");
            }

            await loadSavedContent();
          } catch (error) {
            alert(error.message);
          } finally {
            edit.disabled = false;
          }
        });

        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Delete";
        remove.addEventListener("click", async () => {
          if (!confirm(`Delete "${variant.title}" permanently?`)) return;

          remove.disabled = true;

          try {
            const response = await fetch(
              `/api/campaigns/${campaignId}/content/${variant.id}`,
              { method: "DELETE" }
            );

            const result = await response.json();
            if (!response.ok) {
              throw new Error(result.error || "Could not delete version.");
            }

            await loadSavedContent();
          } catch (error) {
            alert(error.message);
            remove.disabled = false;
          }
        });

        card.append(title, details, preview, copy, edit, remove);
        savedList.append(card);
      });
    } catch (error) {
      savedList.textContent = error.message;
    }
  }

  try {
    const [productsResponse, campaignsResponse] = await Promise.all([
      fetch("/api/products"),
      fetch("/api/campaigns")
    ]);

    if (!productsResponse.ok || !campaignsResponse.ok) {
      throw new Error("Could not load products or campaigns.");
    }

    const productsData = await productsResponse.json();
    const campaignsData = await campaignsResponse.json();

    productsData.products.forEach((product) => {
      productSelect.add(new Option(product.name, product.id));
    });

    campaignsData.campaigns.forEach((campaign) => {
      campaignSelect.add(new Option(
        `${campaign.name} — ${campaign.product_name}`,
        campaign.id
      ));
    });

    await loadSavedContent();
  } catch (error) {
    output.textContent = error.message;
  }

  campaignSelect.addEventListener("change", loadSavedContent);

  contentForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const productId = Number(productSelect.value);
    const campaignId = Number(campaignSelect.value);

    const [productsResponse, campaignsResponse] = await Promise.all([
      fetch("/api/products"),
      fetch("/api/campaigns")
    ]);

    if (!productsResponse.ok || !campaignsResponse.ok) {
      output.textContent = "Could not load campaign data.";
      return;
    }

    const productsData = await productsResponse.json();
    const campaignsData = await campaignsResponse.json();

    const product = productsData.products.find(
      (item) => Number(item.id) === productId
    );
    const campaign = campaignsData.campaigns.find(
      (item) => Number(item.id) === campaignId
    );

    if (!product || !campaign || Number(campaign.product_id) !== productId) {
      output.textContent = "Please select a matching product and campaign.";
      return;
    }

    const language = document.getElementById("contentLanguage").value;
    const type = document.getElementById("contentType").value;
    const description = product.description || "A product designed to help its users.";
    const website = product.website;

    const templates = {
      en: {
        social: `${product.name}\n\n${description}\n\nDiscover what it can do for you.\nGet started: ${website}\n\n#${product.name.replace(/[^a-z0-9]/gi, "")} #Technology #Innovation`,
        short: `Looking for a smarter way to reach your goals?\n\nMeet ${product.name}.\n${description}\n\nExplore it today: ${website}`,
        community: `Hello everyone!\n\nWe'd like to introduce ${product.name}.\n\n${description}\n\nIf this sounds useful to you, learn more here: ${website}\n\nWe'd love to hear your feedback!`
      },
      es: {
        social: `${product.name}\n\n${description}\n\nDescubre todo lo que puede ofrecerte.\nEmpieza aquí: ${website}\n\n#${product.name.replace(/[^a-z0-9]/gi, "")} #Tecnología #Innovación`,
        short: `¿Buscas una forma más inteligente de alcanzar tus objetivos?\n\nTe presentamos ${product.name}.\n${description}\n\nDescúbrelo aquí: ${website}`,
        community: `¡Hola a todos!\n\nQueremos presentarles ${product.name}.\n\n${description}\n\nSi les parece útil, pueden conocer más aquí: ${website}\n\n¡Nos encantaría conocer sus opiniones!`
      }
    };

    generatedText = templates[language][type];
    output.textContent = generatedText;
    titleInput.value = `${type} - ${language.toUpperCase()}`;
    saveButton.hidden = false;
    copyButton.hidden = false;
  });

  saveButton.addEventListener("click", async () => {
    const campaignId = campaignSelect.value;
    const title = titleInput.value.trim();

    if (!campaignId || !generatedText || !title) {
      output.textContent = "Select a campaign, generate content and enter a title.";
      return;
    }

    saveButton.disabled = true;

    try {
      const response = await fetch(`/api/campaigns/${campaignId}/content`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          content: generatedText,
          language: document.getElementById("contentLanguage").value,
          content_type: document.getElementById("contentType").value
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save version.");

      output.textContent = "Version saved successfully.";
      await loadSavedContent();
    } catch (error) {
      output.textContent = error.message;
    } finally {
      saveButton.disabled = false;
    }
  });

  copyButton.addEventListener("click", async () => {
    if (!generatedText) return;

    try {
      await navigator.clipboard.writeText(generatedText);
      copyButton.textContent = "Copied!";
    } catch {
      output.textContent = generatedText + "\n\nClipboard unavailable. Select and copy manually.";
    }
  });
})();
