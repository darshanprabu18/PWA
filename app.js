// SmartCanteen PWA - Main Application Script
// Written in plain JavaScript with localStorage persistence

// Safely read JSON from localStorage so old or malformed data never breaks the app
function loadJSON(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
        return fallback;
    }
}

// Escape text before inserting into HTML strings
function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = String(text);
    return div.innerHTML;
}

// Application state loaded from localStorage (compatible with earlier versions)
let cart = loadJSON("cart", []);
let orders = loadJSON("orders", []);
let favorites = loadJSON("favorites", []);
let statusTimers = [];

if (!Array.isArray(cart)) cart = [];
if (!Array.isArray(orders)) orders = [];
if (!Array.isArray(favorites)) favorites = [];

// Group flat cart items [{ name, price }, ...] into [{ name, price, qty }, ...]
function getGroupedCart() {
    const grouped = {};
    cart.forEach(item => {
        if (!item || typeof item.name !== "string") return;
        const price = Number(item.price) || 0;
        if (!grouped[item.name]) {
            grouped[item.name] = { name: item.name, price, qty: 0 };
        }
        grouped[item.name].qty += 1;
    });
    return Object.values(grouped);
}

// Toast Notification Helper
function showToast(text, isWarning = false) {
    const container = document.getElementById("toast-container");
    while (container.children.length >= 2) {
        container.firstElementChild.remove();
    }
    const toast = document.createElement("div");
    toast.className = isWarning ? "toast warning" : "toast";
    toast.textContent = text;
    container.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 2600);
}

// Save and Display Cart
function saveCart() {
    localStorage.setItem("cart", JSON.stringify(cart));
}

function addToCart(name, price, buttonEl) {
    cart.push({ name, price });
    saveCart();
    displayCart(true);

    // Trigger subtle button pulse animation when clicked from a menu card
    if (buttonEl) {
        buttonEl.classList.remove("added");
        void buttonEl.offsetWidth; // Restart CSS animation
        buttonEl.classList.add("added");
    }

    document.getElementById("message").textContent = name + " added to cart!";
    showToast(name + " added to cart!");
}

function removeItem(name) {
    const index = cart.findIndex(item => item.name === name);
    if (index !== -1) {
        cart.splice(index, 1);
        saveCart();
        displayCart();
    }
}

function clearCart() {
    cart = [];
    saveCart();
    displayCart();
    document.getElementById("message").textContent = "Cart cleared!";
    showToast("Cart cleared!");
}

function displayCart(animateBadge = false) {
    const list = document.getElementById("cart-items");
    const groupedItems = getGroupedCart();
    let total = 0;

    groupedItems.forEach(item => {
        total += item.price * item.qty;
    });

    list.innerHTML = groupedItems.map(item => {
        const safeName = escapeHtml(item.name);
        return `
            <li>
                <span class="cart-item-info">${safeName} - ₹${item.price} × ${item.qty}</span>
                <span class="cart-item-controls">
                    <button type="button" class="qty-btn" aria-label="Decrease quantity of ${safeName}" data-action="dec" data-name="${safeName}">−</button>
                    <span class="qty-count">${item.qty}</span>
                    <button type="button" class="qty-btn" aria-label="Increase quantity of ${safeName}" data-action="inc" data-name="${safeName}" data-price="${item.price}">+</button>
                </span>
            </li>`;
    }).join("") || "<li>Your cart is empty.</li>";

    document.getElementById("total").textContent = total;

    // Update sticky header cart badge
    const badge = document.getElementById("header-cart-count");
    badge.textContent = cart.length;
    if (animateBadge) {
        badge.classList.remove("bump");
        void badge.offsetWidth;
        badge.classList.add("bump");
    }
}

// Handle cart + and - buttons cleanly via event delegation
document.getElementById("cart-items").addEventListener("click", event => {
    const btn = event.target.closest("button[data-action]");
    if (!btn) return;

    const name = btn.dataset.name;
    if (btn.dataset.action === "dec") {
        removeItem(name);
    } else if (btn.dataset.action === "inc") {
        addToCart(name, Number(btn.dataset.price));
    }
});

// Sticky Header Cart Shortcut: Smooth scroll to Cart section
document.getElementById("cart-shortcut").addEventListener("click", () => {
    document.getElementById("cart-section").scrollIntoView({ behavior: "smooth" });
});

// Order Confirmation Summary Modal & Placing Orders
function placeOrder() {
    if (cart.length === 0) {
        const msg = "Please add items to your cart!";
        document.getElementById("message").textContent = msg;
        showToast(msg, true);
        return;
    }

    if (!navigator.onLine) {
        const msg = "You are offline. Your cart is saved; order when back online.";
        document.getElementById("message").textContent = msg;
        showToast(msg, true);
        return;
    }

    openOrderModal();
}

function openOrderModal() {
    const groupedItems = getGroupedCart();
    const summaryList = document.getElementById("summary-items");
    let total = 0;

    summaryList.innerHTML = groupedItems.map(item => {
        const subtotal = item.price * item.qty;
        total += subtotal;
        return `
            <li>
                <span>${escapeHtml(item.name)} × ${item.qty}</span>
                <strong>₹${subtotal}</strong>
            </li>`;
    }).join("");

    document.getElementById("summary-total").textContent = total;
    document.getElementById("order-modal").hidden = false;
}

function closeOrderModal() {
    document.getElementById("order-modal").hidden = true;
}

function confirmOrder() {
    if (cart.length === 0) {
        closeOrderModal();
        return;
    }

    // Re-check internet status right before confirming
    if (!navigator.onLine) {
        closeOrderModal();
        const msg = "You are offline. Your cart is saved; order when back online.";
        document.getElementById("message").textContent = msg;
        showToast(msg, true);
        return;
    }

    const orderId = Math.floor(1000 + Math.random() * 9000);
    const items = getGroupedCart();
    const total = items.reduce((sum, item) => sum + item.price * item.qty, 0);

    orders.unshift({
        id: orderId,
        total,
        time: new Date().toLocaleString(),
        status: "Received",
        items
    });
    orders = orders.slice(0, 5);
    localStorage.setItem("orders", JSON.stringify(orders));
    displayHistory();

    cart = [];
    saveCart();
    displayCart();
    closeOrderModal();

    const successMsg = "Order placed successfully! Order ID: " + orderId;
    document.getElementById("message").textContent = successMsg;
    showToast("Order #" + orderId + " placed!");

    startOrderSimulation(orderId);
}

// Close modal on backdrop click or Escape key
document.getElementById("order-modal").addEventListener("click", event => {
    if (event.target.id === "order-modal") {
        closeOrderModal();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !document.getElementById("order-modal").hidden) {
        closeOrderModal();
    }
});

// Simulated Order Status: Received -> Preparing -> Ready
function startOrderSimulation(orderId) {
    // Clear any running timers from a previous order
    statusTimers.forEach(timerId => clearTimeout(timerId));
    statusTimers = [];

    renderOrderTracker(orderId, "Received");

    statusTimers.push(setTimeout(() => {
        updateOrderStatus(orderId, "Preparing");
        renderOrderTracker(orderId, "Preparing");
        showToast("Order #" + orderId + " is now being prepared!");
    }, 2500));

    statusTimers.push(setTimeout(() => {
        updateOrderStatus(orderId, "Ready");
        renderOrderTracker(orderId, "Ready");
        showToast("Order #" + orderId + " is Ready for pickup!");
    }, 5500));
}

function updateOrderStatus(orderId, newStatus) {
    const targetOrder = orders.find(order => order.id === orderId);
    if (targetOrder) {
        targetOrder.status = newStatus;
        localStorage.setItem("orders", JSON.stringify(orders));
        displayHistory();
    }
}

function renderOrderTracker(orderId, currentStatus) {
    const tracker = document.getElementById("order-tracker");
    const steps = ["Received", "Preparing", "Ready"];
    const activeIndex = steps.indexOf(currentStatus);

    tracker.hidden = false;
    document.getElementById("tracker-order-id").textContent = "Order #" + orderId;

    const stepElements = tracker.querySelectorAll(".step");
    const lineElements = tracker.querySelectorAll(".step-line");

    stepElements.forEach((stepEl, index) => {
        stepEl.classList.toggle("done", index < activeIndex);
        stepEl.classList.toggle("active", index === activeIndex);
    });

    lineElements.forEach((lineEl, index) => {
        lineEl.classList.toggle("filled", index < activeIndex);
    });

    const notes = {
        Received: "Order received by the canteen counter.",
        Preparing: "Kitchen is preparing your fresh food...",
        Ready: "Your order is Ready! Please collect it from the counter."
    };
    document.getElementById("tracker-note").textContent = notes[currentStatus] || "";
}

// Order History and Reorder
function displayHistory() {
    const historyList = document.getElementById("history");

    historyList.innerHTML = orders.map(order => {
        const hasItems = Array.isArray(order.items) && order.items.length > 0;
        const itemSummary = hasItems
            ? order.items.map(item => `${escapeHtml(item.name)} ×${item.qty}`).join(", ")
            : "Order details unavailable";
        const statusBadge = order.status
            ? `<span class="status-pill">${escapeHtml(order.status)}</span>`
            : "";
        const reorderButton = hasItems
            ? `<button type="button" class="reorder-btn" onclick="reorder(${Number(order.id)})">Reorder</button>`
            : "";

        return `
            <li>
                <div class="history-meta">
                    <span class="history-title">Order #${escapeHtml(order.id)} ${statusBadge}</span>
                    <span class="history-items">${itemSummary}</span>
                    <span class="history-time">${escapeHtml(order.time)}</span>
                </div>
                <div class="history-actions">
                    <strong>₹${Number(order.total) || 0}</strong>
                    ${reorderButton}
                </div>
            </li>`;
    }).join("") || "<li>No orders yet.</li>";
}

function reorder(orderId) {
    const order = orders.find(entry => entry.id === orderId);
    if (!order || !Array.isArray(order.items) || order.items.length === 0) return;

    order.items.forEach(item => {
        const qty = Number(item.qty) || 1;
        for (let i = 0; i < qty; i++) {
            cart.push({ name: item.name, price: Number(item.price) || 0 });
        }
    });

    saveCart();
    displayCart(true);
    document.getElementById("message").textContent =
        "Items from Order #" + orderId + " added to cart!";
    showToast("Order #" + orderId + " added to cart!");
    document.getElementById("cart-section").scrollIntoView({ behavior: "smooth" });
}

// Favourite Items (Saved in localStorage)
function updateFavoriteButtons() {
    document.querySelectorAll(".card").forEach(card => {
        const name = card.dataset.name;
        const btn = card.querySelector(".fav-btn");
        const isFav = favorites.includes(name);

        btn.textContent = isFav ? "♥" : "♡";
        btn.classList.toggle("active", isFav);
        btn.setAttribute("aria-pressed", String(isFav));
    });
}

function toggleFavorite(name) {
    const index = favorites.indexOf(name);
    if (index === -1) {
        favorites.push(name);
        showToast(name + " added to favourites!");
    } else {
        favorites.splice(index, 1);
        showToast(name + " removed from favourites.");
    }

    localStorage.setItem("favorites", JSON.stringify(favorites));
    updateFavoriteButtons();
    filterMenu();
}

// Search, Category/Favourites Filter, and Sort by Price
let category = "All";
const search = document.getElementById("search");
const sortSelect = document.getElementById("sort");
const menuGrid = document.getElementById("menu-grid");

function filterMenu() {
    const text = search.value.trim().toLowerCase();
    let visibleCount = 0;

    document.querySelectorAll(".card").forEach(card => {
        const name = card.dataset.name.toLowerCase();
        const matchesSearch = name.includes(text);
        const matchesCategory =
            category === "All" ||
            (category === "Favourites" && favorites.includes(card.dataset.name)) ||
            card.dataset.category === category;

        const isVisible = matchesSearch && matchesCategory;
        card.hidden = !isVisible;
        if (isVisible) visibleCount++;
    });

    document.getElementById("empty-menu").hidden = visibleCount > 0;
}

function sortMenu() {
    const mode = sortSelect.value;
    const cards = Array.from(menuGrid.querySelectorAll(".card"));

    cards.sort((a, b) => {
        if (mode === "low-high") {
            return Number(a.dataset.price) - Number(b.dataset.price);
        }
        if (mode === "high-low") {
            return Number(b.dataset.price) - Number(a.dataset.price);
        }
        return Number(a.dataset.order) - Number(b.dataset.order);
    });

    cards.forEach(card => menuGrid.appendChild(card));
    filterMenu();
}

search.addEventListener("input", filterMenu);
sortSelect.addEventListener("change", sortMenu);

document.querySelectorAll("[data-filter]").forEach(button => {
    button.addEventListener("click", () => {
        category = button.dataset.filter;
        document.querySelector(".filters .active").classList.remove("active");
        button.classList.add("active");
        filterMenu();
    });
});

// Dark Mode
const themeButton = document.getElementById("theme");

function setTheme(dark) {
    document.body.classList.toggle("dark", dark);
    themeButton.textContent = dark ? "Light Mode" : "Dark Mode";
    localStorage.setItem("theme", dark ? "dark" : "light");
}

themeButton.addEventListener("click", () => {
    setTheme(!document.body.classList.contains("dark"));
});
setTheme(localStorage.getItem("theme") === "dark");

// Install PWA Button
let installEvent;
const installButton = document.getElementById("install");

window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installEvent = event;
    installButton.hidden = false;
});

installButton.addEventListener("click", () => {
    if (!installEvent) return;
    installEvent.prompt();
    installButton.hidden = true;
});

// Online and Offline Status
function updateStatus() {
    const badge = document.getElementById("status");
    const online = navigator.onLine;
    badge.textContent = online ? "Online" : "Offline";
    badge.classList.toggle("offline", !online);
}

window.addEventListener("online", () => {
    updateStatus();
    showToast("Back online! You can place orders now.");
});

window.addEventListener("offline", () => {
    updateStatus();
    showToast("You are offline. Ordering is paused.", true);
});

// Initial Page Setup
updateStatus();
updateFavoriteButtons();
displayCart();
displayHistory();
filterMenu();

// Register Service Worker
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js")
            .then(() => {
                console.log("Service Worker registered successfully");
            })
            .catch(error => {
                console.log("Registration failed:", error);
            });
    });
}
