const form = document.getElementById("productForm");
const list = document.getElementById("productList");
const count = document.getElementById("productCount");

let products = [];

function renderProducts() {
  list.replaceChildren();
  count.textContent = products.length;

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

async function loadProducts() {
  const response = await fetch("/api/products");
  if (!response.ok) throw new Error("Could not load products");

  const data = await response.json();
  products = data.products;
  renderProducts();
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

loadProducts().catch((error) => {
  console.error(error);
  alert("Database is not connected yet.");
});
