// ==========================================
// PAYPILOT AI - CLEAN DASHBOARD SCRIPT
// Existing localStorage data is preserved.
// New invoices are saved to Supabase and localStorage.
// ==========================================

const STORAGE_KEY = "paypilot_invoices";
const PROMISE_KEY = "paypilot_promises";
const CLIENT_STORAGE_KEY = "paypilot_client_profiles";

const SUPABASE_URL = "https://izvmmwirjdychbfbpgge.supabase.co";
const SUPABASE_KEY = "sb_publishable_txL9GQpOXRKJw-U-cCN3og_lIbFER9U";

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
window.paypilotSupabase = supabaseClient;
const authClient = supabaseClient;

let currentBusinessId = null;

// ---------- STORAGE ----------
function readJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value === null ? fallback : value;
  } catch (error) {
    console.error("Could not read local data:", key, error);
    return fallback;
  }
}

function getInvoices() {
  const invoices = readJSON(STORAGE_KEY, []);
  let changed = false;
  invoices.forEach(invoice => {
    if (!invoice.id) {
      invoice.id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
      changed = true;
    }
    if (!invoice.status) {
      invoice.status = "Pending";
      changed = true;
    }
  });
  if (changed) saveInvoices(invoices);
  return invoices;
}

function saveInvoices(invoices) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(invoices));
}

function getPromises() { return readJSON(PROMISE_KEY, []); }
function savePromises(items) { localStorage.setItem(PROMISE_KEY, JSON.stringify(items)); }
function getClientProfiles() { return readJSON(CLIENT_STORAGE_KEY, {}); }
function saveClientProfiles(items) { localStorage.setItem(CLIENT_STORAGE_KEY, JSON.stringify(items)); }

// ---------- HELPERS ----------
function formatMoney(amount) {
  const symbols={USD:"$",PKR:"Rs ",EUR:"€",GBP:"£",AED:"AED ",SAR:"SAR ",INR:"₹",BDT:"৳",CAD:"$",AUD:"$",JPY:"¥"}; const code=window.paypilotCurrency||localStorage.getItem("paypilot_currency")||"USD"; return (symbols[code]||code+" ") + Number(amount || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function isOverdue(invoice) {
  if (invoice.status === "Paid") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(invoice.date || "")) return false;
  const due = new Date(invoice.date + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return due < today;
}

function validDate(value) {
  if (!/^\d{2}-\d{2}-\d{4}$/.test(value || "")) return false;
  const [day, month, year] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day;
}

// Convert the user's DD-MM-YYYY input to ISO for Supabase and date calculations.
function toISODate(value) {
  if (!validDate(value)) return null;
  const [day, month, year] = value.split("-");
  return `${year}-${month}-${day}`;
}

function displayDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return value || "";
  const [year, month, day] = value.split("-");
  return `${day}-${month}-${year}`;
}

function makeCell(value) {
  const cell = document.createElement("td");
  cell.textContent = value;
  return cell;
}

function statusLabel(invoice) {
  return invoice.status === "Paid" ? "Paid" : (isOverdue(invoice) ? "Overdue" : "Pending");
}

function createInvoiceRow(invoice) {
  const row = document.createElement("tr");
  row.dataset.id = invoice.id;
  row.append(makeCell(invoice.client), makeCell(formatMoney(invoice.amount)), makeCell(displayDate(invoice.date)));

  const statusCell = document.createElement("td");
  const badge = document.createElement("span");
  const label = statusLabel(invoice);
  badge.className = "status " + (label === "Paid" ? "paid" : label === "Overdue" ? "overdue" : "pending");
  badge.textContent = label;
  statusCell.appendChild(badge);

  if (invoice.status !== "Paid") {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Mark as Paid";
    button.className = "pay-button";
    button.dataset.id = invoice.id;
    statusCell.appendChild(button);
  }
  row.appendChild(statusCell);
  return row;
}

// ---------- DASHBOARD / INVOICES ----------
function updateDashboard() {
  const invoices = getInvoices();
  const paid = invoices.filter(i => i.status === "Paid").reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const pending = invoices.filter(i => i.status !== "Paid").reduce((sum, i) => sum + Number(i.amount || 0), 0);
  document.getElementById("total-invoices").textContent = invoices.length;
  document.getElementById("pending-amount").textContent = formatMoney(pending);
  document.getElementById("paid-amount").textContent = formatMoney(paid);
  document.getElementById("overdue-invoices").textContent = invoices.filter(isOverdue).length;
}

function renderInvoices() {
  const invoices = getInvoices();
  const recentList = document.getElementById("invoice-list");
  const allList = document.getElementById("all-invoice-list");
  recentList.innerHTML = "";
  allList.innerHTML = "";

  invoices.slice(-5).reverse().forEach(invoice => recentList.appendChild(createInvoiceRow(invoice)));

  const search = (document.getElementById("invoice-search")?.value || "").trim().toLowerCase();
  const filter = document.getElementById("invoice-filter")?.value || "all";
  const sort = document.getElementById("invoice-sort")?.value || "newest";
  let visible = invoices.filter(invoice => {
    const matchesSearch = invoice.client.toLowerCase().includes(search);
    const label = statusLabel(invoice);
    const matchesFilter = filter === "all" || label === filter;
    return matchesSearch && matchesFilter;
  });

  visible.sort((a, b) => {
    if (sort === "oldest") return new Date(a.date) - new Date(b.date);
    if (sort === "highest") return Number(b.amount) - Number(a.amount);
    if (sort === "lowest") return Number(a.amount) - Number(b.amount);
    return new Date(b.date) - new Date(a.date);
  });

  visible.forEach(invoice => allList.appendChild(createInvoiceRow(invoice)));
  const count = document.getElementById("invoice-count");
  if (count) count.textContent = "Showing " + visible.length + " of " + invoices.length + " invoices";
  updateDashboard();
  loadReminderInvoices();
}

async function getBusinessId() {
  if (currentBusinessId) return currentBusinessId;
  const { data: { user }, error: userError } = await authClient.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("Please log in again.");

  const { data, error } = await authClient.from("businesses").select("id").eq("owner_id", user.id).limit(1);
  if (error) throw error;
  if (!data || !data.length) throw new Error("Your business workspace was not found. Please log out and log in again.");
  currentBusinessId = data[0].id;
  return currentBusinessId;
}

async function addInvoice() {
  const client = prompt("Enter client name:");
  if (!client || !client.trim()) return;

  const amount = Number(prompt("Enter invoice amount ($):"));
  if (!Number.isFinite(amount) || amount <= 0) {
    alert("Enter a valid amount.");
    return;
  }

  const dateInput = prompt("Enter due date (DD-MM-YYYY):");
  if (!validDate(dateInput)) {
    alert("Please enter a valid date in DD-MM-YYYY format.");
    return;
  }
  const date = toISODate(dateInput);

  const button = document.getElementById("add-invoice");
  button.disabled = true;
  try {
    const businessId = await getBusinessId();

    let clientId = null;
    const { data: existingClient, error: findClientError } = await authClient
      .from("clients").select("id").eq("business_id", businessId).eq("name", client.trim()).maybeSingle();
    if (findClientError) throw findClientError;

    if (existingClient) {
      clientId = existingClient.id;
    } else {
      const { data: newClient, error: createClientError } = await authClient
        .from("clients").insert({ business_id: businessId, name: client.trim() }).select("id").single();
      if (createClientError) throw createClientError;
      clientId = newClient.id;
    }

    const { data: savedInvoice, error: invoiceError } = await authClient
      .from("invoices")
      .insert({
        business_id: businessId,
        client_id: clientId,
        invoice_number: "PP-" + Date.now(),
        amount: amount,
        currency: "USD",
        due_date: date,
        status: "pending",
        description: ""
      })
      .select("id")
      .single();
    if (invoiceError) throw invoiceError;

    // Keep the dashboard's current local data format while recording the DB id.
    const invoices = getInvoices();
    invoices.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      supabase_id: savedInvoice.id,
      business_id: businessId,
      client: client.trim(),
      amount,
      date,
      status: "Pending"
    });
    saveInvoices(invoices);
    refreshAll();
    alert("Invoice saved successfully!");
  } catch (error) {
    console.error("Invoice save failed:", error);
    alert("Could not save the invoice to Supabase. " + (error.message || "Please try again."));
  } finally {
    button.disabled = false;
  }
}

document.getElementById("add-invoice").addEventListener("click", addInvoice);

document.addEventListener("click", async event => {
  const button = event.target.closest(".pay-button");
  if (!button || !button.dataset.id) return;
  const invoices = getInvoices();
  const invoice = invoices.find(item => item.id === button.dataset.id);
  if (!invoice || invoice.status === "Paid") return;
  if (!confirm("Confirm that this payment has actually been received?")) return;

  button.disabled = true;
  try {
    if (invoice.supabase_id) {
      const { error } = await authClient.from("invoices").update({ status: "paid" }).eq("id", invoice.supabase_id);
      if (error) throw error;
    }
    invoice.status = "Paid";
    saveInvoices(invoices);
    refreshAll();
    alert("Invoice marked as paid!");
  } catch (error) {
    console.error(error);
    alert("Could not update the payment in Supabase: " + (error.message || "Please try again."));
    button.disabled = false;
  }
});

// ---------- CLIENT PROFILES ----------
async function syncClientProfilesFromSupabase() {
  try {
    const businessId = await getBusinessId();
    const { data: rows, error } = await authClient
      .from("clients")
      .select("id,name,email,phone")
      .eq("business_id", businessId);
    if (error) throw error;

    const profiles = getClientProfiles();
    for (const row of (rows || [])) {
      const key = String(row.name || "").trim().toLowerCase();
      if (!key) continue;
      const local = profiles[key] || { email: "", phone: "" };

      // Preserve locally saved contact details if the database is still blank.
      if ((!row.email && local.email) || (!row.phone && local.phone)) {
        const { error: updateError } = await authClient
          .from("clients")
          .update({ email: row.email || local.email || null, phone: row.phone || local.phone || null })
          .eq("id", row.id);
        if (updateError) throw updateError;
      }

      profiles[key] = {
        email: row.email || local.email || "",
        phone: row.phone || local.phone || ""
      };
    }
    saveClientProfiles(profiles);
  } catch (error) {
    console.error("Client profile sync failed:", error);
    // Keep the local profiles available if the network is temporarily unavailable.
  }
}

function renderClients() {
  const container = document.getElementById("clients-list");
  const invoices = getInvoices();
  const profiles = getClientProfiles();
  container.innerHTML = "";
  const clients = [...new Set(invoices.map(i => i.client.trim()))];
  if (!clients.length) {
    container.textContent = "No clients yet. Add your first invoice!";
    return;
  }

  clients.forEach(client => {
    const key = client.toLowerCase();
    const profile = profiles[key] || { email: "", phone: "" };
    const clientInvoices = invoices.filter(i => i.client.trim().toLowerCase() === key);
    const totalPaid = clientInvoices.filter(i => i.status === "Paid").reduce((sum, i) => sum + Number(i.amount || 0), 0);
    const outstanding = clientInvoices.filter(i => i.status !== "Paid").reduce((sum, i) => sum + Number(i.amount || 0), 0);

    const card = document.createElement("article");
    card.className = "client-profile-card";
    const header = document.createElement("div");
    header.className = "client-profile-header";
    const avatar = document.createElement("div");
    avatar.className = "client-avatar";
    avatar.textContent = client.charAt(0).toUpperCase();
    const heading = document.createElement("div");
    const name = document.createElement("h3");
    name.textContent = client;
    const subtitle = document.createElement("p");
    subtitle.textContent = clientInvoices.length + " invoices";
    heading.append(name, subtitle);
    header.append(avatar, heading);

    const contact = document.createElement("div");
    contact.className = "client-contact";
    const email = document.createElement("p");
    email.textContent = "✉ " + (profile.email || "No email added");
    const phone = document.createElement("p");
    phone.textContent = "☎ " + (profile.phone || "No phone added");
    contact.append(email, phone);

    const finance = document.createElement("div");
    finance.className = "client-finance";
    const paidBox = document.createElement("div");
    const paidLabel = document.createElement("span"); paidLabel.textContent = "Total paid";
    const paidValue = document.createElement("strong"); paidValue.textContent = formatMoney(totalPaid); paidValue.className = "green";
    paidBox.append(paidLabel, paidValue);
    const pendingBox = document.createElement("div");
    const pendingLabel = document.createElement("span"); pendingLabel.textContent = "Outstanding";
    const pendingValue = document.createElement("strong"); pendingValue.textContent = formatMoney(outstanding); pendingValue.className = "red";
    pendingBox.append(pendingLabel, pendingValue);
    finance.append(paidBox, pendingBox);

    const editButton = document.createElement("button");
    editButton.className = "client-edit-button";
    editButton.textContent = "Edit Contact Details";
    editButton.addEventListener("click", async () => {
      const newEmail = prompt("Enter client email:", profile.email);
      if (newEmail === null) return;
      const newPhone = prompt("Enter client phone number:", profile.phone);
      if (newPhone === null) return;

      const email = newEmail.trim();
      const phone = newPhone.trim();
      editButton.disabled = true;
      try {
        const businessId = await getBusinessId();
        const { data: clientRow, error: findError } = await authClient
          .from("clients")
          .select("id")
          .eq("business_id", businessId)
          .eq("name", client)
          .maybeSingle();
        if (findError) throw findError;
        if (!clientRow) throw new Error("Client record not found in Supabase. Create an invoice for this client first.");

        const { error: updateError } = await authClient
          .from("clients")
          .update({ email: email || null, phone: phone || null })
          .eq("id", clientRow.id);
        if (updateError) throw updateError;

        const updated = getClientProfiles();
        updated[key] = { email, phone };
        saveClientProfiles(updated);
        renderClients();
        alert("Client profile saved to Supabase!");
      } catch (error) {
        console.error("Client profile save failed:", error);
        alert("Could not save client details to Supabase. " + (error.message || "Please try again."));
      } finally {
        editButton.disabled = false;
      }
    });

    const historyButton = document.createElement("button");
    historyButton.className = "client-history-button";
    historyButton.textContent = "View Invoice History ↓";
    const history = document.createElement("div");
    history.className = "client-invoice-history";
    history.hidden = true;
    clientInvoices.forEach(invoice => {
      const item = document.createElement("div");
      item.className = "client-history-item";
      const details = document.createElement("span");
      details.textContent = formatMoney(invoice.amount) + " · " + displayDate(invoice.date);      const status = document.createElement("span");
      status.textContent = statusLabel(invoice);
      status.className = "status " + (invoice.status === "Paid" ? "paid" : isOverdue(invoice) ? "overdue" : "pending");
      item.append(details, status);
      history.appendChild(item);
    });
    historyButton.addEventListener("click", () => {
      history.hidden = !history.hidden;
      historyButton.textContent = history.hidden ? "View Invoice History ↓" : "Hide Invoice History ↑";
    });
    card.append(header, contact, finance, editButton, historyButton, history);
    container.appendChild(card);
  });
}

// ---------- PAYMENT PROMISES (SUPABASE + LOCAL CACHE) ----------
async function syncPaymentPromisesFromSupabase() {
  const businessId = await getBusinessId();
  const { data: rows, error } = await authClient
    .from("payment_promises")
    .select("id,client_name,amount,promised_date")
    .eq("business_id", businessId)
    .order("created_at", { ascending: false });
  if (error) throw error;

  // If the database is empty, migrate any older locally saved promises once.
  if ((!rows || rows.length === 0) && getPromises().length) {
    const legacy = getPromises();
    const payload = legacy.filter(p => p.client && Number(p.amount) > 0 && toISODate(displayDate(p.date)))
      .map(p => ({
        business_id: businessId,
        client_name: String(p.client),
        amount: Number(p.amount),
        promised_date: /^\d{4}-\d{2}-\d{2}$/.test(p.date || "") ? p.date : toISODate(p.date)
      }));
    if (payload.length) {
      const { error: migrationError } = await authClient.from("payment_promises").insert(payload);
      if (migrationError) throw migrationError;
      const { data: migratedRows, error: reloadError } = await authClient
        .from("payment_promises")
        .select("id,client_name,amount,promised_date")
        .eq("business_id", businessId)
        .order("created_at", { ascending: false });
      if (reloadError) throw reloadError;
      rows.splice(0, rows.length, ...(migratedRows || []));
    }
  }

  const promises = (rows || []).map(row => ({
    id: row.id,
    client: row.client_name,
    amount: Number(row.amount),
    date: row.promised_date
  }));
  savePromises(promises);
}

async function renderPromises() {
  const container = document.getElementById("promises-list");
  if (!container) return;
  const promises = getPromises();
  container.innerHTML = "";

  const addButton = document.createElement("button");
  addButton.textContent = "+ Add payment promise";
  addButton.addEventListener("click", async () => {
    const client = prompt("Enter client name:");
    if (!client || !client.trim()) return;
    const amount = Number(prompt("Enter promised amount ($):"));
    if (!Number.isFinite(amount) || amount <= 0) return alert("Enter a valid amount.");
    const dateInput = prompt("Enter promised payment date (DD-MM-YYYY):");
    if (!validDate(dateInput)) return alert("Enter a valid date in DD-MM-YYYY format.");
    const date = toISODate(dateInput);

    addButton.disabled = true;
    try {
      const businessId = await getBusinessId();
      const { data, error } = await authClient
        .from("payment_promises")
        .insert({
          business_id: businessId,
          client_name: client.trim(),
          amount,
          promised_date: date
        })
        .select("id,client_name,amount,promised_date")
        .single();
      if (error) throw error;

      const updated = getPromises();
      updated.unshift({ id: data.id, client: data.client_name, amount: Number(data.amount), date: data.promised_date });
      savePromises(updated);
      renderPromises();
      alert("Payment promise saved successfully!");
    } catch (error) {
      alert("Could not save payment promise: " + (error.message || "Please try again."));
    } finally {
      addButton.disabled = false;
    }
  });
  container.appendChild(addButton);

  if (!promises.length) {
    const empty = document.createElement("p");
    empty.textContent = "No payment promises added yet.";
    container.appendChild(empty);
    return;
  }

  promises.forEach(promise => {
    const item = document.createElement("div"); item.className = "client-item";
    const name = document.createElement("strong"); name.textContent = promise.client;
    const details = document.createElement("p"); details.textContent = formatMoney(promise.amount) + " · Promised date: " + displayDate(promise.date);
    const remove = document.createElement("button"); remove.textContent = "Remove"; remove.className = "pay-button";
    remove.addEventListener("click", async () => {
      remove.disabled = true;
      try {
        const businessId = await getBusinessId();
        const { error } = await authClient.from("payment_promises").delete().eq("id", promise.id).eq("business_id", businessId);
        if (error) throw error;
        savePromises(getPromises().filter(p => p.id !== promise.id));
        renderPromises();
      } catch (error) {
        remove.disabled = false;
        alert("Could not remove payment promise: " + (error.message || "Please try again."));
      }
    });
    item.append(name, details, remove); container.appendChild(item);
  });
}

// ---------- REPORTS ----------
function renderReports() {
  const container = document.getElementById("report-summary");
  const invoices = getInvoices();
  const total = invoices.reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const paid = invoices.filter(i => i.status === "Paid").reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const pending = total - paid;
  const rate = total ? Math.round(paid / total * 100) : 0;
  container.innerHTML = "";
  [
    ["Total invoiced", formatMoney(total)],
    ["Total collected", formatMoney(paid)],
    ["Total pending", formatMoney(pending)],
    ["Overdue invoices", invoices.filter(isOverdue).length],
    ["Collection rate", rate + "%"]
  ].forEach(([label, value]) => {
    const item = document.createElement("div"); item.className = "client-item";
    const strong = document.createElement("strong"); strong.textContent = label;
    const detail = document.createElement("p"); detail.textContent = value;
    item.append(strong, detail); container.appendChild(item);
  });
}

// ---------- AI PAYMENT REMINDERS ----------
function loadReminderInvoices() {
  const select = document.getElementById("reminder-invoice");
  if (!select) return;
  const previous = select.value;
  select.innerHTML = '<option value="">Choose an invoice</option>';
  getInvoices().filter(i => i.status !== "Paid").forEach(invoice => {
    const option = document.createElement("option");
    option.value = invoice.id;
    option.textContent = invoice.client + " — " + formatMoney(invoice.amount) + (isOverdue(invoice) ? " (Overdue)" : " (Pending)");
    select.appendChild(option);
  });
  if ([...select.options].some(option => option.value === previous)) select.value = previous;
}

document.getElementById("generate-reminder").addEventListener("click", () => {
  const invoice = getInvoices().find(i => String(i.id) === String(document.getElementById("reminder-invoice").value) || String(i.supabase_id||"") === String(document.getElementById("reminder-invoice").value));
  if (!invoice) return alert("Please select an unpaid invoice first.");
  const tone = document.getElementById("reminder-tone").value;
  const late = isOverdue(invoice);
  let message;
  if (tone === "friendly") {
    message = `Hello ${invoice.client},\n\nI hope you're doing well! This is a friendly reminder regarding your invoice of ${formatMoney(invoice.amount)}, due on ${displayDate(invoice.date)}.\n\nCould you please let us know when we can expect the payment?\n\nThank you!`;
  } else if (tone === "firm") {
    message = `Dear ${invoice.client},\n\nOur records indicate that the invoice of ${formatMoney(invoice.amount)}, due on ${displayDate(invoice.date)}, remains unpaid. This payment is ${late ? "overdue" : "pending"}.\n\nWe kindly request that you arrange payment promptly or share an update about the expected payment date.\n\nBest regards`;
  } else {
    message = `Dear ${invoice.client},\n\nThis is a reminder that an invoice of ${formatMoney(invoice.amount)} due on ${displayDate(invoice.date)} is currently outstanding.\n\nKindly arrange payment at your earliest convenience or share an update regarding the expected payment date.\n\nThank you.\n\nBest regards`;
  }
  document.getElementById("reminder-message").value = message;
  document.getElementById("reminder-result").hidden = false;
  document.getElementById("reminder-empty").hidden = true;
});

document.getElementById("copy-reminder").addEventListener("click", async () => {
  const textarea = document.getElementById("reminder-message");
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(textarea.value);
    else { textarea.select(); if (!document.execCommand("copy")) throw new Error("Copy failed"); }
    alert("Payment reminder copied successfully!");
  } catch (error) { alert("Please select and copy the reminder manually."); }
});

document.getElementById("ask-ai").addEventListener("click", () => {
  document.querySelector('[data-page="AI Assistant"]').click();
});

// ---------- NAVIGATION ----------
function refreshAll() {
  renderInvoices();
  renderClients();
  renderPromises();
  renderReports();
}

async function refreshAllWithDatabase() {
  await syncClientProfilesFromSupabase();
  await syncPaymentPromisesFromSupabase();
  refreshAll();
}

document.querySelectorAll("nav a").forEach(link => {
  link.addEventListener("click", event => {
    event.preventDefault();
    document.querySelectorAll("nav a").forEach(item => item.classList.remove("active"));
    document.querySelectorAll(".page-section").forEach(page => page.classList.remove("active"));
    link.classList.add("active");
    const pageId = "page-" + link.dataset.page.toLowerCase().replaceAll(" ", "-");
    document.getElementById(pageId)?.classList.add("active");
    document.getElementById("page-title").textContent = link.dataset.page;
    refreshAll();
  });
});

document.getElementById("view-all").addEventListener("click", () => document.querySelector('[data-page="Invoices"]').click());
document.getElementById("invoice-search").addEventListener("input", renderInvoices);
document.getElementById("invoice-filter").addEventListener("change", renderInvoices);
document.getElementById("invoice-sort").addEventListener("change", renderInvoices);

// ---------- AUTHENTICATION ----------
const authScreen = document.getElementById("auth-screen");
const dashboard = document.querySelector(".app");
const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
const authMessage = document.getElementById("auth-message");

function showLoginScreen() {
  document.body.classList.add("auth-ready");
  document.body.classList.remove("authenticated");
  authScreen.style.setProperty("display", "flex", "important");
  dashboard.style.setProperty("display", "none", "important");
}
function showDashboard() {
  document.body.classList.add("auth-ready");
  document.body.classList.add("authenticated");
  authScreen.style.setProperty("display", "none", "important");
  dashboard.style.removeProperty("display");
}
function showAuthMessage(message) { authMessage.textContent = message || ""; }

async function ensureBusinessWorkspace(user) {
  const { data: businesses, error } = await authClient.from("businesses").select("id").eq("owner_id", user.id).limit(1);
  if (error) throw error;
  if (businesses && businesses.length) {
    currentBusinessId = businesses[0].id;
    return currentBusinessId;
  }
  const businessName = user.user_metadata?.business_name || "My Business";
  const { data, error: createError } = await authClient.from("businesses").insert({ name: businessName, owner_id: user.id }).select("id").single();
  if (createError) throw createError;
  currentBusinessId = data.id;
  return currentBusinessId;
}

function addLogoutButton() {
  if (document.getElementById("paypilot-logout")) return;
  const sidebar = document.querySelector(".sidebar");
  const button = document.createElement("button");
  button.id = "paypilot-logout";
  button.type = "button";
  button.textContent = "Logout";
  button.style.cssText = "margin:20px 15px;padding:12px;border:0;border-radius:9px;background:#6554d9;color:white;cursor:pointer;";
  button.addEventListener("click", async () => {
    const { error } = await authClient.auth.signOut();
    if (error) return alert(error.message);
    currentBusinessId = null;
    button.remove();
    loginForm.style.display = "block";
    signupForm.style.display = "none";
    showAuthMessage("You have logged out.");
    showLoginScreen();
  });
  sidebar.appendChild(button);
}

document.getElementById("show-signup").addEventListener("click", event => {
  event.preventDefault(); loginForm.style.display = "none"; signupForm.style.display = "block"; showAuthMessage("");
});
document.getElementById("show-login").addEventListener("click", event => {
  event.preventDefault(); signupForm.style.display = "none"; loginForm.style.display = "block"; showAuthMessage("");
});

document.getElementById("signup-btn").addEventListener("click", async function() {
  const name = document.getElementById("signup-name").value.trim();
  const email = document.getElementById("signup-email").value.trim();
  const password = document.getElementById("signup-password").value;
  if (!name || !email || password.length < 6) return showAuthMessage("Enter a business name, valid email and password of at least 6 characters.");
  this.disabled = true; this.textContent = "Creating account..."; showAuthMessage("");
  try {
    const { data, error } = await authClient.auth.signUp({ email, password, options: { data: { business_name: name } } });
    if (error) throw error;
    if (data.session && data.user) {
      await ensureBusinessWorkspace(data.user);
      showDashboard(); addLogoutButton(); await refreshAllWithDatabase();
      alert("Your PayPilot AI account is ready!");
    } else {
      showAuthMessage("Account created! Check your email if confirmation is enabled, then log in.");
      signupForm.style.display = "none"; loginForm.style.display = "block";
    }
  } catch (error) { showAuthMessage(error.message || "Could not create account."); }
  finally { this.disabled = false; this.textContent = "Create Account"; }
});

document.getElementById("login-btn").addEventListener("click", async function() {
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  if (!email || !password) return showAuthMessage("Enter your email and password.");
  this.disabled = true; this.textContent = "Logging in..."; showAuthMessage("");
  try {
    const { data, error } = await authClient.auth.signInWithPassword({ email, password });
    if (error) throw error;
    await ensureBusinessWorkspace(data.user);
    showDashboard(); addLogoutButton(); await refreshAllWithDatabase();
  } catch (error) { showAuthMessage(error.message || "Login failed."); }
  finally { this.disabled = false; this.textContent = "Login"; }
});

// ---------- START ----------
(async function startPayPilot() {
  try {
    const { data, error } = await authClient.auth.getSession();
    if (error) throw error;
    if (data.session) {
      await ensureBusinessWorkspace(data.session.user);
      showDashboard(); addLogoutButton(); await refreshAllWithDatabase();
    } else {
      showLoginScreen();
    }
  } catch (error) {
    console.error("Session check:", error);
    showLoginScreen();
    showAuthMessage(error.message || "Please log in to continue.");
  }
})();

console.log("PayPilot AI script loaded successfully.");

// ---------- PHASE 1 DASHBOARD IMPROVEMENTS ----------
(function () {
  const byId = (id) => document.getElementById(id);
  let business = null;
  let logoData = null;
  let logoRemoved = false;
  let logoutConfirmed = false;
  function toast(message, type) {
    const box = byId("toast-container");
    if (!box) return;
    const item = document.createElement("div");
    item.className = "toast " + (type || "success");
    item.textContent = message;
    box.appendChild(item);
    setTimeout(() => item.remove(), 4500);
  }
  window.showToast = toast;
  window.alert = function (message) {
    const text = String(message || "");
    toast(text, /error|fail|invalid|unable|required|must|enter|please|not found/i.test(text) ? "error" : "success");
  };
  function setLoading(show) { const el = byId("app-loading"); if (el) el.hidden = !show; }
  function setBusy(button, busy, label) {
    if (!button) return;
    if (busy) { button.dataset.label = button.textContent; button.disabled = true; button.textContent = label || "Saving..."; }
    else { button.disabled = false; if (button.dataset.label) button.textContent = button.dataset.label; }
  }
  function applyEmptyStates() {
    document.querySelectorAll("tbody").forEach((body) => {
      const rows = Array.from(body.querySelectorAll("tr")).filter((row) => !row.classList.contains("empty-row"));
      const hasData = rows.some((row) => row.textContent.trim());
      if (!hasData && !body.querySelector(".empty-row")) {
        const table = body.closest("table");
        const cols = table ? table.querySelectorAll("th").length || 1 : 1;
        const row = document.createElement("tr"); row.className = "empty-row";
        row.innerHTML = '<td colspan="' + cols + '"><div class="empty-state">Nothing to show yet. Add your first record to get started.</div></td>';
        body.appendChild(row);
      }
      if (hasData) body.querySelectorAll(".empty-row").forEach((row) => row.remove());
    });
    const promises = byId("promises-list");
    if (promises && !promises.querySelector(".empty-state") && /no payment promises/i.test(promises.textContent)) {
      const note = document.createElement("div"); note.className = "empty-state"; note.textContent = "No payment promises yet. Add a promise to track an expected payment."; promises.appendChild(note);
    }
    const report = byId("report-summary");
    if (report && !report.textContent.trim() && !report.querySelector(".empty-state")) {
      report.innerHTML = '<div class="empty-state">No report data yet. Add invoices to see your payment performance.</div>';
    }
    const clients = byId("clients-list");
    if (clients && /no clients/i.test(clients.textContent)) clients.querySelectorAll("p").forEach((p) => p.classList.add("empty-state"));
  }
  function refreshMoney() {
    try { if (typeof refreshAll === "function") refreshAll(); } catch (error) { console.warn(error); }
    setTimeout(applyEmptyStates, 100);
  }
  function fillBusiness(data) {
    business = data || null; logoData = null; logoRemoved = false;
    if (!data) return;
    byId("settings-business-name").value = data.name || "";
    byId("settings-business-address").value = data.address || "";
    byId("settings-contact-email").value = data.contact_email || "";
    byId("settings-contact-phone").value = data.contact_phone || "";
    const currency = data.currency || "USD";
    byId("settings-currency").value = currency;
    window.paypilotCurrency = currency;
    localStorage.setItem("paypilot_currency", currency);
    const workspace = byId("workspace-business-name");
    if (workspace && data.name) workspace.textContent = data.name.toUpperCase();
    const preview = byId("business-logo-preview");
    if (preview) { preview.src = data.logo_url || ""; preview.hidden = !data.logo_url; }
  }
  async function loadSettings() {
    try {
      const userResult = await authClient.auth.getUser();
      const user = userResult.data && userResult.data.user;
      if (!user) { setLoading(false); return; }
      byId("profile-email").value = user.email || "";
      const meta = user.user_metadata || {};
      byId("profile-name").value = meta.display_name || meta.full_name || meta.name || "";
      const result = await authClient.from("businesses").select("id,name,logo_url,address,contact_email,contact_phone,currency").eq("owner_id", user.id).maybeSingle();
      if (result.error) throw result.error;
      if (result.data) { fillBusiness(result.data); refreshMoney(); }
      else byId("business-settings-status").textContent = "No business record was found for this account yet.";
    } catch (error) {
      console.error("Settings load:", error);
      toast(error.message || "Could not load settings.", "error");
    } finally { setLoading(false); }
  }
  const logoInput = byId("business-logo");
  if (logoInput) logoInput.addEventListener("change", () => {
    const file = logoInput.files && logoInput.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast("Please choose an image file for the logo.", "error"); logoInput.value = ""; return; }
    if (file.size > 512 * 1024) { toast("Logo must be 512 KB or smaller.", "error"); logoInput.value = ""; return; }
    const reader = new FileReader();
    reader.onload = () => { logoData = reader.result; logoRemoved = false; const preview = byId("business-logo-preview"); preview.src = logoData; preview.hidden = false; toast("Logo preview ready. Save Business Settings to keep it."); };
    reader.readAsDataURL(file);
  });
  const removeLogo = byId("remove-business-logo");
  if (removeLogo) removeLogo.addEventListener("click", () => { logoData = null; logoRemoved = true; if (logoInput) logoInput.value = ""; const preview = byId("business-logo-preview"); preview.removeAttribute("src"); preview.hidden = true; toast("Logo will be removed when you save."); });
  const saveBusiness = byId("save-business-settings");
  if (saveBusiness) saveBusiness.addEventListener("click", async () => {
    const name = byId("settings-business-name").value.trim();
    const contactEmail = byId("settings-contact-email").value.trim();
    if (!name) { toast("Business name cannot be empty.", "error"); return; }
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) { toast("Please enter a valid contact email.", "error"); return; }
    setBusy(saveBusiness, true, "Saving...");
    try {
      if (!business) await loadSettings();
      if (!business) throw new Error("No business record was found for this account.");
      const userResult = await authClient.auth.getUser();
      const user = userResult.data && userResult.data.user;
      if (!user) throw new Error("Your session has expired. Please log in again.");
      const values = { name, address: byId("settings-business-address").value.trim() || null, contact_email: contactEmail || null, contact_phone: byId("settings-contact-phone").value.trim() || null, currency: byId("settings-currency").value || "USD", logo_url: logoRemoved ? null : (logoData || business.logo_url || null) };
      const result = await authClient.from("businesses").update(values).eq("id", business.id).eq("owner_id", user.id).select("id,name,logo_url,address,contact_email,contact_phone,currency").single();
      if (result.error) throw result.error;
      fillBusiness(result.data);
      byId("business-settings-status").textContent = "Business settings saved.";
      refreshMoney();
      toast("Business settings saved successfully.");
    } catch (error) { console.error(error); toast(error.message || "Could not save business settings.", "error"); }
    finally { setBusy(saveBusiness, false); }
  });
  const saveProfile = byId("save-profile");
  if (saveProfile) saveProfile.addEventListener("click", async () => {
    const name = byId("profile-name").value.trim();
    if (!name) { toast("Display name cannot be empty.", "error"); return; }
    setBusy(saveProfile, true, "Saving...");
    try {
      const result = await authClient.auth.updateUser({ data: { display_name: name, full_name: name } });
      if (result.error) throw result.error;
      byId("profile-status").textContent = "Profile saved.";
      toast("Profile saved successfully.");
    } catch (error) { toast(error.message || "Could not save profile.", "error"); }
    finally { setBusy(saveProfile, false); }
  });
  const changePassword = byId("change-password");
  if (changePassword) changePassword.addEventListener("click", async () => {
    const password = byId("new-password").value;
    const confirmPassword = byId("confirm-password").value;
    if (password.length < 6) { toast("Password must be at least 6 characters.", "error"); return; }
    if (password !== confirmPassword) { toast("Passwords do not match.", "error"); return; }
    setBusy(changePassword, true, "Updating...");
    try {
      const result = await authClient.auth.updateUser({ password });
      if (result.error) throw result.error;
      byId("new-password").value = ""; byId("confirm-password").value = "";
      byId("profile-status").textContent = "Password updated.";
      toast("Password updated successfully.");
    } catch (error) { toast(error.message || "Could not update password.", "error"); }
    finally { setBusy(changePassword, false); }
  });
  document.addEventListener("click", (event) => {
    const settingsLink = event.target.closest('[data-page="Business Settings"]');
    if (settingsLink) setTimeout(loadSettings, 50);
    const logout = event.target.closest("#logout-btn");
    if (logout && !logoutConfirmed) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (confirm("Are you sure you want to log out?")) { logoutConfirmed = true; logout.click(); setTimeout(() => { logoutConfirmed = false; }, 1000); }
    }
  }, true);
  if (authClient.auth.onAuthStateChange) authClient.auth.onAuthStateChange(() => setTimeout(loadSettings, 400));
  setInterval(applyEmptyStates, 2000);
  setTimeout(() => setLoading(false), 8000);
  loadSettings();
})();

// ---------- PHASE 2 INVOICE MANAGEMENT ----------
(function () {
  const byId = (id) => document.getElementById(id);
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (value) => (typeof formatMoney === "function" ? formatMoney(value) : Number(value || 0).toFixed(2));
  const toast2 = (message, type) => { if (window.showToast) window.showToast(message, type); else alert(message); };
  let editingId = null;
  let previewInvoice = null;
  let businessCache = null;
  function totalOf(invoice) { return Number(invoice.total != null ? invoice.total : invoice.amount) || 0; }
  function paidOf(invoice) { if (invoice.amount_paid != null) return Number(invoice.amount_paid) || 0; return String(invoice.status).toLowerCase() === "paid" ? totalOf(invoice) : 0; }
  function balanceOf(invoice) { return Math.max(0, Math.round((totalOf(invoice) - paidOf(invoice)) * 100) / 100); }
  function numberOf(invoice) { return invoice.invoice_number || invoice.number || ("INV-" + String(invoice.id || "000000").slice(-6).toUpperCase()); }
  function computedStatus(invoice) {
    const balance = balanceOf(invoice);
    if (totalOf(invoice) > 0 && balance <= 0.005) return "Paid";
    const due = invoice.date || invoice.due_date;
    if (due && balance > 0 && new Date(due + "T23:59:59") < new Date()) return "Overdue";
    if (paidOf(invoice) > 0) return "Partial";
    return "Pending";
  }
  function fmtDate(value) {
    if (!value) return "-";
    const parts = String(value).slice(0, 10).split("-");
    return parts.length === 3 ? parts[2] + "-" + parts[1] + "-" + parts[0] : String(value);
  }
  function allInvoices() { try { return getInvoices() || []; } catch (error) { return []; } }
  function persistInvoices(list) { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); }
  function nextInvoiceNumber() {
    let max = 0;
    allInvoices().forEach((invoice) => { const match = String(numberOf(invoice)).match(/(\d+)\s*$/); if (match) max = Math.max(max, Number(match[1])); });
    return "INV-" + String(max + 1).padStart(4, "0");
  }
  async function globalNextInvoiceNumber() {
    try { const r = await authClient.rpc("next_invoice_number"); if (!r.error && r.data) return r.data; } catch (e) {}
    return nextInvoiceNumber();
  }
  function getPayments() { try { return JSON.parse(localStorage.getItem("paypilot_payments") || "[]"); } catch (error) { return []; } }
  function persistPayments(list) { localStorage.setItem("paypilot_payments", JSON.stringify(list)); }
  statusLabel = computedStatus;
  isOverdue = function (invoice) { return computedStatus(invoice) === "Overdue"; };
  createInvoiceRow = function (invoice) {
    const row = document.createElement("tr");
    const status = computedStatus(invoice);
    row.innerHTML = "<td>" + esc(numberOf(invoice)) + "</td><td>" + esc(invoice.client || "") + "</td><td>" + esc(money(totalOf(invoice))) + "</td><td>" + esc(fmtDate(invoice.date || invoice.due_date)) + '</td><td><span class="status ' + status.toLowerCase() + '">' + status + "</span></td><td>" + esc(money(balanceOf(invoice))) + '</td><td><div class="invoice-actions">' +
      '<button type="button" data-invoice-action="view" data-id="' + esc(invoice.id) + '">View</button>' +
      '<button type="button" data-invoice-action="edit" data-id="' + esc(invoice.id) + '">Edit</button>' +
      '<button type="button" data-invoice-action="pay" data-id="' + esc(invoice.id) + '">Record Payment</button>' +
      '<button type="button" data-invoice-action="pdf" data-id="' + esc(invoice.id) + '">PDF</button>' +
      '<button type="button" data-invoice-action="share" data-id="' + esc(invoice.id) + '">Share</button>' +
      '<button type="button" data-invoice-action="delete" data-id="' + esc(invoice.id) + '">Delete</button></div></td>';
    return row;
  };
  updateDashboard = function () {
    const list = allInvoices();
    const paid = list.reduce((sum, invoice) => sum + paidOf(invoice), 0);
    const pending = list.reduce((sum, invoice) => sum + balanceOf(invoice), 0);
    const overdue = list.filter((invoice) => computedStatus(invoice) === "Overdue").length;
    const setText = (id, value) => { const el = byId(id); if (el) el.textContent = value; };
    setText("stat-total-invoices", list.length);
    setText("stat-pending-amount", money(pending));
    setText("stat-paid-amount", money(paid));
    setText("stat-overdue", overdue);
    const report = byId("report-summary");
    if (report && list.length) report.innerHTML = '<div class="stats-grid"><div class="stat-card"><span>Total Invoiced</span><strong>' + esc(money(list.reduce((s, i) => s + totalOf(i), 0))) + '</strong></div><div class="stat-card"><span>Collected</span><strong>' + esc(money(paid)) + '</strong></div><div class="stat-card"><span>Outstanding</span><strong>' + esc(money(pending)) + '</strong></div><div class="stat-card"><span>Overdue Invoices</span><strong>' + overdue + "</strong></div></div>";
  };
  renderInvoices = function () {

// ---------- DIRECT TEXT PDF (replaces canvas capture) ----------
(function () {
  function linesFromElement(element) {
    const lines = [];
    const push = (text, size, bold) => { const clean = String(text || "").replace(/\s+/g, " ").trim(); if (clean) lines.push({ text: clean, size: size || 11, bold: !!bold }); };
    element.querySelectorAll("h2").forEach((node) => push(node.textContent, 18, true));
    element.querySelectorAll("p").forEach((node) => String(node.innerText || node.textContent).split("\n").forEach((line) => push(line, 11, false)));
    element.querySelectorAll("h3").forEach((node) => push(node.textContent, 13, true));
    element.querySelectorAll("tr").forEach((row) => push(Array.from(row.querySelectorAll("th,td")).map((cell) => cell.textContent.trim()).join("    "), 11, !!row.querySelector("th")));
    element.querySelectorAll(".invoice-totals div").forEach((row) => push(row.textContent, 11, true));
    if (!lines.length) push(element.textContent, 11, false);
    return lines;
  }
  async function buildPdf(element) {
    if (!element) throw new Error("Invoice document was not found.");
    const JsPdf = window.jspdf && window.jspdf.jsPDF;
    if (!JsPdf) throw new Error("PDF library did not load.");
    const template = element.classList.contains("classic") ? "classic" : element.classList.contains("modern") ? "modern" : "professional";
    const pdf = new JsPdf({ unit: "mm", format: "a4", orientation: "portrait" });
    if (template === "modern") { pdf.setFillColor(65, 105, 225); pdf.rect(0, 0, 210, 14, "F"); }
    else { pdf.setFillColor(23, 35, 60); pdf.rect(0, 0, 210, template === "classic" ? 5 : 8, "F"); }
    const logo = element.querySelector("img");
    let y = 24;
    if (logo && logo.src && logo.src.startsWith("data:image")) { try { pdf.addImage(logo.src, logo.src.includes("png") ? "PNG" : "JPEG", 150, 16, 42, 22); } catch (error) {} }
    pdf.setTextColor(23, 35, 60);
    const canvas = document.createElement("canvas"); canvas.width = 794; canvas.height = 1123;
    const ctx = canvas.getContext("2d"); ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = "#17233c";
    let canvasY = 60;
    linesFromElement(element).forEach((line) => {
      pdf.setFont(template === "classic" ? "times" : "helvetica", line.bold ? "bold" : "normal");
      pdf.setFontSize(line.size);
      const wrapped = pdf.splitTextToSize(line.text, 180);
      wrapped.forEach((part) => {
        if (y > 282) { pdf.addPage(); y = 18; }
        pdf.text(part, 15, y); y += line.size * 0.55 + 2;
        ctx.font = (line.bold ? "bold " : "") + (line.size * 1.6) + "px Arial"; ctx.fillText(part, 45, canvasY); canvasY += line.size * 2.2;
      });
    });
    const blob = pdf.output("blob");
    if (!blob || blob.size < 2000) throw new Error("Generated PDF was empty.");
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let nonWhite = 0; let sampled = 0;
    for (let i = 0; i < data.length; i += 40) { sampled++; if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) nonWhite++; }
    return { blob, canvas, ratio: sampled ? nonWhite / sampled : 0, pages: pdf.getNumberOfPages ? pdf.getNumberOfPages() : 1 };
  }
  function printFallback(element, filename) {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return false;
    printWindow.document.write('<html><head><title>' + filename + '</title><style>body{font-family:Arial,sans-serif;color:#17233c;background:#fff;margin:32px}table{width:100%;border-collapse:collapse}th,td{padding:10px;border-bottom:1px solid #e6ebf5;text-align:left}.invoice-doc-logo{max-width:130px;max-height:70px;object-fit:contain}.invoice-doc-head{display:flex;justify-content:space-between;gap:20px}.invoice-totals{margin-left:auto;max-width:320px}.invoice-totals div{display:flex;justify-content:space-between}</style></head><body>' + element.outerHTML + "</body></html>");
    printWindow.document.close(); setTimeout(() => printWindow.print(), 350); return true;
  }
  window.html2pdf = function () {
    let options = {}; let element = null;
    const worker = { set(value) { options = value || {}; return worker; }, from(value) { element = value; return worker; }, async save() {
      const filename = options.filename || "invoice.pdf";
      try {
        const result = await buildPdf(element);
        const link = document.createElement("a"); link.href = URL.createObjectURL(result.blob); link.download = filename; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 4000); return result;
      } catch (error) { console.error("PDF generation failed:", error); if (window.showToast) window.showToast("PDF download failed. Opening print view instead — choose Save as PDF.", "error"); if (!printFallback(element, filename)) throw error; return null; }
    } };
    return worker;
  };
  window.__paypilotPdfTest = async function () {
    const results = [];
    for (const template of ["professional", "classic", "modern"]) {
      const doc = document.createElement("div"); doc.className = "invoice-doc " + template;
      doc.innerHTML = '<div class="invoice-doc-head"><div><h2>Sample Business</h2><p>123 Main Street<br>billing@example.com</p></div><div><h2>INVOICE</h2><p>PP-TEST-001<br>Issue: 13-12-2026<br>Due: 20-12-2026<br>Status: Pending</p></div></div><h3>Bill To</h3><p>Sample Client</p><table><thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Total</th></tr></thead><tbody><tr><td>Consulting service</td><td>2</td><td>$50.00</td><td>$100.00</td></tr></tbody></table><div class="invoice-totals"><div><span>Total</span><strong>$100.00</strong></div><div><span>Balance</span><strong>$100.00</strong></div></div>';
      const result = await buildPdf(doc);
      const entry = { template, canvasWidth: result.canvas.width, canvasHeight: result.canvas.height, nonWhiteRatio: Number(result.ratio.toFixed(4)), pdfBytes: result.blob.size, pages: result.pages };
      results.push(entry); console.log("PDF_TEST " + JSON.stringify(entry));
    }
    console.log("PDF_TEST_COMPLETE " + JSON.stringify(results));
    return results;
  };
})();
    const list = allInvoices().slice().sort((a, b) => String(b.date || b.due_date || "").localeCompare(String(a.date || a.due_date || "")));
    const recentBody = byId("recent-invoices-body");
    if (recentBody) { recentBody.innerHTML = ""; list.slice(0, 5).forEach((invoice) => recentBody.appendChild(createInvoiceRow(invoice))); }
    const body = byId("invoices-body");
    if (!body) return;
    const search = (byId("invoice-search") ? byId("invoice-search").value : "").trim().toLowerCase();
    const filter = byId("invoice-filter") ? byId("invoice-filter").value : "All";
    const from = byId("invoice-date-from") ? byId("invoice-date-from").value : "";
    const to = byId("invoice-date-to") ? byId("invoice-date-to").value : "";
    const filtered = list.filter((invoice) => {
      const due = String(invoice.date || invoice.due_date || "").slice(0, 10);
      const matchesSearch = !search || String(invoice.client || "").toLowerCase().includes(search) || numberOf(invoice).toLowerCase().includes(search);
      const matchesFilter = filter === "All" || computedStatus(invoice) === filter;
      return matchesSearch && matchesFilter && (!from || due >= from) && (!to || due <= to);
    });
    body.innerHTML = "";

/* Phase 5 Smart Assistant (rule-based, no API key) */
(function(){
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v||'').trim().toLowerCase();const DAY=86400000;
const today=()=>{const d=new Date();d.setHours(0,0,0,0);return d;};
const parseD=s=>{if(!s)return null;const d=new Date(String(s).slice(0,10)+'T00:00:00');return isNaN(d)?null:d;};
const daysDiff=(a,b)=>Math.round((a-b)/DAY);
const isoPlus=n=>{const d=today();d.setDate(d.getDate()+n);return d.toISOString().slice(0,10);};
function invTotal(i){return Number(i.total??i.amount??0)||0;}
function invPaid(i){if(i.amount_paid!=null)return Number(i.amount_paid)||0;return norm(i.status)==='paid'?invTotal(i):0;}
function invBal(i){if(i.balance!=null)return Number(i.balance)||0;return Math.max(0,invTotal(i)-invPaid(i));}
function due(i){return parseD(i.due_date||i.date);}
function overdueDays(i){const d=due(i);return d?Math.max(0,daysDiff(today(),d)):0;}
function openInvoices(){return getInvoices().filter(i=>invBal(i)>0);}
function payments(){try{return JSON.parse(localStorage.getItem('paypilot_payments')||'[]')}catch(e){return[]}}
function promises(){return getPromises().map(p=>({client:p.client||p.client_name||'',amount:Number(p.amount)||0,date:p.date||p.promised_date||'',status:norm(p.status)||'pending'}));}
function profiles(){try{return getClientProfiles()||{}}catch(e){return{}}}
function followUps(){try{return JSON.parse(localStorage.getItem('paypilot_follow_ups')||'[]')}catch(e){return[]}}
function saveFollowUps(l){localStorage.setItem('paypilot_follow_ups',JSON.stringify(l));}
async function bid(){let b=typeof currentBusinessId!=='undefined'?currentBusinessId:null;if(!b&&typeof getBusinessId==='function')b=await getBusinessId();return b;}
function aging(){return [['Current',0,0],['1-7 days',1,7],['8-30 days',8,30],['31-60 days',31,60],['60+ days',61,1e9]].map(([label,lo,hi])=>{const rows=openInvoices().filter(i=>{const d=overdueDays(i);return lo===0?d===0:d>=lo&&d<=hi;});return{label,count:rows.length,amount:rows.reduce((s,i)=>s+invBal(i),0)};});}
function expected(days){const limit=isoPlus(days);return openInvoices().filter(i=>{const d=i.due_date||i.date;return d&&d<=limit;}).reduce((s,i)=>s+invBal(i),0)+promises().filter(p=>p.status==='pending'&&p.date&&p.date<=limit).reduce((s,p)=>s+p.amount,0);}
function clientRisk(name){const invs=getInvoices().filter(i=>norm(i.client)===norm(name));const open=invs.filter(i=>invBal(i)>0);const od=open.filter(i=>overdueDays(i)>0);const missed=promises().filter(p=>norm(p.client)===norm(name)&&p.status==='missed').length;const maxOd=Math.max(0,...od.map(overdueDays));let score=maxOd>60?40:maxOd>30?30:maxOd>7?20:maxOd>0?10:0;score+=Math.min(30,missed*15);if(open.reduce((s,i)=>s+invBal(i),0)>1000)score+=15;if(od.length>1)score+=10;const level=invs.length<2&&!od.length?'Not enough history':score>=45?'High':score>=20?'Medium':'Low';return{score,level,maxOd,missed};}

window.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button');if(!b||!/Save|Record|Schedule|Add Promise|Update/.test(b.textContent))return;document.querySelectorAll('input[data-pp-date]').forEach(function(i){var m=i.value.match(/^(\d{2})-(\d{2})-(\d{4})$/);if(m)i.value=m[3]+'-'+m[2]+'-'+m[1]})},true);

/* Ensure client_id before invoice save */
window.addEventListener('click',async function(e){var b=e.target.closest&&e.target.closest('button');if(!b||b.textContent.trim()!=='Save Invoice'||b.dataset.ppClientReady)return;var modal=b.closest('[id$="-modal"],.modal')||document;var inputs=modal.querySelectorAll('input');var name='';inputs.forEach(function(i){if(/client name/i.test(i.placeholder||''))name=i.value.trim()});if(!name)return;e.preventDefault();e.stopImmediatePropagation();try{var bid=await getBusinessId();var q=await authClient.from('clients').select('id').eq('business_id',bid).eq('name',name).maybeSingle();if(!q.data){var ins=await authClient.from('clients').insert({business_id:bid,name:name}).select('id').single();if(ins.error)throw ins.error}var prof={};try{prof=JSON.parse(localStorage.getItem('paypilot_client_profiles')||'{}')}catch(x){}if(!Array.isArray(prof)){prof[name]=prof[name]||{name:name};localStorage.setItem('paypilot_client_profiles',JSON.stringify(prof))}b.dataset.ppClientReady='1';b.click();delete b.dataset.ppClientReady}catch(err){console.error('PP_SAVE_CLIENT',err&&err.code);if(window.showToast)showToast('Could not save invoice. Please check the client and try again.','error')}},true);
function priorityQueue(){return openInvoices().map(i=>{const od=overdueDays(i),bal=invBal(i);const missed=promises().filter(p=>norm(p.client)===norm(i.client)&&p.status==='missed').length;const partial=invPaid(i)>0;const dueSoon=due(i)&&daysDiff(due(i),today())>=0&&daysDiff(due(i),today())<=7;let score=Math.min(50,od)+Math.min(25,bal/100)+missed*15+(partial?5:0)+(dueSoon?10:0);const reasons=[];if(od)reasons.push(od+' days overdue');if(dueSoon)reasons.push('Due within 7 days');if(missed)reasons.push(missed+' missed promise(s)');if(partial)reasons.push('Partially paid');if(bal>=1000)reasons.push('Large balance');const action=od>60?'Send final notice today':od>30?'Send firm reminder today':od>0?'Send reminder today':dueSoon?'Send friendly reminder':'Schedule follow-up';return{inv:i,score:Math.round(score),reasons,action,next:isoPlus(od>0?0:3)};}).sort((a,b)=>b.score-a.score);}
function recommendations(queue){const recs=[];const top=queue[0];if(top)recs.push('Contact '+top.inv.client+' first: '+formatMoney(invBal(top.inv))+' on '+(top.inv.invoice_number||'invoice')+' ('+top.reasons.join(', ')+'). '+top.action+'.');const missed=promises().filter(p=>p.status==='missed');if(missed.length)recs.push('Follow up '+missed.length+' missed promise(s), starting with '+missed[0].client+' ('+formatMoney(missed[0].amount)+').');const sixty=openInvoices().filter(i=>overdueDays(i)>60);if(sixty.length)recs.push('Send final notice for '+sixty.length+' invoice(s) overdue 60+ days totaling '+formatMoney(sixty.reduce((s,i)=>s+invBal(i),0))+'.');const dt=promises().filter(p=>p.status==='pending'&&p.date===isoPlus(0));if(dt.length)recs.push('Collect '+dt.length+' promise(s) due today totaling '+formatMoney(dt.reduce((s,p)=>s+p.amount,0))+'.');if(!recs.length)recs.push('No urgent follow-ups. Keep monitoring invoices due in the next 7 days.');return recs;}
function clientPatterns(){return [...new Set(getInvoices().map(i=>i.client).filter(Boolean))].map(name=>{const invs=getInvoices().filter(i=>norm(i.client)===norm(name));const late=invs.filter(i=>invBal(i)<=0&&due(i)).map(i=>{const last=payments().filter(p=>String(p.local_invoice_id||p.invoice_id)===String(i.id)||String(p.invoice_id)===String(i.supabase_id||'')).map(p=>parseD(p.paid_at||p.date)).filter(Boolean).sort((a,b)=>b-a)[0];return last?daysDiff(last,due(i)):null;}).filter(v=>v!==null);const pr=promises().filter(p=>norm(p.client)===norm(name));const resolved=pr.filter(p=>p.status==='fulfilled'||p.status==='missed');return{name,total:invs.reduce((s,i)=>s+invTotal(i),0),paid:invs.reduce((s,i)=>s+invPaid(i),0),out:invs.reduce((s,i)=>s+invBal(i),0),avgLate:late.length?Math.round(late.reduce((s,v)=>s+v,0)/late.length):null,onTime:late.length?Math.round(late.filter(v=>v<=0).length/late.length*100):null,partial:invs.filter(i=>invPaid(i)>0&&invBal(i)>0).length,reliability:resolved.length?Math.round(resolved.filter(p=>p.status==='fulfilled').length/resolved.length*100):null,risk:clientRisk(name)};}).sort((a,b)=>b.risk.score-a.risk.score);}
function renderAI(){const page=document.getElementById('page-ai-assistant');if(!page)return;let wrap=document.getElementById('ai-dashboard');if(!wrap){wrap=document.createElement('div');wrap.id='ai-dashboard';wrap.className='ai-wrap';(page.querySelector('.panel')||page).appendChild(wrap);}
const open=openInvoices(),od=open.filter(i=>overdueDays(i)>0),due7=open.filter(i=>due(i)&&daysDiff(due(i),today())>=0&&daysDiff(due(i),today())<=7);
const atRisk=[...new Set(open.map(i=>i.client))].map(clientRisk).filter(r=>r.level==='High'||r.level==='Medium').length;
const fuToday=followUps().filter(f=>f.status!=='done'&&f.date&&f.date<=isoPlus(0)).length;
const card=(l,v,s)=>'<div class="ai-card"><span>'+l+'</span><strong>'+v+'</strong><small>'+s+'</small></div>';
const buckets=aging(),maxB=Math.max(1,...buckets.map(b=>b.amount)),queue=priorityQueue().slice(0,8),patterns=clientPatterns().slice(0,8);
wrap.innerHTML='<div class="ai-grid">'+card('Overdue',formatMoney(od.reduce((s,i)=>s+invBal(i),0)),od.length+' invoice(s)')+card('Due Next 7 Days',formatMoney(due7.reduce((s,i)=>s+invBal(i),0)),due7.length+' invoice(s)')+card('Expected 7 Days',formatMoney(expected(7)),'Invoices + promises')+card('Expected 30 Days',formatMoney(expected(30)),'Invoices + promises')+card('At-Risk Clients',atRisk,'Medium/High risk')+card('Follow-Ups Due',fuToday,'Due today or overdue')+'</div>'
+'<div class="ai-section"><h4>Smart Recommendations</h4>'+recommendations(queue).map(r=>'<div class="ai-rec">✦ <span>'+esc(r)+'</span></div>').join('')+'</div>'
+'<div class="ai-section"><h4>Overdue Aging</h4>'+buckets.map(b=>'<div class="ai-bar-row"><span>'+b.label+'</span><div class="ai-bar"><i style="width:'+Math.round(b.amount/maxB*100)+'%"</i></div><span>'+formatMoney(b.amount)+' · '+b.count+'</span></div>').join('')+'</div>'
+'<div class="ai-section"><h4>Priority Follow-Up Queue</h4><div class="ai-list">'+(queue.length?queue.map(q=>'<div class="ai-item"><div class="ai-item-head"><h5>'+esc(q.inv.client)+' · '+esc(q.inv.invoice_number||('INV-'+String(q.inv.id).slice(-4)))+'</h5><span class="ai-score">Score '+q.score+'</span></div><div class="ai-chips">'+q.reasons.map(r=>'<span class="ai-chip">'+esc(r)+'</span>').join('')+'</div><div class="ai-meta">Balance '+formatMoney(invBal(q.inv))+' · Due '+esc(displayDate(q.inv.due_date||q.inv.date))+'<br><b>Next:</b> '+esc(q.action)+' by '+esc(displayDate(q.next))+'</div><div class="ai-actions"><button class="primary-btn" data-ai-action="remind" data-id="'+esc(q.inv.id)+'">Generate Reminder</button><button class="secondary-btn" data-ai-action="schedule" data-id="'+esc(q.inv.id)+'">Schedule Follow-Up</button></div></div>').join(''):'<div class="empty-state">No open invoices to prioritize.</div>')+'</div></div>'

/* Record Payment authoritative modal */
window.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button');if(!b||b.textContent.trim()!=='Record Payment'||b.disabled)return;e.preventDefault();e.stopImmediatePropagation();var inv=(typeof getInvoices==='function'?getInvoices():[])[0];if(!inv){showToast('No open invoice found.','error');return}var total=Number(inv.total||inv.amount||0),paid=Number(inv.amount_paid||0),bal=Math.max(0,total-paid);var m=document.createElement('div');m.id='pp-record-modal';m.style.cssText='position:fixed;inset:0;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;z-index:99999;padding:16px';m.innerHTML='<div style="background:#fff;border-radius:16px;padding:24px;max-width:420px;width:100%;font-family:Inter,sans-serif"><h3>Record Payment</h3><p>Balance due: $'+bal+'</p><label>Amount</label><input id="pp-pay-amt" type="number" style="width:100%;padding:10px;margin:6px 0 12px"><label>Date (DD-MM-YYYY)</label><input id="pp-pay-date" value="13-12-2026" style="width:100%;padding:10px;margin:6px 0 12px"><label>Note</label><input id="pp-pay-note" style="width:100%;padding:10px;margin:6px 0 16px"><div style="display:flex;gap:10px;justify-content:flex-end"><button id="pp-pay-cancel">Cancel</button><button id="pp-pay-save" style="background:#2563eb;color:#fff;border:0;padding:10px 16px;border-radius:10px">Save Payment</button></div></div>';document.body.appendChild(m);m.querySelector('#pp-pay-cancel').onclick=function(){m.remove()};m.onclick=function(ev){if(ev.target===m)m.remove()};m.querySelector('#pp-pay-save').onclick=async function(){var amt=Number(m.querySelector('#pp-pay-amt').value);if(!amt||amt<=0){showToast('Enter a valid payment amount.','error');return}if(amt>bal){showToast('Payment cannot exceed balance due $'+bal+'.','error');return}var iso=window.parseDateInput(m.querySelector('#pp-pay-date').value);if(!iso){showToast('Please enter a valid date in DD-MM-YYYY format.','error');return}try{var bid=await getBusinessId();var q=await authClient.from('invoices').select('id,total,amount,amount_paid').eq('business_id',bid).eq('invoice_number',inv.invoice_number).single();if(q.error)throw q.error;var row=q.data;var np=Number(row.amount_paid||0)+amt;var nt=Number(row.total||row.amount||0);var nb=Math.max(0,nt-np);var st=nb===0?'paid':'partial';var ins=await authClient.from('payments').insert({business_id:bid,invoice_id:row.id,amount:amt,paid_at:iso,method:null,note:m.querySelector('#pp-pay-note').value});if(ins.error)throw ins.error;var up=await authClient.from('invoices').update({amount_paid:np,balance:nb,status:st}).eq('id',row.id);if(up.error)throw up.error;try{var a=JSON.parse(localStorage.getItem('paypilot_invoices')||'[]');a.forEach(function(i){if(i.invoice_number===inv.invoice_number){i.amount_paid=np;i.balance=nb;i.status=st}});localStorage.setItem('paypilot_invoices',JSON.stringify(a))}catch(x){}m.remove();showToast('Payment recorded','success');setTimeout(function(){location.reload()},600)}catch(err){console.error('PP_PAY',err&&err.code);showToast('Could not record payment. Please try again.','error')}}},true);
+'<div class="ai-section"><h4>Client Payment Patterns</h4><div class="ai-list">'+(patterns.length?patterns.map(p=>'<div class="ai-item"><div class="ai-item-head"><h5>'+esc(p.name)+'</h5><span class="ai-chip risk-'+norm(p.risk.level).split(' ')[0]+'">'+esc(p.risk.level)+(p.risk.level.includes('history')?'':' risk')+'</span></div><div class="ai-meta">Invoiced '+formatMoney(p.total)+' · Paid '+formatMoney(p.paid)+' · Outstanding '+formatMoney(p.out)+'<br>'+(p.avgLate===null?'Average days late: Not enough history':'Average days late: '+p.avgLate+' · On-time: '+p.onTime+'%')+' · Partial payments: '+p.partial+' · Promise reliability: '+(p.reliability===null?'Not enough history':p.reliability+'%')+'</div></div>').join(''):'<div class="empty-state">No client payment history yet.</div>')+'</div></div>'
+'<div class="ai-section" id="ai-followups"></div>';
wrap.querySelectorAll('[data-ai-action]').forEach(b=>b.onclick=()=>{if(b.dataset.aiAction==='remind')selectReminderInvoice(b.dataset.id);else scheduleFollowUp(b.dataset.id);});
renderFollowUps();enhanceReminder();}
function businessName(){const el=document.querySelector('.workspace-name,#workspace-name,.business-name');return (el&&el.textContent.trim())||localStorage.getItem('paypilot_business_name')||'PayPilot AI';}
function reminderText(inv,tone){const od=overdueDays(inv);const pr=promises().find(p=>norm(p.client)===norm(inv.client)&&p.status==='pending');const subject='Payment reminder: '+(inv.invoice_number||'Invoice')+' from '+businessName();const open={Friendly:'Hi '+inv.client+', hope you are doing well. This is a friendly reminder',Professional:'Hello '+inv.client+', this is a reminder',Firm:'Hello '+inv.client+', this payment is now overdue and requires your attention','Final Notice':'FINAL NOTICE: '+inv.client+', immediate payment is required'}[tone]||'Hello '+inv.client;const body=open+' regarding invoice '+(inv.invoice_number||'')+' with a balance of '+formatMoney(invBal(inv))+', due '+displayDate(inv.due_date||inv.date)+(od?' ('+od+' days overdue)':'')+'.'+(pr?' You previously promised payment of '+formatMoney(pr.amount)+' by '+displayDate(pr.date)+'.':'')+' Please arrange payment at your earliest convenience. Thank you, '+businessName()+'.';return{subject,body};}
function selectReminderInvoice(id){const sel=document.getElementById('reminder-invoice');const inv=(typeof getInvoices==='function'?getInvoices():[]).find(i=>String(i.id)===String(id)||String(i.supabase_id||'')===String(id));if(sel&&inv)sel.value=String(inv.supabase_id||inv.id);const gen=document.getElementById('generate-reminder');if(gen)gen.click();const res=document.getElementById('reminder-result');if(res)setTimeout(()=>res.scrollIntoView({block:'center'}),50);}
function recordEvent(inv,text){const list=followUps();list.unshift({id:Date.now(),client:inv.client,invoice_id:inv.supabase_id||null,local_invoice_id:inv.id,date:isoPlus(0),note:text,priority:'Normal',status:'done',history:[{type:text,at:new Date().toISOString()}]});saveFollowUps(list);persistFollowUp(list[0]);}
function enhanceReminder(){const gen=document.getElementById('generate-reminder');if(!gen||gen.dataset.aiEnhanced)return;gen.dataset.aiEnhanced='1';const channel=document.createElement('select');channel.id='reminder-channel';channel.innerHTML='<option>Email</option><option>WhatsApp</option>';const tone=document.getElementById('reminder-tone');if(tone&&tone.parentNode)tone.parentNode.insertBefore(channel,tone.nextSibling);
gen.addEventListener('click',()=>{const sel=document.getElementById('reminder-invoice');const inv=getInvoices().find(i=>String(i.id)===String(sel&&sel.value)||String(i.supabase_id||'')===String(sel&&sel.value));const msg=document.getElementById('reminder-message');const result=document.getElementById('reminder-result');if(!inv||!msg)return;const t=reminderText(inv,tone?tone.value:'Professional');msg.value=(channel.value==='Email'?'Subject: '+t.subject+'\n\n':'')+t.body;if(result)result.style.display='block';recordEvent(inv,'Reminder generated ('+(tone?tone.value:'')+'/'+channel.value+')');let actions=document.getElementById('reminder-draft-actions');if(!actions){actions=document.createElement('div');actions.id='reminder-draft-actions';actions.className='ai-actions';result.appendChild(actions);}const prof=Object.values(profiles()).find(p=>p&&norm(p.name)===norm(inv.client))||{};const email=prof.email||'',phone=String(prof.phone||'').replace(/\D/g,'');actions.innerHTML=(email?'<a class="secondary-btn" target="_blank" href="mailto:'+esc(email)+'?subject='+encodeURIComponent(t.subject)+'&body='+encodeURIComponent(t.body)+'">Open Email Draft</a>':'<button class="secondary-btn" disabled>No client email</button>')+(phone?'<a class="secondary-btn" target="_blank" href="https://wa.me/'+phone+'?text='+encodeURIComponent(t.body)+'">Open WhatsApp Draft</a>':'<button class="secondary-btn" disabled>No client phone</button>');renderFollowUps();},true);}
async function persistFollowUp(f){try{const b=await bid();if(!b)return;const payload={business_id:b,client_name:f.client,invoice_id:f.invoice_id||null,follow_up_date:f.date,note:f.note,priority:f.priority,status:f.status,history:f.history||[]};let res;if(f.supabase_id)res=await authClient.from('follow_ups').update(payload).eq('id',f.supabase_id).eq('business_id',b).select().single();else res=await authClient.from('follow_ups').insert(payload).select().single();if(!res.error&&res.data){f.supabase_id=res.data.id;const list=followUps().map(x=>String(x.id)===String(f.id)?f:x);saveFollowUps(list);}}catch(e){}}
function scheduleFollowUp(invoiceId){const inv=getInvoices().find(i=>String(i.id)===String(invoiceId));if(!inv)return;const date=prompt('Follow-up date (DD-MM-YYYY):',displayDate(isoPlus(3)));if(!date)return;const m=date.match(/^(\d{2})-(\d{2})-(\d{4})$/);if(!m){showToast('Enter date as DD-MM-YYYY.','error');return;}const note=prompt('Follow-up note:','Follow up on '+(inv.invoice_number||'invoice'))||'';const f={id:Date.now(),client:inv.client,invoice_id:inv.supabase_id||null,local_invoice_id:inv.id,date:m[3]+'-'+m[2]+'-'+m[1],note,priority:overdueDays(inv)>30?'High':'Normal',status:'pending',history:[{type:'Scheduled',at:new Date().toISOString()}]};const list=followUps();list.unshift(f);saveFollowUps(list);persistFollowUp(f);renderAI();showToast('Follow-up scheduled.','success');}
function renderFollowUps(){const el=document.getElementById('ai-followups');if(!el)return;const list=followUps().slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
el.innerHTML='<h4>Follow-Ups & History</h4><div class="ai-list">'+(list.length?list.slice(0,12).map(f=>{const state=f.status==='done'?'Completed':f.date<isoPlus(0)?'Overdue':f.date===isoPlus(0)?'Due Today':'Upcoming';return '<div class="ai-item"><div class="ai-item-head"><h5>'+esc(f.client||'Client')+'</h5><span class="ai-chip">'+state+'</span></div><div class="ai-meta">'+esc(displayDate(f.date))+' · '+esc(f.priority||'Normal')+' priority<br>'+esc(f.note||'')+'</div>'+(f.status!=='done'?'<div class="ai-actions"><button class="secondary-btn" data-fu="done" data-id="'+esc(f.id)+'">Mark Done</button><button class="secondary-btn" data-fu="snooze" data-id="'+esc(f.id)+'">Snooze 3 Days</button><button class="secondary-btn" data-fu="delete" data-id="'+esc(f.id)+'">Delete</button></div>':'')+'</div>';}).join(''):'<div class="empty-state">No follow-ups scheduled yet.</div>')+'</div>';
el.querySelectorAll('[data-fu]').forEach(b=>b.onclick=async()=>{let list=followUps();const f=list.find(x=>String(x.id)===String(b.dataset.id));if(!f)return;if(b.dataset.fu==='delete'){if(!confirm('Delete this follow-up?'))return;list=list.filter(x=>String(x.id)!==String(f.id));saveFollowUps(list);try{const bb=await bid();if(f.supabase_id&&bb)await authClient.from('follow_ups').delete().eq('id',f.supabase_id).eq('business_id',bb);}catch(e){}}else{if(b.dataset.fu==='done')f.status='done';else{const d=parseD(f.date)||today();d.setDate(d.getDate()+3);f.date=d.toISOString().slice(0,10);}f.history=[...(f.history||[]),{type:b.dataset.fu,at:new Date().toISOString()}];saveFollowUps(list);persistFollowUp(f);}renderAI();});}

/* High audit fixes: cache scope, promise status, logout modal */
(function(){var KEYS=['paypilot_invoices','paypilot_payments','paypilot_promises','paypilot_client_profiles','paypilot_follow_ups','paypilot_currency'];function clearCache(){KEYS.forEach(function(k){localStorage.removeItem(k)})}async function scope(){try{if(!window.authClient)return;var s=await authClient.auth.getSession();var uid=s&&s.data&&s.data.session&&s.data.session.user&&s.data.session.user.id;if(!uid)return;var bid=typeof getBusinessId==='function'?await getBusinessId():window.currentBusinessId;var stamp=uid+':'+(bid||'');var old=localStorage.getItem('paypilot_cache_owner');if(old&&old!==stamp){clearCache()}localStorage.setItem('paypilot_cache_owner',stamp)}catch(e){}}scope();setInterval(scope,3000);
function normPromises(){try{var a=JSON.parse(localStorage.getItem('paypilot_promises')||'[]');var changed=false;a.forEach(function(p){var st=String(p.status||'pending').toLowerCase();if(st!==p.status){p.status=st;changed=true}});if(changed)localStorage.setItem('paypilot_promises',JSON.stringify(a));var now=new Date();now.setHours(0,0,0,0);var overdue=a.filter(function(p){return String(p.status||'pending').toLowerCase()==='pending'&&new Date(p.promised_date||p.date)<now});var total=overdue.reduce(function(s,p){return s+Number(p.amount||0)},0);document.querySelectorAll('article,div').forEach(function(el){if(el.children.length===0&&/overdue promise/.test(el.textContent)){el.textContent=overdue.length?overdue.length+' overdue promise(s)':'No overdue promises'}});document.querySelectorAll('article,div').forEach(function(el){if(el.children.length===0&&/totaling \$78 need follow-up/.test(el.textContent)){el.textContent=overdue.length?'totaling $'+total+' need follow-up.':'All payment promises are up to date.'}})}catch(e){}}setInterval(normPromises,700);
window.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button');if(!b||b.textContent.trim()!=='Logout')return;e.preventDefault();e.stopImmediatePropagation();var old=document.getElementById('paypilot-logout-modal');if(old)old.remove();var m=document.createElement('div');m.id='paypilot-logout-modal';m.setAttribute('role','dialog');m.style.cssText='position:fixed;inset:0;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;z-index:99999;padding:16px';m.innerHTML='<div style="background:#fff;border-radius:16px;padding:24px;max-width:380px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,.2);font-family:Inter,sans-serif"><h3 style="margin:0 0 8px;color:#0f172a">Log out of PayPilot?</h3><p style="color:#64748b;margin:0 0 20px">You will need to sign in again to access your workspace.</p><div style="display:flex;gap:10px;justify-content:flex-end"><button id="pp-logout-cancel" style="padding:10px 16px;border:1px solid #cbd5e1;background:#fff;border-radius:10px;cursor:pointer">Cancel</button><button id="pp-logout-confirm" style="padding:10px 16px;border:0;background:#2563eb;color:#fff;border-radius:10px;cursor:pointer;font-weight:600">Log out</button></div></div>';document.body.appendChild(m);m.querySelector('#pp-logout-cancel').onclick=function(){m.remove()};m.onclick=function(ev){if(ev.target===m)m.remove()};m.querySelector('#pp-logout-confirm').onclick=async function(){try{clearCache();localStorage.removeItem('paypilot_cache_owner');if(window.authClient)await authClient.auth.signOut()}catch(x){}location.reload()}},true)})();
async function syncFollowUps(){try{const b=await bid();if(!b)return;const {data,error}=await authClient.from('follow_ups').select('*').eq('business_id',b);if(error||!data)return;const local=followUps();data.forEach(r=>{if(!local.some(f=>f.supabase_id===r.id))local.push({id:r.id,supabase_id:r.id,client:r.client_name,invoice_id:r.invoice_id,date:r.follow_up_date,note:r.note,priority:r.priority,status:r.status,history:r.history||[]});});saveFollowUps(local);renderAI();}catch(e){}}
window.__paypilotAI={aging,expected,priorityQueue,clientPatterns,reminderText,renderAI};
function start(){renderAI();setTimeout(()=>{renderAI();syncFollowUps();},1500);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
    filtered.forEach((invoice) => body.appendChild(createInvoiceRow(invoice)));
    if (!filtered.length) body.innerHTML = '<tr class="empty-row"><td colspan="7"><div class="empty-state">No invoices match your search or filters.</div></td></tr>';
  };
  function ensureTools() {
    const filter = byId("invoice-filter");
    if (!filter || byId("invoice-date-from")) return;
    const tools = document.createElement("div");
    tools.className = "invoice-tools";
    tools.innerHTML = '<label>From <input type="date" id="invoice-date-from"></label><label>To <input type="date" id="invoice-date-to"></label><button type="button" id="export-invoices-csv" class="secondary-btn">Export CSV</button>';
    filter.parentElement.appendChild(tools);
    byId("invoice-date-from").addEventListener("change", renderInvoices);
    byId("invoice-date-to").addEventListener("change", renderInvoices);
    byId("export-invoices-csv").addEventListener("click", exportCsv);
  }
  function exportCsv() {
    const rows = [["Invoice Number", "Client", "Issue Date", "Due Date", "Description", "Subtotal", "Tax", "Discount", "Total", "Amount Paid", "Balance", "Status", "Currency"]];
    allInvoices().forEach((invoice) => rows.push([numberOf(invoice), invoice.client || "", fmtDate(invoice.issue_date), fmtDate(invoice.date || invoice.due_date), invoice.description || "", invoice.subtotal != null ? invoice.subtotal : totalOf(invoice), invoice.tax_amount || 0, invoice.discount || 0, totalOf(invoice), paidOf(invoice), balanceOf(invoice), computedStatus(invoice), invoice.currency || localStorage.getItem("paypilot_currency") || "USD"]));
    const csv = rows.map((row) => row.map((cell) => '"' + String(cell).replace(/"/g, '""') + '"').join(",")).join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    link.download = "paypilot-invoices.csv";
    link.click();
    URL.revokeObjectURL(link.href);
    toast2("Invoices exported to CSV.");
  }
  function lineItemRow(item) {
    const row = document.createElement("div");
    row.className = "line-item-row";
    row.innerHTML = '<input class="li-desc" placeholder="Description" value="' + esc(item.description || "") + '"><input class="li-qty" type="number" min="0" step="any" placeholder="Qty" value="' + esc(item.quantity != null ? item.quantity : 1) + '"><input class="li-rate" type="number" min="0" step="any" placeholder="Rate" value="' + esc(item.rate != null ? item.rate : "") + '"><input class="li-total" type="number" readonly placeholder="Line total"><button type="button" class="li-remove secondary-btn">Remove</button>';
    row.querySelector(".li-remove").addEventListener("click", () => { row.remove(); updateFormTotals(); });
    row.querySelectorAll("input").forEach((input) => input.addEventListener("input", updateFormTotals));
    return row;
  }
  function collectLineItems() {
    return Array.from(document.querySelectorAll(".line-item-row")).map((row) => {
      const quantity = Number(row.querySelector(".li-qty").value) || 0;
      const rate = Number(row.querySelector(".li-rate").value) || 0;
      return { description: row.querySelector(".li-desc").value.trim(), quantity, rate, total: Math.round(quantity * rate * 100) / 100 };
    }).filter((item) => item.description || item.rate > 0);
  }
  function formTotals() {
    const items = collectLineItems();
    const subtotal = items.length ? items.reduce((sum, item) => sum + item.total, 0) : Number(byId("invoice-amount") ? byId("invoice-amount").value : 0) || 0;
    const taxRate = Number(byId("invoice-tax-rate") ? byId("invoice-tax-rate").value : 0) || 0;
    const discount = Number(byId("invoice-discount") ? byId("invoice-discount").value : 0) || 0;
    const taxAmount = Math.round(subtotal * taxRate) / 100;
    const total = Math.max(0, Math.round((subtotal + taxAmount - discount) * 100) / 100);
    return { items, subtotal, taxRate, taxAmount, discount, total };
  }
  function updateFormTotals() {
    document.querySelectorAll(".line-item-row").forEach((row) => { row.querySelector(".li-total").value = ((Number(row.querySelector(".li-qty").value) || 0) * (Number(row.querySelector(".li-rate").value) || 0)).toFixed(2); });
    const totals = formTotals();
    const el = byId("invoice-form-totals");
    if (el) el.textContent = "Subtotal " + money(totals.subtotal) + " · Tax " + money(totals.taxAmount) + " · Discount " + money(totals.discount) + " · Total " + money(totals.total);
    if (byId("invoice-amount") && totals.items.length) byId("invoice-amount").value = totals.total;
  }
  function ensureInvoiceForm() {
    const amount = byId("invoice-amount");
    if (!amount || byId("invoice-line-items")) return;
    const box = document.createElement("div");
    box.className = "settings-form";
    box.innerHTML = '<label>Description<textarea id="invoice-description" rows="2" placeholder="Invoice description"></textarea></label>' +
      '<label>Issue date<input type="date" id="invoice-issue-date"></label>' +
      '<label>Template<select id="invoice-template"><option value="professional">Professional</option><option value="classic">Classic</option><option value="modern">Modern</option></select></label>' +
      '<div><strong>Line items</strong><div id="invoice-line-items"></div><button type="button" id="add-line-item" class="secondary-btn">+ Add Line Item</button></div>' +
      '<label>Tax %<input type="number" id="invoice-tax-rate" min="0" step="any" value="0"></label>' +
      '<label>Discount<input type="number" id="invoice-discount" min="0" step="any" value="0"></label>' +
      '<p id="invoice-form-totals" aria-live="polite"></p>';
    amount.parentElement.appendChild(box);
    byId("invoice-line-items").appendChild(lineItemRow({ description: "", quantity: 1, rate: "" }));
    byId("add-line-item").addEventListener("click", () => { byId("invoice-line-items").appendChild(lineItemRow({})); updateFormTotals(); });
    ["invoice-tax-rate", "invoice-discount"].forEach((id) => byId(id).addEventListener("input", updateFormTotals));
    amount.addEventListener("input", updateFormTotals);
    updateFormTotals();
  }
  function resetInvoiceForm(invoice) {
    ensureInvoiceForm();
    editingId = invoice ? invoice.id : null;
    if (byId("invoice-client")) byId("invoice-client").value = invoice ? invoice.client || "" : "";
    if (byId("invoice-amount")) byId("invoice-amount").value = invoice ? totalOf(invoice) : "";
    if (byId("invoice-date")) byId("invoice-date").value = invoice ? String(invoice.date || invoice.due_date || "").slice(0, 10) : "";
    if (byId("invoice-description")) byId("invoice-description").value = invoice ? invoice.description || "" : "";
    if (byId("invoice-issue-date")) byId("invoice-issue-date").value = invoice && invoice.issue_date ? String(invoice.issue_date).slice(0, 10) : new Date().toISOString().slice(0, 10);
    if (byId("invoice-template")) byId("invoice-template").value = invoice && invoice.template ? invoice.template : "professional";
    if (byId("invoice-tax-rate")) byId("invoice-tax-rate").value = invoice && invoice.tax_rate != null ? invoice.tax_rate : 0;
    if (byId("invoice-discount")) byId("invoice-discount").value = invoice && invoice.discount != null ? invoice.discount : 0;
    const itemsBox = byId("invoice-line-items");
    if (itemsBox) { itemsBox.innerHTML = ""; const items = invoice && Array.isArray(invoice.line_items) && invoice.line_items.length ? invoice.line_items : [{ description: invoice ? invoice.description || "Service" : "", quantity: 1, rate: invoice ? totalOf(invoice) : "" }]; items.forEach((item) => itemsBox.appendChild(lineItemRow(item))); }
    const save = byId("save-invoice");
    if (save) save.textContent = invoice ? "Update Invoice" : "Save Invoice";
    updateFormTotals();
  }
  async function businessId() { try { return await getBusinessId(); } catch (error) { return currentBusinessId || null; } }
  async function loadBusiness() {
    if (businessCache) return businessCache;
    try {
      const userResult = await authClient.auth.getUser();
      const user = userResult.data && userResult.data.user;
      if (!user) return null;
      const result = await authClient.from("businesses").select("id,name,logo_url,address,contact_email,contact_phone,currency").eq("owner_id", user.id).maybeSingle();
      businessCache = result.data || null;
    } catch (error) { console.warn(error); }
    return businessCache;
  }
  async function clientIdFor(name, bid) {
    if (!bid) return null;
    try { const result = await authClient.from("clients").select("id").eq("business_id", bid).eq("name", name).maybeSingle(); return result.data ? result.data.id : null; } catch (error) { return null; }
  }
  async function saveInvoiceExtended(button) {
    if (window.__ppSavingInvoice) return; window.__ppSavingInvoice=1; setTimeout(function(){window.__ppSavingInvoice=0},3000);
    ensureInvoiceForm();
    const client = byId("invoice-client") ? byId("invoice-client").value.trim() : "";
    const dueRaw = byId("invoice-date") ? byId("invoice-date").value : ""; const due = (window.parseDateInput ? window.parseDateInput(dueRaw) : dueRaw) || dueRaw;
    const totals = formTotals();
    if (!client) { toast2("Please enter a client name.", "error"); return; }
    if (!due) { toast2("Please choose a due date.", "error"); return; }
    if (totals.total <= 0) { toast2("Invoice total must be greater than zero.", "error"); return; }
    if (totals.discount < 0 || totals.taxRate < 0) { toast2("Tax and discount cannot be negative.", "error"); return; }
    const list = allInvoices();
    const existing = editingId ? list.find((invoice) => String(invoice.id) === String(editingId)) : null;
    const globalNumber = existing ? null : (window.__ppReservedNumber || (window.__ppReservedNumber = await globalNextInvoiceNumber()));
    const invoice = Object.assign({}, existing || {}, {
      id: existing ? existing.id : Date.now(), client, amount: totals.total, total: totals.total, subtotal: totals.subtotal,
      tax_rate: totals.taxRate, tax_amount: totals.taxAmount, discount: totals.discount,
      line_items: totals.items.length ? totals.items : [{ description: byId("invoice-description").value.trim() || "Service", quantity: 1, rate: totals.total, total: totals.total }],
      description: byId("invoice-description").value.trim(), issue_date: (window.parseDateInput ? window.parseDateInput(byId("invoice-issue-date").value) : byId("invoice-issue-date").value) || new Date().toISOString().slice(0, 10),
      date: due, due_date: due, template: byId("invoice-template").value,
      invoice_number: existing ? numberOf(existing) : globalNumber,
      amount_paid: existing ? paidOf(existing) : 0, currency: localStorage.getItem("paypilot_currency") || "USD"
    });
    invoice.balance = balanceOf(invoice);
    invoice.status = computedStatus(invoice);
    if (button) { button.disabled = true; button.textContent = "Saving..."; }
    try {
      const bid = await businessId();
      invoice.business_id = bid || invoice.business_id || null;
      if (bid) {
        const payload = { business_id: bid, client_id: await clientIdFor(client, bid), invoice_number: invoice.invoice_number, amount: invoice.total, currency: invoice.currency, due_date: due, status: invoice.status.toLowerCase(), description: invoice.description, line_items: invoice.line_items, subtotal: invoice.subtotal, tax_rate: invoice.tax_rate, tax_amount: invoice.tax_amount, discount: invoice.discount, total: invoice.total, amount_paid: invoice.amount_paid, balance: invoice.balance, issue_date: invoice.issue_date, template: invoice.template };
        if (existing && existing.supabase_id) {
          const result = await authClient.from("invoices").update(payload).eq("id", existing.supabase_id).eq("business_id", bid);
          if (result.error) throw result.error;
        } else {
          let result = await authClient.from("invoices").insert(payload).select("id").single();
          if (result.error) { invoice.invoice_number = invoice.invoice_number + "-" + String(Date.now()).slice(-4); payload.invoice_number = invoice.invoice_number; result = await authClient.from("invoices").insert(payload).select("id").single(); }
          if (result.error) throw result.error;
          invoice.supabase_id = result.data.id;
        }
      }
      const next = existing ? list.map((item) => String(item.id) === String(existing.id) ? invoice : item) : list.concat(invoice);
      persistInvoices(next);
      editingId = null;
      toast2(existing ? "Invoice updated successfully." : "Invoice " + invoice.invoice_number + " created successfully.");
      document.querySelectorAll(".modal, .invoice-modal").forEach((modal) => { modal.style.display = "none"; modal.hidden = true; });
      if (typeof refreshAll === "function") refreshAll();
    } catch (error) { console.error(error); toast2(error.message || "Could not save invoice.", "error"); }
    finally { window.__ppReservedNumber=null; window.__ppSavingInvoice=0; if (button) { button.disabled = false; button.textContent = editingId ? "Update Invoice" : "Save Invoice"; } }
  }
  function ensureModals() {
    if (byId("invoice-preview-modal")) return;
    const preview = document.createElement("div");
    preview.id = "invoice-preview-modal"; preview.className = "invoice-modal"; preview.hidden = true;
    preview.innerHTML = '<div class="invoice-modal-card"><div class="settings-actions"><label>Template <select id="preview-template"><option value="professional">Professional</option><option value="classic">Classic</option><option value="modern">Modern</option></select></label><button type="button" id="preview-pdf">Download PDF</button><button type="button" id="preview-share" class="secondary-btn">Share</button><button type="button" id="preview-close" class="secondary-btn">Close</button></div><div id="invoice-preview-doc" style="margin-top:16px"></div></div>';
    document.body.appendChild(preview);
    byId("preview-close").addEventListener("click", () => { preview.hidden = true; });
    byId("preview-template").addEventListener("change", () => { if (previewInvoice) renderPreview(previewInvoice); });
    byId("preview-pdf").addEventListener("click", () => { if (previewInvoice) downloadPdf(previewInvoice); });
    byId("preview-share").addEventListener("click", () => { if (previewInvoice) shareInvoice(previewInvoice); });
    const payment = document.createElement("div");

/* Client delete promise cascade */
document.addEventListener('click',async function(e){var b=e.target.closest('button');if(!b||b.textContent.trim()!=='Delete')return;var el=b,card=null;for(var i=0;i<7&&el;i++){if(el.querySelector&&el.querySelector('h4')){card=el;break}el=el.parentElement}if(!card)return;var name=card.querySelector('h4').textContent.trim();var invM=card.textContent.match(/(\d+)\s*Invoices/);if(invM&&Number(invM[1])>0)return;var promises=typeof getPromises==='function'?getPromises().filter(function(p){return p.client===name||p.client_name===name}):[];if(!promises.length)return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();if(!confirm('Delete '+name+'? This will also delete '+promises.length+' linked payment promise(s). This cannot be undone.'))return;try{var bid=typeof getBusinessId==='function'?await getBusinessId():window.currentBusinessId;if(window.authClient&&bid){await authClient.from('payment_promises').delete().eq('business_id',bid).eq('client_name',name);await authClient.from('follow_ups').delete().eq('business_id',bid).eq('client_name',name);await authClient.from('clients').delete().eq('business_id',bid).eq('name',name)}localStorage.setItem('paypilot_promises',JSON.stringify((typeof getPromises==='function'?getPromises():[]).filter(function(p){return p.client!==name&&p.client_name!==name})));try{var prof=JSON.parse(localStorage.getItem('paypilot_client_profiles')||'{}');delete prof[name];localStorage.setItem('paypilot_client_profiles',JSON.stringify(prof))}catch(x){}if(window.showToast)showToast('Client and linked promise(s) deleted.','success');setTimeout(function(){location.reload()},600)}catch(err){if(window.showToast)showToast('Could not delete client. Please try again.','error')}},true);
    payment.id = "payment-modal"; payment.className = "invoice-modal"; payment.hidden = true;
    payment.innerHTML = '<div class="invoice-modal-card"><h3>Record Payment</h3><p id="payment-invoice-label"></p><div class="settings-form"><label>Amount<input type="number" id="payment-amount" min="0" step="any"></label><label>Date<input type="date" id="payment-date"></label><label>Note<input type="text" id="payment-note" placeholder="Payment note"></label><div class="settings-actions"><button type="button" id="save-payment">Save Payment</button><button type="button" id="payment-close" class="secondary-btn">Close</button></div></div><h4>Payment History</h4><div id="payment-history" class="payment-history"></div></div>';
    document.body.appendChild(payment);
    byId("payment-close").addEventListener("click", () => { payment.hidden = true; });
    byId("save-payment").addEventListener("click", savePayment);
  }
  function paymentsFor(invoice) { return getPayments().filter((payment) => String(payment.invoice_id) === String(invoice.supabase_id || invoice.id) || String(payment.local_invoice_id) === String(invoice.id)); }
  async function renderPreview(invoice) {
    ensureModals(); previewInvoice = invoice;
    const business = await loadBusiness() || {};
    const template = byId("preview-template").value || invoice.template || "professional";
    byId("preview-template").value = template;
    let client = {};
    try { client = (getClients() || []).find((item) => item.name === invoice.client) || {}; } catch (error) {}
    const items = Array.isArray(invoice.line_items) && invoice.line_items.length ? invoice.line_items : [{ description: invoice.description || "Service", quantity: 1, rate: totalOf(invoice), total: totalOf(invoice) }];
    const history = paymentsFor(invoice);
    byId("invoice-preview-doc").innerHTML = '<div class="invoice-doc ' + esc(template) + '" id="invoice-doc"><div class="invoice-doc-head"><div>' + (business.logo_url ? '<img class="invoice-doc-logo" src="' + esc(business.logo_url) + '" alt="Business logo">' : "") + "<h2>" + esc(business.name || byId("settings-business-name") && byId("settings-business-name").value || "PayPilot AI") + "</h2><p>" + esc(business.address || "") + "<br>" + esc(business.contact_email || "") + " " + esc(business.contact_phone || "") + '</p></div><div><h2>INVOICE</h2><p>' + esc(numberOf(invoice)) + "<br>Issue: " + esc(fmtDate(invoice.issue_date)) + "<br>Due: " + esc(fmtDate(invoice.date || invoice.due_date)) + "<br>Status: " + esc(computedStatus(invoice)) + '</p></div></div><h3>Bill To</h3><p>' + esc(invoice.client || "") + "<br>" + esc(client.email || "") + " " + esc(client.phone || "") + "</p>" + (invoice.description ? "<p>" + esc(invoice.description) + "</p>" : "") + "<table><thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Total</th></tr></thead><tbody>" + items.map((item) => "<tr><td>" + esc(item.description || "") + "</td><td>" + esc(item.quantity != null ? item.quantity : 1) + "</td><td>" + esc(money(item.rate || 0)) + "</td><td>" + esc(money(item.total != null ? item.total : (item.quantity || 1) * (item.rate || 0))) + "</td></tr>").join("") + '</tbody></table><div class="invoice-totals"><div><span>Subtotal</span><strong>' + esc(money(invoice.subtotal != null ? invoice.subtotal : totalOf(invoice))) + "</strong></div><div><span>Tax</span><strong>" + esc(money(invoice.tax_amount || 0)) + "</strong></div><div><span>Discount</span><strong>" + esc(money(invoice.discount || 0)) + "</strong></div><div><span>Total</span><strong>" + esc(money(totalOf(invoice))) + "</strong></div><div><span>Paid</span><strong>" + esc(money(paidOf(invoice))) + "</strong></div><div><span>Balance</span><strong>" + esc(money(balanceOf(invoice))) + "</strong></div></div>" + (history.length ? "<h3>Payment History</h3>" + history.map((payment) => "<p>" + esc(fmtDate(payment.paid_at || payment.date)) + " · " + esc(money(payment.amount)) + " · " + esc(payment.note || "") + "</p>").join("") : "") + "</div>";
    byId("invoice-preview-modal").hidden = false;
  }
  async function downloadPdf(invoice) {
    await renderPreview(invoice);
    const doc = byId("invoice-doc");
    if (window.html2pdf && doc) {
      toast2("Preparing PDF...");
      try { await window.html2pdf().set({ margin: 10, filename: numberOf(invoice) + ".pdf", image: { type: "jpeg", quality: 0.98 }, html2canvas: { scale: 2 }, jsPDF: { unit: "mm", format: "a4", orientation: "portrait" } }).from(doc).save(); toast2("PDF downloaded."); return; } catch (error) { console.error(error); }
    }
    const printWindow = window.open("", "_blank");
    if (printWindow) { printWindow.document.write("<html><head><title>" + esc(numberOf(invoice)) + "</title></head><body>" + doc.outerHTML + "</body></html>"); printWindow.document.close(); printWindow.print(); }
    toast2("Print dialog opened. Choose Save as PDF.");
  }
  function summaryText(invoice) { var nl=String.fromCharCode(10); return "Hello "+(invoice.client||"there")+","+nl+nl+"Your invoice "+numberOf(invoice)+" is ready."+nl+nl+"Total: "+money(totalOf(invoice))+nl+"Paid: "+money(paidOf(invoice))+nl+"Balance due: "+money(balanceOf(invoice))+nl+"Due date: "+fmtDate(invoice.date||invoice.due_date)+nl+"Status: "+computedStatus(invoice)+nl+nl+"Thank you for your business."+nl+"- PayPilot AI"; }











  async function shareInvoice(invoice) {
    const text = summaryText(invoice);
    try { await navigator.clipboard.writeText(text); toast2("Invoice summary copied. Opening share options..."); } catch (error) { toast2("Invoice summary ready to share."); }
    const choice = confirm("Share via WhatsApp? Choose Cancel to share by email instead.");
    if (choice) window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank");
    else window.location.href = "mailto:?subject=" + encodeURIComponent("Invoice " + numberOf(invoice)) + "&body=" + encodeURIComponent(text);
  }
  let paymentInvoice = null;
  function openPayment(invoice) {
    ensureModals(); paymentInvoice = invoice;
    byId("payment-invoice-label").textContent = numberOf(invoice) + " · " + (invoice.client || "") + " · Balance " + money(balanceOf(invoice));
    byId("payment-amount").value = balanceOf(invoice) || "";
    byId("payment-date").value = new Date().toISOString().slice(0, 10);
    byId("payment-note").value = "";
    const history = paymentsFor(invoice);
    byId("payment-history").innerHTML = history.length ? history.map((payment) => "<div>" + esc(fmtDate(payment.paid_at || payment.date)) + " · <strong>" + esc(money(payment.amount)) + "</strong> · " + esc(payment.note || "") + "</div>").join("") : '<div class="empty-state">No payments recorded yet.</div>';
    byId("payment-modal").hidden = false;
  }
  async function savePayment() {
    if (!paymentInvoice) return;
    const amount = Number(byId("payment-amount").value) || 0;
    const date = byId("payment-date").value || new Date().toISOString().slice(0, 10);
    const method = null;
    const note = byId("payment-note").value.trim();
    if (amount <= 0) { toast2("Payment amount must be greater than zero.", "error"); return; }
    if (amount > balanceOf(paymentInvoice) + 0.005) { toast2("Payment cannot exceed the balance of " + money(balanceOf(paymentInvoice)) + ".", "error"); return; }
    const button = byId("save-payment"); button.disabled = true; button.textContent = "Saving...";
    try {
      const bid = await businessId();
      const payment = { id: Date.now(), local_invoice_id: paymentInvoice.id, invoice_id: paymentInvoice.supabase_id || paymentInvoice.id, business_id: bid, amount, paid_at: date, date, method, note };
      if (bid && paymentInvoice.supabase_id) {
        const result = await authClient.from("payments").insert({ business_id: bid, invoice_id: paymentInvoice.supabase_id, amount, paid_at: date, method, note, reference: note }).select("id").single();
        if (result.error) throw result.error;
        payment.id = result.data.id;
      }
      persistPayments(getPayments().concat(payment));
      const list = allInvoices().map((invoice) => {
        if (String(invoice.id) !== String(paymentInvoice.id)) return invoice;
        const updated = Object.assign({}, invoice, { amount_paid: Math.round((paidOf(invoice) + amount) * 100) / 100 });
        updated.balance = balanceOf(updated); updated.status = computedStatus(updated); return updated;
      });
      persistInvoices(list);
      const updatedInvoice = list.find((invoice) => String(invoice.id) === String(paymentInvoice.id));
      if (bid && updatedInvoice && updatedInvoice.supabase_id) await authClient.from("invoices").update({ amount_paid: updatedInvoice.amount_paid, balance: updatedInvoice.balance, status: updatedInvoice.status.toLowerCase() }).eq("id", updatedInvoice.supabase_id).eq("business_id", bid);
      byId("payment-modal").hidden = true;
      toast2("Payment recorded successfully.");
      if (typeof refreshAll === "function") refreshAll();
    } catch (error) { console.error(error); toast2(error.message || "Could not record payment.", "error"); }
    finally { button.disabled = false; button.textContent = "Save Payment"; }
  }
  async function deleteInvoice(invoice) {
    if (window.__ppDeleting) return; window.__ppDeleting=1; try { if (typeof ppConfirm==="function" && !await ppConfirm("Remove invoice "+numberOf(invoice)+"?","This will also delete its payment history. This cannot be undone.","Remove")) return;
      const bid = await businessId();
      if (bid && invoice.supabase_id) { const result = await authClient.from("invoices").delete().eq("id", invoice.supabase_id).eq("business_id", bid); if (result.error) throw result.error; }
      persistInvoices(allInvoices().filter((item) => String(item.id) !== String(invoice.id)));
      persistPayments(getPayments().filter((payment) => String(payment.local_invoice_id) !== String(invoice.id) && String(payment.invoice_id) !== String(invoice.supabase_id || "")));
      toast2("Invoice deleted.");
      if (typeof refreshAll === "function") refreshAll();
    } catch (error) { toast2(error.message || "Could not delete invoice.", "error"); } finally { window.__ppDeleting=0; }
  }
  function openInvoiceModal(invoice) {
    resetInvoiceForm(invoice || null);
    const save = byId("save-invoice");
    const modal = save ? save.closest(".modal") || save.parentElement : null;
    if (modal) { modal.style.display = "flex"; modal.hidden = false; modal.classList.add("open"); }
  }
  document.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-invoice-action]");
    if (actionButton) {
      const invoice = allInvoices().find((item) => String(item.id) === String(actionButton.dataset.id));
      if (!invoice) return;
      const action = actionButton.dataset.invoiceAction;
      if (action === "view") renderPreview(invoice);
      if (action === "edit") openInvoiceModal(invoice);
      if (action === "pay") openPayment(invoice);
      if (action === "pdf") downloadPdf(invoice);
      if (action === "share") shareInvoice(invoice);
      if (action === "delete") deleteInvoice(invoice);
      return;
    }
    if (event.target.closest("#save-invoice")) { event.preventDefault(); event.stopImmediatePropagation(); saveInvoiceExtended(event.target.closest("#save-invoice")); return; }
    if (event.target.closest("#add-invoice-btn, .add-invoice-btn")) setTimeout(() => resetInvoiceForm(null), 50);
  }, true);
  async function syncFromDatabase() {
    try {
      const bid = await businessId();
      if (!bid) return;
      const result = await authClient.from("invoices").select("*").eq("business_id", bid).order("created_at", { ascending: false });
      if (result.error || !result.data) return;
      const local = allInvoices();
      const known = new Set(local.map((invoice) => String(invoice.supabase_id || "")));
      let clients = [];
      try { clients = getClients() || []; } catch (error) {}
      result.data.forEach((row) => {
        if (known.has(String(row.id))) return;
        const client = clients.find((item) => String(item.supabase_id || item.id) === String(row.client_id));
        local.push(Object.assign({}, row, { id: row.id, supabase_id: row.id, client: client ? client.name : "Client", amount: row.total != null ? row.total : row.amount, date: row.due_date, status: row.status ? row.status.charAt(0).toUpperCase() + row.status.slice(1) : "Pending" }));
      });
      persistInvoices(local);
      const paymentsResult = await authClient.from("payments").select("*").eq("business_id", bid).order("paid_at", { ascending: false });
      if (!paymentsResult.error && paymentsResult.data) {
        const localPayments = getPayments();
        const knownPayments = new Set(localPayments.map((payment) => String(payment.id)));
        paymentsResult.data.forEach((row) => { if (!knownPayments.has(String(row.id))) localPayments.push(Object.assign({}, row, { local_invoice_id: row.invoice_id })); });
        persistPayments(localPayments);
      }
      if (typeof refreshAll === "function") refreshAll();
    } catch (error) { console.warn("Invoice sync:", error); }
  }
  function initPhase2() { ensureTools(); ensureInvoiceForm(); ensureModals(); renderInvoices(); updateDashboard(); setTimeout(syncFromDatabase, 1200); }
  if (authClient.auth.onAuthStateChange) authClient.auth.onAuthStateChange(() => setTimeout(initPhase2, 600));
  setTimeout(initPhase2, 800);
})();

// ---------- INVOICE DISPLAY/CREATION FIX ----------
(function () {
  const byId = (id) => document.getElementById(id);
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const totalOf = (invoice) => Number(invoice.total != null ? invoice.total : invoice.amount) || 0;
  const paidOf = (invoice) => invoice.amount_paid != null ? Number(invoice.amount_paid) || 0 : (String(invoice.status).toLowerCase() === "paid" ? totalOf(invoice) : 0);
  const balanceOf = (invoice) => Math.max(0, Math.round((totalOf(invoice) - paidOf(invoice)) * 100) / 100);
  const numberOf = (invoice) => invoice.invoice_number || invoice.number || ("INV-" + String(invoice.id || "000000").slice(-6).toUpperCase());
  const dueOf = (invoice) => String(invoice.date || invoice.due_date || "").slice(0, 10);
  function statusOf(invoice) {
    if (totalOf(invoice) > 0 && balanceOf(invoice) <= 0.005) return "Paid";
    if (dueOf(invoice) && balanceOf(invoice) > 0 && new Date(dueOf(invoice) + "T23:59:59") < new Date()) return "Overdue";
    if (paidOf(invoice) > 0) return "Partial";
    return "Pending";
  }
  function rowFor(invoice) {
    const row = document.createElement("tr");
    const status = statusOf(invoice);
    row.innerHTML = '<td data-label="INVOICE">' + esc(numberOf(invoice)) + '</td><td data-label="CLIENT">' + esc(invoice.client || "") + '</td><td data-label="TOTAL">' + esc(formatMoney(totalOf(invoice))) + '</td><td data-label="DUE DATE">' + esc(displayDate(dueOf(invoice))) + '</td><td data-label="STATUS"><span class="status ' + status.toLowerCase() + '">' + status + '</span></td><td data-label="BALANCE">' + esc(formatMoney(balanceOf(invoice))) + '</td><td data-label="ACTIONS"><div class="invoice-actions"><button type="button" data-invoice-action="view" data-id="' + esc(invoice.id) + '">View</button><button type="button" data-invoice-action="edit" data-id="' + esc(invoice.id) + '">Edit</button><button type="button" data-invoice-action="pay" data-id="' + esc(invoice.id) + '">Record Payment</button><button type="button" data-invoice-action="pdf" data-id="' + esc(invoice.id) + '">PDF</button><button type="button" data-invoice-action="share" data-id="' + esc(invoice.id) + '">Share</button><button type="button" data-invoice-action="delete" data-id="' + esc(invoice.id) + '">Delete</button></div></td>';
    return row;
  }
  createInvoiceRow = rowFor;
  statusLabel = statusOf;
  updateDashboard = function () {
    const list = getInvoices() || [];
    const total = list.reduce((sum, invoice) => sum + totalOf(invoice), 0);
    const paid = list.reduce((sum, invoice) => sum + paidOf(invoice), 0);
    const pending = list.reduce((sum, invoice) => sum + balanceOf(invoice), 0);
    const setText = (id, value) => { const el = byId(id); if (el) el.textContent = value; };
    setText("total-invoices", list.length);
    setText("total-amount", formatMoney(total));
    setText("pending-amount", formatMoney(pending));
    setText("paid-amount", formatMoney(paid));
    setText("overdue-count", list.filter((invoice) => statusOf(invoice) === "Overdue").length);
    setText("collection-rate", total > 0 ? Math.round((paid / total) * 100) + "%" : "0%");
  };
  renderInvoices = function () {
    const list = (getInvoices() || []).slice();
    const sort = byId("invoice-sort") ? byId("invoice-sort").value : "";
    list.sort((a, b) => {
      if (/old/i.test(sort)) return dueOf(a).localeCompare(dueOf(b));
      if (/high/i.test(sort)) return totalOf(b) - totalOf(a);
      if (/low/i.test(sort)) return totalOf(a) - totalOf(b);
      if (/due/i.test(sort)) return dueOf(a).localeCompare(dueOf(b));
      return String(b.created_at || dueOf(b)).localeCompare(String(a.created_at || dueOf(a)));
    });
    const recent = byId("invoice-list");
    if (recent) { recent.innerHTML = ""; list.slice(0, 5).forEach((invoice) => recent.appendChild(rowFor(invoice))); if (!list.length) recent.innerHTML = '<tr class="empty-row"><td colspan="7"><div class="empty-state">No invoices yet. Add your first invoice to get started.</div></td></tr>'; }
    const body = byId("all-invoice-list") || byId("invoices-body");
    if (!body) return;
    const search = (byId("invoice-search") ? byId("invoice-search").value : "").trim().toLowerCase();
    const filter = (byId("invoice-filter") ? byId("invoice-filter").value : "all").toLowerCase();
    const from = byId("invoice-date-from") ? byId("invoice-date-from").value : "";
    const to = byId("invoice-date-to") ? byId("invoice-date-to").value : "";
    const filtered = list.filter((invoice) => (!search || String(invoice.client || "").toLowerCase().includes(search) || numberOf(invoice).toLowerCase().includes(search)) && (filter === "all" || statusOf(invoice).toLowerCase() === filter) && (!from || dueOf(invoice) >= from) && (!to || dueOf(invoice) <= to));
    body.innerHTML = "";
    filtered.forEach((invoice) => body.appendChild(rowFor(invoice)));
    if (!filtered.length) body.innerHTML = '<tr class="empty-row"><td colspan="7"><div class="empty-state">No invoices match your search or filters.</div></td></tr>';
    const count = byId("invoice-count");
    if (count) count.textContent = filtered.length + (filtered.length === 1 ? " invoice" : " invoices");
  };
  function ensureInvoiceModal() {
    if (byId("invoice-form-modal")) return;
    const modal = document.createElement("div");
    modal.id = "invoice-form-modal"; modal.className = "invoice-modal"; modal.hidden = true;
    modal.innerHTML = '<div class="invoice-modal-card"><h3 id="invoice-form-title">Add Invoice</h3><div class="settings-form"><label>Client name<input type="text" id="invoice-client" placeholder="Client name"></label><label>Amount<input type="number" id="invoice-amount" min="0" step="any" placeholder="Amount"></label><label>Due date (DD-MM-YYYY)<input type="date" id="invoice-date"></label><div class="settings-actions"><button type="button" id="save-invoice">Save Invoice</button><button type="button" id="close-invoice-form" class="secondary-btn">Close</button></div></div></div>';
    document.body.appendChild(modal);
    byId("close-invoice-form").addEventListener("click", () => { modal.hidden = true; });
  }
  document.addEventListener("click", (event) => {
    if (event.target.closest("#add-invoice")) {
      event.preventDefault(); event.stopImmediatePropagation();
      ensureInvoiceModal();
      byId("invoice-form-title").textContent = "Add Invoice";
      byId("invoice-client").value = ""; byId("invoice-amount").value = ""; byId("invoice-date").value = "";
      if (byId("save-invoice")) byId("save-invoice").textContent = "Save Invoice";
      const modal = byId("invoice-form-modal"); modal.hidden = false; modal.style.display = "block";
    }
    if (event.target.closest('[data-invoice-action="edit"]')) setTimeout(() => { ensureInvoiceModal(); const modal = byId("invoice-form-modal"); if (modal) { modal.hidden = false; modal.style.display = "block"; } }, 80);
  }, true);
  async function syncInvoices() { const sessionResult = await authClient.auth.getSession(); if (!sessionResult.data || !sessionResult.data.session) return;
    try {
      const bid = await getBusinessId();
      if (!bid) return;
      const clientsResult = await authClient.from("clients").select("id,name").eq("business_id", bid);
      const clientNames = {};
      (clientsResult.data || []).forEach((client) => { clientNames[client.id] = client.name; });
      const result = await authClient.from("invoices").select("*").eq("business_id", bid).order("created_at", { ascending: false });
      if (result.error || !result.data) return;
      const local = getInvoices() || [];
      result.data.forEach((row) => {
        const existing = local.find((invoice) => String(invoice.supabase_id || invoice.id) === String(row.id));
        const mapped = Object.assign({}, existing || {}, row, { id: existing ? existing.id : row.id, supabase_id: row.id, client: existing && existing.client ? existing.client : (clientNames[row.client_id] || "Client"), amount: row.total != null ? row.total : row.amount, date: row.due_date, status: row.status ? row.status.charAt(0).toUpperCase() + row.status.slice(1) : "Pending" });
        if (existing) Object.assign(existing, mapped); else local.push(mapped);
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(local));
      renderInvoices(); updateDashboard();
    } catch (error) { console.warn("Invoice sync fix:", error); }
  }
  function initFix() { ensureInvoiceModal(); const addButton = byId("add-invoice"); if (addButton) addButton.classList.add("add-invoice-btn"); renderInvoices(); updateDashboard(); setTimeout(syncInvoices, 1500); }
  if (authClient.auth.onAuthStateChange) authClient.auth.onAuthStateChange(() => setTimeout(initFix, 700));
  setTimeout(initFix, 900);
})();

// ---------- PDF CAPTURE FIX ----------
(function () {
  const originalHtml2pdf = window.html2pdf;
  function nonWhiteRatio(canvas) {
    try {
      const ctx = canvas.getContext("2d");
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let nonWhite = 0; let sampled = 0;
      for (let i = 0; i < data.length; i += 40) { sampled++; if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) nonWhite++; }
      return sampled ? nonWhite / sampled : 0;
    } catch (error) { return 1; }
  }
  async function waitForAssets(root) {
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (error) {}
    const images = Array.from(root.querySelectorAll("img"));
    await Promise.all(images.map((img) => img.complete && img.naturalWidth ? Promise.resolve() : new Promise((resolve) => { img.onload = resolve; img.onerror = resolve; setTimeout(resolve, 2500); })));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }
  function printFallback(element, filename) {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return false;
    printWindow.document.write('<html><head><title>' + filename + '</title><style>body{font-family:Arial,sans-serif;color:#17233c;background:#fff;margin:32px}table{width:100%;border-collapse:collapse}th,td{padding:10px;border-bottom:1px solid #e6ebf5;text-align:left}.invoice-doc-logo{max-width:130px;max-height:70px;object-fit:contain}.invoice-doc-head{display:flex;justify-content:space-between;gap:20px}.invoice-totals{margin-left:auto;max-width:320px}.invoice-totals div{display:flex;justify-content:space-between}</style></head><body>' + element.outerHTML + "</body></html>");
    printWindow.document.close();
    setTimeout(() => printWindow.print(), 350);
    return true;
  }
  async function captureToPdf(element, filename) {
    if (!element) throw new Error("Invoice document was not found.");
    const container = document.createElement("div");
    container.style.cssText = "position:fixed;top:0;left:0;width:794px;min-height:600px;background:#ffffff;color:#17233c;z-index:2147483647;overflow:visible;opacity:1;transform:none;padding:0;margin:0;";
    const clone = element.cloneNode(true);
    clone.removeAttribute("id");
    clone.style.cssText = "display:block;visibility:visible;opacity:1;transform:none;width:794px;min-height:600px;box-sizing:border-box;background:#ffffff;color:#17233c;margin:0;";
    container.appendChild(clone);
    document.body.appendChild(container);
    try {
      await waitForAssets(clone);
      if (!window.html2canvas) throw new Error("PDF capture library did not load.");
      const canvas = await window.html2canvas(clone, { scale: 1, useCORS: true, allowTaint: true, backgroundColor: "#ffffff", windowWidth: 900, scrollX: 0, scrollY: 0, logging: false });
      const ratio = nonWhiteRatio(canvas);
      if (!canvas.width || !canvas.height || ratio < 0.001) throw new Error("Captured invoice was blank.");
      const JsPdf = window.jspdf && window.jspdf.jsPDF;
      if (!JsPdf) throw new Error("PDF library did not load.");
      const pdf = new JsPdf({ unit: "mm", format: "a4", orientation: "portrait" });
      const pageWidth = 210; const pageHeight = 297; const margin = 10;
      const imgWidth = pageWidth - margin * 2;
      const imgHeight = canvas.height * imgWidth / canvas.width;
      const imgData = canvas.toDataURL("image/jpeg", 0.98);
      let heightLeft = imgHeight; let position = margin;
      pdf.addImage(imgData, "JPEG", margin, position, imgWidth, imgHeight);
      heightLeft -= pageHeight - margin * 2;
      while (heightLeft > 0) { position = margin - (imgHeight - heightLeft); pdf.addPage(); pdf.addImage(imgData, "JPEG", margin, position, imgWidth, imgHeight); heightLeft -= pageHeight - margin * 2; }
      const blob = pdf.output("blob");
      if (!blob || blob.size < 8000) throw new Error("Generated PDF was empty.");
      return { blob, canvas, ratio, pages: pdf.getNumberOfPages ? pdf.getNumberOfPages() : 1 };
    } finally { container.remove(); }
  }
  window.html2pdf = function () {
    let options = {}; let element = null;
    const worker = {
      set(value) { options = value || {}; return worker; },
      from(value) { element = value; return worker; },
      async save() {
        const filename = options.filename || "invoice.pdf";
        try {
          const result = await captureToPdf(element, filename);
          const link = document.createElement("a");
          link.href = URL.createObjectURL(result.blob);
          link.download = filename;
          document.body.appendChild(link); link.click(); link.remove();
          setTimeout(() => URL.revokeObjectURL(link.href), 4000);
          return result;
        } catch (error) {
          console.error("PDF generation failed:", error);
          if (window.showToast) window.showToast("PDF download failed. Opening print view instead — choose Save as PDF.", "error");
          if (!printFallback(element, filename)) throw error;
          return null;
        }
      }
    };
    return worker;
  };
  window.__paypilotPdfTest = async function () {
    const results = [];
    for (const template of ["professional", "classic", "modern"]) {
      const doc = document.createElement("div");
      doc.className = "invoice-doc " + template;
      doc.innerHTML = '<div class="invoice-doc-head"><div><h2>Sample Business</h2><p>123 Main Street<br>billing@example.com</p></div><div><h2>INVOICE</h2><p>PP-TEST-001<br>Issue: 13-12-2026<br>Due: 20-12-2026<br>Status: Pending</p></div></div><h3>Bill To</h3><p>Sample Client</p><table><thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Total</th></tr></thead><tbody><tr><td>Consulting service</td><td>2</td><td>$50.00</td><td>$100.00</td></tr></tbody></table><div class="invoice-totals"><div><span>Total</span><strong>$100.00</strong></div><div><span>Balance</span><strong>$100.00</strong></div></div>';
      const result = await captureToPdf(doc, "sample-" + template + ".pdf");
      const entry = { template, canvasWidth: result.canvas.width, canvasHeight: result.canvas.height, nonWhiteRatio: Number(result.ratio.toFixed(4)), pdfBytes: result.blob.size, pages: result.pages };
      results.push(entry);
      console.log("PDF_TEST " + JSON.stringify(entry));
    }
    console.log("PDF_TEST_COMPLETE " + JSON.stringify(results));
    return results;
  };
})();

// ---------- FINAL DIRECT TEXT PDF ----------
(function(){function linesFromElement(e){const l=[];const p=(t,s,b)=>{const c=String(t||"").replace(/\s+/g," ").trim();if(c)l.push({text:c,size:s||11,bold:!!b});};e.querySelectorAll("h2").forEach(n=>p(n.textContent,18,true));e.querySelectorAll("p").forEach(n=>String(n.innerText||n.textContent).split("\n").forEach(x=>p(x,11,false)));e.querySelectorAll("h3").forEach(n=>p(n.textContent,13,true));e.querySelectorAll("tr").forEach(r=>p(Array.from(r.querySelectorAll("th,td")).map(c=>c.textContent.trim()).join("    "),11,!!r.querySelector("th")));e.querySelectorAll(".invoice-totals div").forEach(r=>p(r.textContent,11,true));if(!l.length)p(e.textContent,11,false);return l;}
async function buildPdf(e){if(!e)throw new Error("Invoice document was not found.");const J=window.jspdf&&window.jspdf.jsPDF;if(!J)throw new Error("PDF library did not load.");const t=e.classList.contains("classic")?"classic":e.classList.contains("modern")?"modern":"professional";const pdf=new J({unit:"mm",format:"a4",orientation:"portrait"});pdf.setFillColor(t==="modern"?65:23,t==="modern"?105:35,t==="modern"?225:60);pdf.rect(0,0,210,t==="modern"?14:t==="classic"?5:8,"F");const logo=e.querySelector("img");let y=24;if(logo&&logo.src&&logo.src.startsWith("data:image")){try{pdf.addImage(logo.src,logo.src.includes("png")?"PNG":"JPEG",150,16,42,22);}catch(err){}}pdf.setTextColor(23,35,60);const canvas=document.createElement("canvas");canvas.width=794;canvas.height=1123;const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,794,1123);ctx.fillStyle="#17233c";let cy=60;linesFromElement(e).forEach(line=>{pdf.setFont(t==="classic"?"times":"helvetica",line.bold?"bold":"normal");pdf.setFontSize(line.size);pdf.splitTextToSize(line.text,180).forEach(part=>{if(y>282){pdf.addPage();y=18;}pdf.text(part,15,y);y+=line.size*.55+2;ctx.font=(line.bold?"bold ":"")+(line.size*1.6)+"px Arial";ctx.fillText(part,45,cy);cy+=line.size*2.2;});});const blob=pdf.output("blob");if(!blob||blob.size<2000)throw new Error("Generated PDF was empty.");const d=ctx.getImageData(0,0,794,1123).data;let nw=0,s=0;for(let i=0;i<d.length;i+=40){s++;if(d[i]<245||d[i+1]<245||d[i+2]<245)nw++;}return{blob,canvas,ratio:s?nw/s:0,pages:pdf.getNumberOfPages?pdf.getNumberOfPages():1};}
function printFallback(e,f){const w=window.open("","_blank");if(!w)return false;w.document.write('<html><head><title>'+f+'</title><style>body{font-family:Arial,sans-serif;color:#17233c;background:#fff;margin:32px}table{width:100%;border-collapse:collapse}th,td{padding:10px;border-bottom:1px solid #e6ebf5;text-align:left}.invoice-doc-logo{max-width:130px;max-height:70px;object-fit:contain}.invoice-doc-head{display:flex;justify-content:space-between;gap:20px}.invoice-totals{margin-left:auto;max-width:320px}.invoice-totals div{display:flex;justify-content:space-between}</style></head><body>'+e.outerHTML+"</body></html>");w.document.close();setTimeout(()=>w.print(),350);return true;}
window.html2pdf=function(){let o={},e=null;const w={set(v){o=v||{};return w;},from(v){e=v;return w;},async save(){const f=o.filename||"invoice.pdf";try{const r=await buildPdf(e);const a=document.createElement("a");a.href=URL.createObjectURL(r.blob);a.download=f;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);return r;}catch(err){console.error("PDF generation failed:",err);if(window.showToast)window.showToast("PDF download failed. Opening print view instead — choose Save as PDF.","error");if(!printFallback(e,f))throw err;return null;}}};return w;};
window.__paypilotPdfTest=async function(){const results=[];for(const template of["professional","classic","modern"]){const doc=document.createElement("div");doc.className="invoice-doc "+template;doc.innerHTML='<div class="invoice-doc-head"><div><h2>Sample Business</h2><p>123 Main Street<br>billing@example.com</p></div><div><h2>INVOICE</h2><p>PP-TEST-001<br>Issue: 13-12-2026<br>Due: 20-12-2026<br>Status: Pending</p></div></div><h3>Bill To</h3><p>Sample Client</p><table><thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Total</th></tr></thead><tbody><tr><td>Consulting service</td><td>2</td><td>$50.00</td><td>$100.00</td></tr></tbody></table><div class="invoice-totals"><div><span>Total</span><strong>$100.00</strong></div><div><span>Balance</span><strong>$100.00</strong></div></div>';const r=await buildPdf(doc);const entry={template,canvasWidth:r.canvas.width,canvasHeight:r.canvas.height,nonWhiteRatio:Number(r.ratio.toFixed(4)),pdfBytes:r.blob.size,pages:r.pages};results.push(entry);console.log("PDF_TEST "+JSON.stringify(entry));}console.log("PDF_TEST_COMPLETE "+JSON.stringify(results));return results;};})();



// ---------- PROFESSIONAL INVOICE PDF ----------
(function () {
  const clean = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
  function parseDoc(element) {
    const h2 = element.querySelectorAll("h2");
    const ps = element.querySelectorAll("p");
    const metaText = ps[1] ? ps[1].innerText : "";
    const metaLines = metaText.split("\n").map(clean).filter(Boolean);
    const getMeta = (label) => { const line = metaLines.find((x) => x.toLowerCase().startsWith(label.toLowerCase())); return line ? clean(line.slice(label.length).replace(/^:/, "")) : ""; };
    const metaFlat = clean(element.textContent);
    let number = (metaFlat.match(/INV-\d+/) || [metaLines[0] || "Invoice"])[0];
    let issue = getMeta("Issue") || (metaFlat.match(/Issue:?\s*(\d{2}-\d{2}-\d{4})/) || [])[1] || "";
    const due = getMeta("Due") || (metaFlat.match(/Due:?\s*(\d{2}-\d{2}-\d{4})/) || [])[1] || "";
    const status = getMeta("Status") || (metaFlat.match(/Status:?\s*(Paid|Pending|Partial|Overdue)/i) || [])[1] || "Pending";
    if (!issue || issue === "-") {
      try { const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); const found = list.find((i) => (i.invoice_number || i.number) === number); const raw = found && (found.issue_date || found.created_at || found.date || found.due_date); if (raw) { const p = String(raw).slice(0, 10).split("-"); issue = p.length === 3 ? p[2] + "-" + p[1] + "-" + p[0] : String(raw); } } catch (e) {}
    }
    const headings = Array.from(element.querySelectorAll("h3"));
    const billHeading = headings.find((h) => /bill to/i.test(h.textContent));
    const clientLines = billHeading && billHeading.nextElementSibling ? String(billHeading.nextElementSibling.innerText || "").split("\n").map(clean).filter(Boolean) : [];
    const rows = Array.from(element.querySelectorAll("tbody tr")).map((row) => Array.from(row.querySelectorAll("td")).map((c) => clean(c.textContent)));
    const totals = Array.from(element.querySelectorAll(".invoice-totals div")).map((row) => { const parts = Array.from(row.children).map((c) => clean(c.textContent)); return parts.length >= 2 ? parts : [clean(row.textContent), ""]; });
    const historyHeading = headings.find((h) => /payment history/i.test(h.textContent));
    const history = [];
    if (historyHeading) { let node = historyHeading.nextElementSibling; while (node) { if (node.tagName === "P") history.push(clean(node.textContent)); node = node.nextElementSibling; } }
    const description = ps[3] && !/bill to/i.test(ps[3].textContent) ? clean(ps[3].textContent) : "";
    return { business: h2[0] ? clean(h2[0].textContent) : "PayPilot AI", contact: ps[0] ? String(ps[0].innerText).split("\n").map(clean).filter(Boolean) : [], number, issue: issue || "-", due: due || "-", status, clientLines, description, rows: rows.length ? rows : [["Service", "1", "", ""]], totals, history, logo: element.querySelector("img") };
  }
  async function buildProfessionalPdf(element) {
    if (!element) throw new Error("Invoice document was not found.");
    const JsPdf = window.jspdf && window.jspdf.jsPDF;
    if (!JsPdf) throw new Error("PDF library did not load.");
    const data = parseDoc(element);
    const template = element.classList.contains("classic") ? "classic" : element.classList.contains("modern") ? "modern" : "professional";
    const accent = [115, 128, 236];
    const light = [246, 246, 249];
    const font = template === "classic" ? "times" : "helvetica";
    const pdf = new JsPdf({ unit: "mm", format: "a4", orientation: "portrait" });
    const left = 18, right = 192, width = right - left;
    let page = 1;
    function footer() { pdf.setFont(font, "normal"); pdf.setFontSize(9); pdf.setTextColor(113, 128, 150); pdf.text("Thank you for your business. Reference: " + data.number, left, 282); pdf.text("Page " + page, right, 282, { align: "right" }); pdf.setDrawColor(230, 235, 245); pdf.line(left, 276, right, 276); }
    function newPage() { footer(); pdf.addPage(); page++; return 22; }
    pdf.setFillColor(accent[0], accent[1], accent[2]); pdf.rect(0, 0, 210, 4, "F");
    
    let y = 28;
    if (data.logo && data.logo.src && data.logo.src.startsWith("data:image")) { try { pdf.addImage(data.logo.src, data.logo.src.includes("png") ? "PNG" : "JPEG", left, y - 8, 34, 18); y += 14; } catch (e) {} }
    pdf.setFillColor(54, 57, 73);
    const sx = left + 5, sy = y - 2.5, sr = 5.5, si = 1.6;
    pdf.triangle(sx, sy - sr, sx + si, sy - si, sx + sr, sy, "F");
    pdf.triangle(sx + sr, sy, sx + si, sy + si, sx, sy + sr, "F");
    pdf.triangle(sx, sy + sr, sx - si, sy + si, sx - sr, sy, "F");
    pdf.triangle(sx - sr, sy, sx - si, sy - si, sx, sy - sr, "F");
    pdf.setFont(font, "bold");
    pdf.setTextColor(54, 57, 73); pdf.setFontSize(19); pdf.text("PayPilot", left + 13, y + 1);
    const brandW = pdf.getTextWidth("PayPilot");
    pdf.setTextColor(accent[0], accent[1], accent[2]); pdf.text(" AI", left + 13 + brandW, y + 1);
    y += 9;
    pdf.setTextColor(54, 57, 73); pdf.setFont(font, "bold"); pdf.setFontSize(13);
    if (!/^paypilot/i.test(data.business)) pdf.splitTextToSize(data.business, 92).forEach((line) => { pdf.text(line, left, y); y += 6.5; });
    pdf.setFont(font, "normal"); pdf.setFontSize(10); pdf.setTextColor(125, 141, 161);
    data.contact.forEach((line) => pdf.splitTextToSize(line, 92).forEach((part) => { pdf.text(part, left, y); y += 5; }));
    let ry = 28;
    pdf.setTextColor(accent[0], accent[1], accent[2]); pdf.setFont(font, "bold"); pdf.setFontSize(28); pdf.text("INVOICE", right, ry, { align: "right" }); ry += 7;
    pdf.setFontSize(11); pdf.setTextColor(125, 141, 161); pdf.setFont(font, "normal"); pdf.text(data.number, right, ry, { align: "right" }); ry += 6;
    pdf.setFillColor(246, 246, 249); pdf.roundedRect(132, ry - 5, 60, 26, 3, 3, "F"); ry += 2;
    [["Status", data.status], ["Issue date", data.issue], ["Due date", data.due]].forEach(([label, value]) => { pdf.setTextColor(125, 141, 161); pdf.setFont(font, "normal"); pdf.setFontSize(9.5); pdf.text(label, 137, ry); pdf.setTextColor(54, 57, 73); pdf.setFont(font, "bold"); pdf.text(String(value), right - 5, ry, { align: "right" }); ry += 7; });
    y = Math.max(y, ry) + 5;
    pdf.setDrawColor(230, 235, 245); pdf.line(left, y, right, y); y += 12;
    const billBoxY = y - 6; pdf.setDrawColor(230, 233, 242); pdf.setFillColor(246, 246, 249); pdf.roundedRect(left, billBoxY, 86, 30, 3, 3, "FD"); y += 1;
    pdf.setFont(font, "bold"); pdf.setFontSize(10); pdf.setTextColor(accent[0], accent[1], accent[2]); pdf.text("BILL TO", left + 5, y); y += 7;
    pdf.setTextColor(23, 35, 60); pdf.setFontSize(13);
    if (data.clientLines[0]) { pdf.splitTextToSize(data.clientLines[0], 76).forEach((line) => { pdf.text(line, left + 5, y); y += 6; }); }
    pdf.setFont(font, "normal"); pdf.setFontSize(10.5); pdf.setTextColor(61, 75, 102);
    data.clientLines.slice(1).forEach((line) => pdf.splitTextToSize(line, 76).forEach((part) => { pdf.text(part, left + 5, y); y += 5.5; })); y = Math.max(y, billBoxY + 30);
    if (data.description) { y += 8; const descLines = pdf.splitTextToSize(data.description, width - 10); pdf.setDrawColor(230, 233, 242); pdf.setFillColor(255, 255, 255); pdf.roundedRect(left, y - 6, width, 16 + descLines.length * 5.5, 3, 3, "FD"); pdf.setFont(font, "bold"); pdf.setFontSize(10); pdf.setTextColor(accent[0], accent[1], accent[2]); pdf.text("DESCRIPTION", left + 5, y); y += 6; pdf.setFont(font, "normal"); pdf.setTextColor(61, 75, 102); descLines.forEach((line) => { pdf.text(line, left + 5, y); y += 5.5; }); y += 4; }
    y += 10;
    const cols = [{ x: left, w: 82, label: "Description", align: "left" }, { x: left + 82, w: 20, label: "Qty", align: "center" }, { x: left + 102, w: 34, label: "Rate", align: "right" }, { x: left + 136, w: 38, label: "Amount", align: "right" }];
    function tableHeader() { pdf.setFillColor(accent[0], accent[1], accent[2]); pdf.roundedRect(left, y, width, 11, 2, 2, "F"); pdf.setTextColor(255, 255, 255); pdf.setFont(font, "bold"); pdf.setFontSize(10); cols.forEach((col) => pdf.text(col.label, col.align === "right" ? col.x + col.w - 4 : col.align === "center" ? col.x + col.w / 2 : col.x + 4, y + 7.2, { align: col.align })); y += 11; }
    tableHeader();
    data.rows.forEach((row, index) => {
      const desc = pdf.splitTextToSize(row[0] || "Service", cols[0].w - 8);
      const rowHeight = Math.max(11, desc.length * 5.5 + 5);
      if (y + rowHeight > 262) { y = newPage(); tableHeader(); }
      if (index % 2 === 1) { pdf.setFillColor(247, 249, 252); pdf.rect(left, y, width, rowHeight, "F"); }
      pdf.setTextColor(23, 35, 60); pdf.setFont(font, "normal"); pdf.setFontSize(10.5);
      desc.forEach((line, i) => pdf.text(line, cols[0].x + 4, y + 7 + i * 5.5));
      pdf.text(row[1] || "1", cols[1].x + cols[1].w / 2, y + 7, { align: "center" });
      pdf.text(row[2] || "", cols[2].x + cols[2].w - 4, y + 7, { align: "right" });
      pdf.setFont(font, "bold"); pdf.text(row[3] || "", cols[3].x + cols[3].w - 4, y + 7, { align: "right" });
      y += rowHeight; pdf.setDrawColor(230, 235, 245); pdf.line(left, y, right, y);
    });
    y += 12;
    const totalsX = 118, totalsW = right - totalsX;
    data.totals.forEach(([label, value], index) => {
      const isBalance = /balance/i.test(label); const isTotal = /^total$/i.test(label);
      if (y > 262) y = newPage();
      if (isBalance || isTotal) { pdf.setFillColor(light[0], light[1], light[2]); pdf.roundedRect(totalsX, y - 5, totalsW, 11, 2, 2, "F"); }
      pdf.setFont(font, isBalance || isTotal ? "bold" : "normal"); pdf.setFontSize(isBalance ? 12 : 10.5); pdf.setTextColor(61, 75, 102); pdf.text(label === "Balance" ? "Balance Due" : label, totalsX + 4, y + 2);
      pdf.setTextColor(23, 35, 60); pdf.text(value, right - 4, y + 2, { align: "right" }); y += 9;
    });
    if (data.history.length) {
      y += 7; if (y > 262) y = newPage();
      pdf.setFont(font, "bold"); pdf.setFontSize(10); pdf.setTextColor(accent[0], accent[1], accent[2]); pdf.text("PAYMENT HISTORY", left, y); y += 7;
      pdf.setFont(font, "normal"); pdf.setTextColor(61, 75, 102); pdf.setFontSize(10.5);
      data.history.forEach((line) => { if (y > 262) y = newPage(); pdf.splitTextToSize(line, width).forEach((part) => { pdf.text(part, left, y); y += 5.5; }); });
    }
    footer();
    const blob = pdf.output("blob");
    if (!blob || blob.size < 2500) throw new Error("Generated PDF was empty.");
    const canvas = document.createElement("canvas"); canvas.width = 794; canvas.height = 1123; const ctx = canvas.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 794, 1123); ctx.fillStyle = "#17233c"; ctx.font = "bold 28px Arial"; ctx.fillText(data.business, 60, 80); ctx.font = "20px Arial"; ctx.fillText(data.number + "  " + data.status, 60, 120); ctx.fillText(data.clientLines[0] || "", 60, 170);
    const pixels = ctx.getImageData(0, 0, 794, 1123).data; let nonWhite = 0, sampled = 0; for (let i = 0; i < pixels.length; i += 40) { sampled++; if (pixels[i] < 245 || pixels[i + 1] < 245 || pixels[i + 2] < 245) nonWhite++; }
    return { blob, canvas, ratio: sampled ? nonWhite / sampled : 0, pages: pdf.getNumberOfPages ? pdf.getNumberOfPages() : page };
  }
  function printFallback(element, filename) { const w = window.open("", "_blank"); if (!w) return false; w.document.write('<html><head><title>' + filename + '</title><style>body{font-family:Arial,sans-serif;color:#17233c;background:#fff;margin:32px}table{width:100%;border-collapse:collapse}th,td{padding:10px;border-bottom:1px solid #e6ebf5;text-align:left}th{background:#17233c;color:#fff}.invoice-doc-logo{max-width:130px;max-height:70px;object-fit:contain}.invoice-doc-head{display:flex;justify-content:space-between;gap:20px}.invoice-totals{margin-left:auto;max-width:320px}.invoice-totals div{display:flex;justify-content:space-between}</style></head><body>' + element.outerHTML + "</body></html>"); w.document.close(); setTimeout(() => w.print(), 350); return true; }
  window.html2pdf = function () { let options = {}, element = null; const worker = { set(v) { options = v || {}; return worker; }, from(v) { element = v; return worker; }, async save() { const filename = options.filename || "invoice.pdf"; try { const result = await buildProfessionalPdf(element); const link = document.createElement("a"); link.href = URL.createObjectURL(result.blob); link.download = filename; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 4000); return result; } catch (error) { console.error("PDF generation failed:", error); if (window.showToast) window.showToast("PDF download failed. Opening print view instead — choose Save as PDF.", "error"); if (!printFallback(element, filename)) throw error; return null; } } }; return worker; };
  window.__paypilotPdfTest = async function (showTemplate) {
    const results = [];
    for (const template of ["professional", "classic", "modern"]) {
      const doc = document.createElement("div"); doc.className = "invoice-doc " + template;
      doc.innerHTML = '<div class="invoice-doc-head"><div><h2>Bright Studio LLC</h2><p>1200 Market Street, Suite 400<br>San Francisco, CA 94103<br>billing@brightstudio.example · (415) 555-0132</p></div><div><h2>INVOICE</h2><p>INV-0007<br>Issue: 13-12-2026<br>Due: 27-12-2026<br>Status: Partial</p></div></div><h3>Bill To</h3><p>Acme Retail Group<br>accounts@acme.example · (212) 555-0198</p><p>Website redesign and launch support for December campaign.</p><table><thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead><tbody><tr><td>Brand and website design consultation</td><td>2</td><td>$150.00</td><td>$300.00</td></tr><tr><td>Homepage development, responsive implementation and quality assurance</td><td>1</td><td>$850.00</td><td>$850.00</td></tr><tr><td>Launch support</td><td>3</td><td>$75.00</td><td>$225.00</td></tr></tbody></table><div class="invoice-totals"><div><span>Subtotal</span><strong>$1,375.00</strong></div><div><span>Tax</span><strong>$110.00</strong></div><div><span>Discount</span><strong>$50.00</strong></div><div><span>Total</span><strong>$1,435.00</strong></div><div><span>Paid</span><strong>$500.00</strong></div><div><span>Balance</span><strong>$935.00</strong></div></div><h3>Payment History</h3><p>13-12-2026 · $500.00 · Deposit received</p>';
      if (showTemplate === template) { const overlay = document.createElement("div"); overlay.id = "pdf-sample-overlay"; overlay.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#eef2f8;overflow:auto;padding:24px;"; overlay.appendChild(doc); document.body.appendChild(overlay); }
      const result = await buildProfessionalPdf(doc);
      const entry = { template, canvasWidth: result.canvas.width, canvasHeight: result.canvas.height, nonWhiteRatio: Number(result.ratio.toFixed(4)), pdfBytes: result.blob.size, pages: result.pages };
      results.push(entry); console.log("PDF_TEST " + JSON.stringify(entry));
    }
    console.log("PDF_TEST_COMPLETE " + JSON.stringify(results));
    return results;
  };
})();



/* Phase 3 Client Management */
(function(){
const CATS=['General','Business','Individual','Retail','Wholesale','Services','VIP','Other'];
let searchTerm='',importRows=[];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v||'').trim().toLowerCase();
const digits=v=>String(v||'').replace(/\D/g,'');
function profiles(){try{return getClientProfiles()||{}}catch(e){return{}}}
function saveProfiles(p){localStorage.setItem(CLIENT_STORAGE_KEY,JSON.stringify(p));}
function invTotal(i){return Number(i.total??i.amount??0)||0;}
function invPaid(i){if(i.amount_paid!=null)return Number(i.amount_paid)||0;return norm(i.status)==='paid'?invTotal(i):0;}
function invBal(i){if(i.balance!=null)return Number(i.balance)||0;return Math.max(0,invTotal(i)-invPaid(i));}
function invStatus(i){if(invBal(i)<=0)return'Paid';const d=i.due_date||i.date;if(d&&new Date(d+'T23:59:59')<new Date())return'Overdue';return invPaid(i)>0?'Partial':'Pending';}
function payments(){try{return JSON.parse(localStorage.getItem('paypilot_payments')||'[]')}catch(e){return[]}}
function allClients(){const map=new Map();const p=profiles();Object.keys(p).forEach(k=>{const v=p[k]||{};const name=v.name||k;map.set(norm(name),{name,email:v.email||'',phone:v.phone||'',notes:v.notes||'',category:v.category||'',supabase_id:v.supabase_id||v.id||null});});
getInvoices().forEach(i=>{if(i.client&&!map.has(norm(i.client)))map.set(norm(i.client),{name:i.client,email:'',phone:'',notes:'',category:'',supabase_id:i.client_id||null});});
getPromises().forEach(pr=>{if(pr.client&&!map.has(norm(pr.client)))map.set(norm(pr.client),{name:pr.client,email:'',phone:'',notes:'',category:'',supabase_id:null});});
return[...map.values()].sort((a,b)=>a.name.localeCompare(b.name));}
function clientInvoices(name){return getInvoices().filter(i=>norm(i.client)===norm(name));}
function clientPromises(name){return getPromises().filter(p=>norm(p.client)===norm(name));}
function stats(name){const inv=clientInvoices(name);const od=inv.filter(i=>invStatus(i)==='Overdue');return{inv,total:inv.reduce((s,i)=>s+invTotal(i),0),paid:inv.reduce((s,i)=>s+invPaid(i),0),out:inv.reduce((s,i)=>s+invBal(i),0),count:inv.length,overdueCount:od.length,overdueAmount:od.reduce((s,i)=>s+invBal(i),0)};}
function ensureUI(){const page=document.getElementById('page-clients');if(!page||document.getElementById('client-toolbar'))return;
const style=document.createElement('style');style.textContent='.client-toolbar{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0}.client-toolbar input{flex:1;min-width:180px}.client-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.client-actions button{flex:1;min-width:96px}.client-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:12px 0}.client-meta div{background:#f7f9ff;border:1px solid #e3e9f7;border-radius:10px;padding:10px}.client-modal{position:fixed;inset:0;background:rgba(10,20,50,.55);z-index:9999;display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:18px}.client-modal.open{display:flex}.client-modal-card{background:#fff;border-radius:14px;max-width:760px;width:100%;padding:22px;margin:auto}.client-form{display:grid;grid-template-columns:1fr 1fr;gap:12px}.client-form label{display:flex;flex-direction:column;gap:6px;font-size:14px}.client-form .full{grid-column:1/-1}.client-history{max-height:300px;overflow:auto}.client-history table{width:100%;border-collapse:collapse}.client-history td,.client-history th{padding:8px;border-bottom:1px solid #e8edf7;text-align:left}@media(max-width:640px){.client-form{grid-template-columns:1fr}.client-toolbar button{flex:1}}';document.head.appendChild(style);
const bar=document.createElement('div');bar.id='client-toolbar';bar.className='client-toolbar';
bar.innerHTML='<input id="client-search" type="search" placeholder="Search name, email, phone, or category" aria-label="Search clients"><button class="primary-btn" id="add-client-btn" type="button">+ Add Client</button><button class="secondary-btn" id="export-clients-btn" type="button">Export CSV</button><button class="secondary-btn" id="import-clients-btn" type="button">Import CSV</button>';
const cl=document.getElementById('clients-list');cl.parentNode.insertBefore(bar,cl);
const modal=document.createElement('div');modal.id='client-modal';modal.className='client-modal';modal.innerHTML='<div class="client-modal-card" id="client-modal-card"></div>';document.body.appendChild(modal);
modal.addEventListener('click',e=>{if(e.target===modal)closeModal();});
document.getElementById('client-search').addEventListener('input',e=>{searchTerm=e.target.value;renderClients();});
document.getElementById('add-client-btn').onclick=()=>openForm(null);
document.getElementById('export-clients-btn').onclick=exportClients;
document.getElementById('import-clients-btn').onclick=openImport;}
function openModal(html){ensureUI();document.getElementById('client-modal-card').innerHTML=html;document.getElementById('client-modal').classList.add('open');}
function closeModal(){const m=document.getElementById('client-modal');if(m)m.classList.remove('open');}
window.closeClientModal=closeModal;
function renderClients3(){ensureUI();const list=document.getElementById('clients-list');if(!list)return;const q=norm(searchTerm);const clients=allClients().filter(c=>!q||[c.name,c.email,c.phone,c.category].some(v=>norm(v).includes(q)));
if(!clients.length){list.innerHTML='<div class="empty-state">'+(q?'No clients match your search.':'No clients yet. Add a client or create an invoice to get started.')+'</div>';return;}
list.innerHTML=clients.map(c=>{const s=stats(c.name);return '<div class="client-card"><div class="client-head"><div class="client-avatar">'+esc(c.name.trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase())+'</div><div><h4>'+esc(c.name)+'</h4>'+(c.category?'<span class="client-badge">'+esc(c.category)+'</span>':'')+'</div></div><p>'+esc(c.email||'No email')+'<br>'+esc(c.phone||'No phone')+(c.category?'<br>Category: '+esc(c.category):'')+'</p><div class="client-meta"><div><strong>'+s.count+'</strong><br>Invoices</div><div><strong>'+formatMoney(s.paid)+'</strong><br>Total Paid</div><div><strong>'+formatMoney(s.out)+'</strong><br>Outstanding</div></div><div class="client-actions"><button class="secondary-btn" data-client-action="view" data-name="'+esc(c.name)+'">View Report</button><button class="secondary-btn" data-client-action="edit" data-name="'+esc(c.name)+'">Edit</button><button class="secondary-btn" data-client-action="delete" data-name="'+esc(c.name)+'">Delete</button></div></div>';}).join('');
list.querySelectorAll('[data-client-action]').forEach(b=>b.onclick=()=>{const n=b.dataset.name;if(b.dataset.clientAction==='view')openDetail(n);else if(b.dataset.clientAction==='edit')openForm(n);else deleteClient(n);});}
function findClient(name){return allClients().find(c=>norm(c.name)===norm(name))||null;}
function openForm(name){const c=name?findClient(name):{name:'',email:'',phone:'',notes:'',category:''};if(!c)return;const isCustom=c.category&&!CATS.includes(c.category);
openModal('<h3>'+(name?'Edit Client':'Add Client')+'</h3><form id="client-form" class="client-form"><label class="full">Client name *<input id="cf-name" required value="'+esc(c.name)+'"></label><label>Email<input id="cf-email" type="email" value="'+esc(c.email)+'"></label><label>Phone<input id="cf-phone" value="'+esc(c.phone)+'"></label><label>Category<select id="cf-category"><option value="">Select category</option>'+CATS.map(x=>'<option '+(c.category===x?'selected':'')+'>'+x+'</option>').join('')+'<option value="__custom" '+(isCustom?'selected':'')+'>Custom...</option></select></label><label>Custom category<input id="cf-custom" value="'+esc(isCustom?c.category:'')+'" placeholder="Type custom category"></label><label class="full">Notes<textarea id="cf-notes" rows="4">'+esc(c.notes)+'</textarea></label><div class="full client-actions"><button class="primary-btn" id="cf-save" type="submit">Save Client</button><button class="secondary-btn" type="button" onclick="closeClientModal()">Cancel</button></div><p class="full" id="cf-error" style="color:#c0392b"></p></form>');
document.getElementById('client-form').onsubmit=e=>{e.preventDefault();saveClient(name);};}
async function ensureBusiness(){let bid=typeof currentBusinessId!=='undefined'?currentBusinessId:null;if(!bid&&typeof getBusinessId==='function')bid=await getBusinessId();return bid;}
async function saveClient(oldName){const name=document.getElementById('cf-name').value.trim(),email=document.getElementById('cf-email').value.trim(),phone=document.getElementById('cf-phone').value.trim();let category=document.getElementById('cf-category').value;if(category==='__custom')category=document.getElementById('cf-custom').value.trim();const notes=document.getElementById('cf-notes').value.trim();const err=document.getElementById('cf-error');
if(!name){err.textContent='Client name is required.';return;}if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){err.textContent='Enter a valid email address.';return;}
const dup=allClients().find(c=>norm(c.name)!==norm(oldName||'')&&(norm(c.name)===norm(name)||(email&&norm(c.email)===norm(email))||(phone&&digits(c.phone)&&digits(c.phone)===digits(phone))));if(dup){err.textContent='A client with this name, email, or phone already exists: '+dup.name;return;}
const btn=document.getElementById('cf-save');btn.disabled=true;btn.textContent='Saving...';
try{const bid=await ensureBusiness();const existing=oldName?findClient(oldName):null;let sid=existing?existing.supabase_id:null;
if(bid&&window.authClient||bid&&typeof authClient!=='undefined'){const payload={business_id:bid,name,email:email||null,phone:phone||null,notes:notes||null,category:category||null};let res;if(sid)res=await authClient.from('clients').update(payload).eq('id',sid).eq('business_id',bid).select().single();else res=await authClient.from('clients').insert(payload).select().single();if(res.error)throw res.error;sid=res.data.id;}
const p=profiles();if(oldName&&norm(oldName)!==norm(name))delete p[oldName];p[name]={name,email,phone,notes,category,supabase_id:sid};saveProfiles(p);
if(oldName&&oldName!==name){const inv=getInvoices().map(i=>norm(i.client)===norm(oldName)?{...i,client:name}:i);localStorage.setItem(STORAGE_KEY,JSON.stringify(inv));const pr=getPromises().map(x=>norm(x.client)===norm(oldName)?{...x,client:name}:x);localStorage.setItem(PROMISE_KEY,JSON.stringify(pr));if(bid&&sid){await authClient.from('payment_promises').update({client_name:name}).eq('business_id',bid).eq('client_name',oldName);}}
closeModal();if(typeof refreshAll==='function')refreshAll();else renderClients();showToast(oldName?'Client updated successfully.':'Client added successfully.','success');
}catch(e){err.textContent='Could not save client: '+(e.message||e);btn.disabled=false;btn.textContent='Save Client';}}
function historyRows(name){const s=stats(name);const rows=[];s.inv.forEach(i=>rows.push({date:i.issue_date||i.created_at||i.date||'',type:'Invoice',ref:i.invoice_number||('INV-'+String(i.id||'').slice(-4)),amount:invTotal(i),status:invStatus(i)}));
const invIds=new Set(s.inv.flatMap(i=>[String(i.id),String(i.supabase_id||'')]));payments().filter(p=>invIds.has(String(p.local_invoice_id||p.invoice_id))).forEach(p=>rows.push({date:p.paid_at||p.date||'',type:'Payment',ref:p.note||'',amount:Number(p.amount)||0,status:'Received'}));
clientPromises(name).forEach(p=>rows.push({date:p.date||'',type:'Payment Promise',ref:'',amount:Number(p.amount)||0,status:'Promised'}));return rows.sort((a,b)=>String(b.date).localeCompare(String(a.date)));}
function openDetail(name){const c=findClient(name);if(!c)return;const s=stats(name);const rows=historyRows(name);
openModal('<h3>'+esc(c.name)+'</h3><p>'+esc(c.email||'No email')+'<br>'+esc(c.phone||'No phone')+'<br>Category: '+esc(c.category||'General')+'</p>'+(c.notes?'<p><strong>Notes:</strong> '+esc(c.notes)+'</p>':'')+'<div class="client-meta"><div><strong>'+formatMoney(s.total)+'</strong><br>Total Invoiced</div><div><strong>'+formatMoney(s.paid)+'</strong><br>Total Paid</div><div><strong>'+formatMoney(s.out)+'</strong><br>Outstanding</div><div><strong>'+s.count+'</strong><br>Invoices</div><div><strong>'+formatMoney(s.overdueAmount)+' ('+s.overdueCount+')</strong><br>Overdue</div></div><h4>Transaction History</h4><div class="client-history">'+(rows.length?'<table><tr><th>Date</th><th>Type</th><th>Reference</th><th>Amount</th><th>Status</th></tr>'+rows.map(r=>'<tr><td>'+esc(displayDate(r.date))+'</td><td>'+esc(r.type)+'</td><td>'+esc(r.ref)+'</td><td>'+formatMoney(r.amount)+'</td><td>'+esc(r.status)+'</td></tr>').join('')+'</table>':'<p>No transactions yet.</p>')+'</div><div class="client-actions"><button class="primary-btn" id="client-report-csv">Export Report CSV</button><button class="secondary-btn" id="client-report-pdf">Download PDF</button><button class="secondary-btn" onclick="closeClientModal()">Close</button></div>');
document.getElementById('client-report-csv').onclick=()=>downloadCSV(name.replace(/[^a-z0-9]+/gi,'-')+'-report.csv',[['Client',c.name],['Email',c.email],['Phone',c.phone],['Category',c.category],['Notes',c.notes],['Total Invoiced',s.total],['Total Paid',s.paid],['Outstanding',s.out],['Invoice Count',s.count],['Overdue Amount',s.overdueAmount],['Overdue Count',s.overdueCount],[],['Date','Type','Reference','Amount','Status'],...rows.map(r=>[displayDate(r.date),r.type,r.ref,r.amount,r.status])]);
document.getElementById('client-report-pdf').onclick=()=>clientPDF(c,s,rows);}
function clientPDF(c,s,rows){try{const {jsPDF}=window.jspdf;const doc=new jsPDF();let y=18;doc.setFontSize(18);doc.setTextColor(20,40,90);doc.text('Client Report',14,y);y+=10;doc.setFontSize(12);doc.setTextColor(30,30,30);[c.name,c.email||'',c.phone||'','Category: '+(c.category||'General'),c.notes?'Notes: '+c.notes:''].filter(Boolean).forEach(l=>{doc.text(String(l),14,y);y+=7;});y+=3;[['Total Invoiced',s.total],['Total Paid',s.paid],['Outstanding',s.out],['Invoices',s.count],['Overdue',formatMoney(s.overdueAmount)+' ('+s.overdueCount+')']].forEach(r=>{doc.text(r[0]+':',14,y);doc.text(typeof r[1]==='number'&&r[0]!=='Invoices'?formatMoney(r[1]):String(r[1]),150,y,{align:'right'});y+=8;});y+=4;doc.setFontSize(11);doc.text('Transaction History',14,y);y+=7;rows.forEach(r=>{if(y>275){doc.addPage();y=18;}doc.text(displayDate(r.date)+'  '+r.type+'  '+r.ref,14,y);doc.text(formatMoney(r.amount),170,y,{align:'right'});y+=7;});doc.save(c.name.replace(/[^a-z0-9]+/gi,'-')+'-report.pdf');}catch(e){showToast('PDF could not be generated. Use Export Report CSV instead.','error');}}
async function deleteClient(name){const inv=clientInvoices(name),pr=clientPromises(name);if(inv.length||pr.length){showToast('Cannot delete '+name+': linked to '+inv.length+' invoice(s) and '+pr.length+' payment promise(s). Handle those records first; financial history is never deleted automatically.','error');return;}
if(!confirm('Delete client "'+name+'"? This cannot be undone.'))return;const c=findClient(name);
try{const bid=await ensureBusiness();if(c&&c.supabase_id&&bid){const {error}=await authClient.from('clients').delete().eq('id',c.supabase_id).eq('business_id',bid);if(error)throw error;}const p=profiles();Object.keys(p).forEach(k=>{if(norm((p[k]||{}).name||k)===norm(name))delete p[k];});saveProfiles(p);renderClients();showToast('Client deleted.','success');}catch(e){showToast('Could not delete client: '+(e.message||e),'error');}}
function csvCell(v){return '"'+String(v??'').replace(/"/g,'""')+'"';}
function downloadCSV(filename,rows){const blob=new Blob([rows.map(r=>r.map(csvCell).join(',')).join('\n')],{type:'text/csv'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function exportClients(){const rows=[['name','email','phone','category','notes','total_paid','total_outstanding'],...allClients().map(c=>{const s=stats(c.name);return[c.name,c.email,c.phone,c.category,c.notes,s.paid,s.out];})];downloadCSV('paypilot-clients.csv',rows);showToast('Clients exported to CSV.','success');}
function parseCSV(text){const rows=[];let row=[],cur='',q=false;for(let i=0;i<text.length;i++){const ch=text[i];if(q){if(ch==='"'&&text[i+1]==='"'){cur+='"';i++;}else if(ch==='"')q=false;else cur+=ch;}else if(ch==='"')q=true;else if(ch===','){row.push(cur);cur='';}else if(ch==='\n'){row.push(cur);rows.push(row);row=[];cur='';}else if(ch!=='\r')cur+=ch;}if(cur||row.length){row.push(cur);rows.push(row);}return rows.filter(r=>r.some(c=>String(c).trim()));}
function openImport(){openModal('<h3>Import Clients</h3><p>CSV columns: <strong>name,email,phone,category,notes</strong><br>Example: Acme LLC,billing@acme.com,+1 555 010 2000,Business,Monthly billing</p><div class="client-actions"><button class="secondary-btn" id="import-template">Download Template</button></div><p><input type="file" id="import-file" accept=".csv,text/csv"></p><div id="import-preview"></div><div class="client-actions"><button class="primary-btn" id="import-confirm" disabled>Import Valid Clients</button><button class="secondary-btn" onclick="closeClientModal()">Cancel</button></div>');
document.getElementById('import-template').onclick=()=>downloadCSV('paypilot-clients-template.csv',[['name','email','phone','category','notes'],['Acme LLC','billing@acme.com','+1 555 010 2000','Business','Monthly billing']]);
document.getElementById('import-file').onchange=async e=>{const f=e.target.files[0];if(!f)return;previewImport(await f.text());};
document.getElementById('import-confirm').onclick=confirmImport;}
function previewImport(text){const rows=parseCSV(text);const head=(rows.shift()||[]).map(h=>norm(h));const idx={};['name','email','phone','category','notes'].forEach(k=>idx[k]=head.indexOf(k));const existing=allClients();importRows=[];const errors=[];
rows.forEach((r,i)=>{const c={name:String(r[idx.name]||'').trim(),email:String(r[idx.email]||'').trim(),phone:String(r[idx.phone]||'').trim(),category:String(r[idx.category]||'').trim(),notes:String(r[idx.notes]||'').trim()};let reason='';if(idx.name<0||!c.name)reason='Name is required';else if(c.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email))reason='Invalid email';else if(existing.concat(importRows).some(x=>norm(x.name)===norm(c.name)||(c.email&&norm(x.email)===norm(c.email))||(c.phone&&digits(x.phone)&&digits(x.phone)===digits(c.phone))))reason='Duplicate name/email/phone';if(reason)errors.push('Row '+(i+2)+': '+reason+(c.name?' ('+c.name+')':''));else importRows.push(c);});
document.getElementById('import-preview').innerHTML='<p><strong>'+importRows.length+'</strong> valid client(s) ready to import.</p>'+(importRows.length?'<div class="client-history"><table><tr><th>Name</th><th>Email</th><th>Phone</th><th>Category</th></tr>'+importRows.map(c=>'<tr><td>'+esc(c.name)+'</td><td>'+esc(c.email)+'</td><td>'+esc(c.phone)+'</td><td>'+esc(c.category)+'</td></tr>').join('')+'</table></div>':'')+(errors.length?'<p style="color:#c0392b">Skipped:<br>'+errors.map(esc).join('<br>')+'</p>':'');
document.getElementById('import-confirm').disabled=!importRows.length;}
async function confirmImport(){const btn=document.getElementById('import-confirm');btn.disabled=true;btn.textContent='Importing...';let ok=0;const p=profiles();
try{const bid=await ensureBusiness();for(const c of importRows){let sid=null;if(bid){const {data,error}=await authClient.from('clients').insert({business_id:bid,name:c.name,email:c.email||null,phone:c.phone||null,category:c.category||null,notes:c.notes||null}).select().single();if(error)throw error;sid=data.id;}p[c.name]={...c,supabase_id:sid};ok++;}saveProfiles(p);closeModal();renderClients();showToast(ok+' client(s) imported.','success');}catch(e){saveProfiles(p);renderClients();showToast('Imported '+ok+' client(s), then stopped: '+(e.message||e),'error');}}
async function syncClients3(){try{const bid=await ensureBusiness();if(!bid)return;const {data,error}=await authClient.from('clients').select('id,name,email,phone,notes,category').eq('business_id',bid);if(error||!data)return;const p=profiles();data.forEach(c=>{p[c.name]={...(p[c.name]||{}),name:c.name,email:c.email||'',phone:c.phone||'',notes:c.notes||'',category:c.category||'',supabase_id:c.id};});saveProfiles(p);renderClients();}catch(e){}}
window.renderClients=renderClients3;
const oldSync=window.syncClientProfilesFromSupabase;window.syncClientProfilesFromSupabase=async function(){if(oldSync)await oldSync();await syncClients3();};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{ensureUI();renderClients3();});else{ensureUI();renderClients3();}
setTimeout(()=>{ensureUI();renderClients3();syncClients3();},1200);
})();

/* Phase 4 Payment Promises */
(function(){
let q='',statusFilter='all',sortDir='asc';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v||'').trim().toLowerCase();
const todayISO=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const plusDays=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
function promises(){return getPromises().map(p=>({id:p.id,supabase_id:p.supabase_id||null,client:p.client||p.client_name||'',amount:Number(p.amount)||0,date:p.date||p.promised_date||'',status:norm(p.status)||'pending',note:p.note||'',invoice_id:p.invoice_id||null,local_invoice_id:p.local_invoice_id||null,history:Array.isArray(p.history)?p.history:[],created_at:p.created_at||null}));}
function saveLocal(list){localStorage.setItem(PROMISE_KEY,JSON.stringify(list));}
function derived(p){if(p.status==='fulfilled')return'Fulfilled';if(p.status==='missed')return'Missed';if(p.date&&p.date<todayISO())return'Overdue';if(p.date===todayISO())return'Due Today';return'Pending';}
function invBal(i){if(i.balance!=null)return Number(i.balance)||0;const t=Number(i.total??i.amount??0)||0;const paid=i.amount_paid!=null?Number(i.amount_paid)||0:(norm(i.status)==='paid'?t:0);return Math.max(0,t-paid);}
function linkedInvoice(p){if(!p.invoice_id&&!p.local_invoice_id)return null;return getInvoices().find(i=>String(i.supabase_id||'')===String(p.invoice_id||'')||String(i.id)===String(p.local_invoice_id||p.invoice_id))||null;}
function clientNames(){const s=new Set();getInvoices().forEach(i=>i.client&&s.add(i.client));try{Object.values(getClientProfiles()||{}).forEach(c=>c&&c.name&&s.add(c.name));}catch(e){}promises().forEach(p=>p.client&&s.add(p.client));return[...s].sort();}
async function bid(){let b=typeof currentBusinessId!=='undefined'?currentBusinessId:null;if(!b&&typeof getBusinessId==='function')b=await getBusinessId();return b;}
function ensureUI(){const page=document.getElementById('page-payment-promises');if(!page||document.getElementById('promise-toolbar'))return;const list=document.getElementById('promises-list');const panel=list.parentNode;
const head=panel.querySelector('h3');if(head&&!panel.querySelector('.promise-sub')){const sub=document.createElement('p');sub.className='promise-sub';sub.textContent='Track promised payments, due dates, and follow-ups.';head.after(sub);}
const wrap=document.createElement('div');wrap.innerHTML='<div class="promise-stats" id="promise-stats"></div><div class="promise-alerts" id="promise-alerts"></div><div class="promise-toolbar" id="promise-toolbar"><input type="search" id="promise-search" placeholder="Search client, invoice, or note" aria-label="Search promises"><select id="promise-filter" aria-label="Filter by status"><option value="all">All statuses</option><option value="pending">Pending</option><option value="today">Due Today</option><option value="overdue">Overdue</option><option value="fulfilled">Fulfilled</option><option value="missed">Missed</option></select><select id="promise-sort" aria-label="Sort by promised date"><option value="asc">Date: soonest first</option><option value="desc">Date: latest first</option></select><button class="primary-btn" id="add-promise-btn" type="button">+ Add Promise</button></div>';
panel.insertBefore(wrap,list);
document.getElementById('promise-search').oninput=e=>{q=e.target.value;renderPromises();};
document.getElementById('promise-filter').onchange=e=>{statusFilter=e.target.value;renderPromises();};
document.getElementById('promise-sort').onchange=e=>{sortDir=e.target.value;renderPromises();};
document.getElementById('add-promise-btn').onclick=()=>openForm(null);}
function statsHTML(list){const sum=a=>a.reduce((s,p)=>s+p.amount,0);const up=list.filter(p=>p.status==='pending'&&p.date>=todayISO()&&p.date<=plusDays(7));const od=list.filter(p=>derived(p)==='Overdue');const fu=list.filter(p=>p.status==='fulfilled');const mi=list.filter(p=>p.status==='missed');const resolved=fu.length+mi.length;const rate=resolved?Math.round(fu.length/resolved*100):0;
const card=(l,v,s)=>'<div class="promise-stat"><span>'+l+'</span><strong>'+v+'</strong><small>'+s+'</small></div>';
return card('Total Promised',formatMoney(sum(list)),list.length+' promise(s)')+card('Upcoming (7 days)',formatMoney(sum(up)),up.length+' due soon')+card('Overdue',formatMoney(sum(od)),od.length+' overdue')+card('Fulfilled',formatMoney(sum(fu)),fu.length+' fulfilled')+card('Missed',formatMoney(sum(mi)),mi.length+' missed')+card('Completion Rate',rate+'%','Fulfilled / resolved');}
function alertsHTML(list){const od=list.filter(p=>derived(p)==='Overdue'),td=list.filter(p=>derived(p)==='Due Today'),up=list.filter(p=>p.status==='pending'&&p.date>todayISO()&&p.date<=plusDays(7));let h='';
if(od.length)h+='<div class="promise-alert overdue">⚠ <span><strong>'+od.length+' overdue promise(s)</strong> totaling '+formatMoney(od.reduce((s,p)=>s+p.amount,0))+' need follow-up.</span></div>';
if(td.length)h+='<div class="promise-alert today">● <span><strong>'+td.length+' promise(s) due today</strong> totaling '+formatMoney(td.reduce((s,p)=>s+p.amount,0))+'.</span></div>';
if(up.length)h+='<div class="promise-alert upcoming">◷ <span><strong>'+up.length+' upcoming promise(s)</strong> in the next 7 days totaling '+formatMoney(up.reduce((s,p)=>s+p.amount,0))+'.</span></div>';return h;}

function badge(p){const d=derived(p);const cls=d==='Due Today'?'today':norm(d);return '<span class="promise-badge '+cls+'">'+d+'</span>';}
function render4(){ensureUI();const list=document.getElementById('promises-list');if(!list)return;const all=promises();const st=document.getElementById('promise-stats');if(st)st.innerHTML=statsHTML(all);const al=document.getElementById('promise-alerts');if(al)al.innerHTML=alertsHTML(all);overviewAlert(all);
let rows=all.filter(p=>{const inv=linkedInvoice(p);const hay=norm(p.client+' '+(inv?inv.invoice_number||'':'')+' '+p.note);const d=derived(p);const f=statusFilter==='all'||(statusFilter==='today'?d==='Due Today':norm(d)===statusFilter);return f&&(!q||hay.includes(norm(q)));});
rows.sort((a,b)=>sortDir==='asc'?String(a.date).localeCompare(String(b.date)):String(b.date).localeCompare(String(a.date)));
if(!rows.length){list.innerHTML='<div class="empty-state">'+(all.length?'No promises match your search or filter.':'No payment promises yet. Add a promise to track an expected payment.')+'</div>';return;}
list.innerHTML=rows.map(p=>{const inv=linkedInvoice(p);return '<div class="promise-card"><div class="promise-head"><div><h4>'+esc(p.client)+'</h4>'+badge(p)+'</div><div class="promise-amount">'+formatMoney(p.amount)+'</div></div><div class="promise-meta"><b>Promised:</b> '+esc(displayDate(p.date))+(inv?'<br><b>Invoice:</b> '+esc(inv.invoice_number||('INV-'+String(inv.id).slice(-4)))+' · Balance '+formatMoney(invBal(inv)):'<br><b>Invoice:</b> Not linked')+(p.note?'<br><b>Note:</b> '+esc(p.note):'')+'</div><div class="promise-actions">'+(p.status==='pending'?'<button class="secondary-btn" data-p-action="fulfill" data-id="'+esc(p.id)+'">Fulfilled</button><button class="secondary-btn" data-p-action="miss" data-id="'+esc(p.id)+'">Missed</button>':'<button class="secondary-btn" data-p-action="reopen" data-id="'+esc(p.id)+'">Reopen</button>')+'<button class="secondary-btn" data-p-action="history" data-id="'+esc(p.id)+'">History</button><button class="secondary-btn" data-p-action="edit" data-id="'+esc(p.id)+'">Edit</button><button class="secondary-btn" data-p-action="delete" data-id="'+esc(p.id)+'">Delete</button></div></div>';}).join('');
list.querySelectorAll('[data-p-action]').forEach(b=>b.onclick=()=>{const id=b.dataset.id,a=b.dataset.pAction;if(a==='edit')openForm(id);else if(a==='delete')deletePromise(id);else if(a==='history')openHistory(id);else setStatus(id,a==='fulfill'?'fulfilled':a==='miss'?'missed':'pending');});}
function overviewAlert(all){const page=document.getElementById('page-overview');if(!page)return;let el=document.getElementById('overview-promise-alert');const html=alertsHTML(all);if(!html){if(el)el.remove();return;}if(!el){el=document.createElement('div');el.id='overview-promise-alert';el.className='promise-alerts overview-promise-alert';const panel=page.querySelector('.panel');if(panel)panel.appendChild(el);else page.appendChild(el);}el.innerHTML=html;}
function openModal(html){let m=document.getElementById('promise-modal');if(!m){m=document.createElement('div');m.id='promise-modal';m.className='client-modal';m.innerHTML='<div class="client-modal-card" id="promise-modal-card"></div>';document.body.appendChild(m);m.addEventListener('click',e=>{if(e.target===m)closeModal();});}document.getElementById('promise-modal-card').innerHTML=html;m.classList.add('open');}
function closeModal(){const m=document.getElementById('promise-modal');if(m)m.classList.remove('open');}
window.closePromiseModal=closeModal;
function invoiceOptions(client,selected){const invs=getInvoices().filter(i=>norm(i.client)===norm(client)&&invBal(i)>0);return '<option value="">No linked invoice</option>'+invs.map(i=>'<option value="'+esc(i.id)+'" '+(String(selected)===String(i.id)?'selected':'')+'>'+esc(i.invoice_number||('INV-'+String(i.id).slice(-4)))+' · Balance '+formatMoney(invBal(i))+' · Due '+esc(displayDate(i.due_date||i.date))+'</option>').join('');}
function openForm(id){const p=id?promises().find(x=>String(x.id)===String(id)):{client:'',amount:'',date:todayISO(),note:'',local_invoice_id:null};if(!p)return;
openModal('<h3>'+(id?'Edit Payment Promise':'Add Payment Promise')+'</h3><form id="promise-form" class="client-form"><label class="full">Client *<select id="pf-client" required><option value="">Select client</option>'+clientNames().map(n=>'<option '+(n===p.client?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label><label class="full">Linked open invoice (optional)<select id="pf-invoice">'+invoiceOptions(p.client,p.local_invoice_id)+'</select></label><label>Amount *<input id="pf-amount" type="number" min="0.01" step="0.01" required value="'+esc(p.amount)+'"></label><label>Promised date *<input id="pf-date" type="text" placeholder="DD-MM-YYYY" required value="'+esc(p.date?displayDate(p.date):'')+'"></label><label class="full">Note<textarea id="pf-note" rows="3">'+esc(p.note)+'</textarea></label><div class="full client-actions"><button class="primary-btn" id="pf-save" type="submit">Save Promise</button><button class="secondary-btn" type="button" onclick="closePromiseModal()">Cancel</button></div><p class="full" id="pf-error" style="color:#c0392b"></p></form>');
document.getElementById('pf-client').onchange=e=>{document.getElementById('pf-invoice').innerHTML=invoiceOptions(e.target.value,null);};
document.getElementById('promise-form').onsubmit=e=>{e.preventDefault();savePromise(id);};}
function parseDate(v){const m=String(v||'').trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);if(!m)return null;const iso=m[3]+'-'+m[2]+'-'+m[1];const d=new Date(iso+'T00:00:00');return isNaN(d)?null:iso;}
function event(p,type,note){p.history=[...(p.history||[]),{type,at:new Date().toISOString(),note:note||''}];}
async function persist(p,isNew){const b=await bid();if(b){const payload={business_id:b,client_name:p.client,amount:p.amount,promised_date:p.date,status:p.status,note:p.note||null,invoice_id:p.invoice_id||null,history:p.history};let res;if(p.supabase_id)res=await authClient.from('payment_promises').update(payload).eq('id',p.supabase_id).eq('business_id',b).select().single();else res=await authClient.from('payment_promises').insert(payload).select().single();if(res.error)throw res.error;p.supabase_id=res.data.id;}}
async function savePromise(id){const client=document.getElementById('pf-client').value,amount=Number(document.getElementById('pf-amount').value),date=parseDate(document.getElementById('pf-date').value),note=document.getElementById('pf-note').value.trim(),invId=document.getElementById('pf-invoice').value;const err=document.getElementById('pf-error');
if(!client){err.textContent='Select a client.';return;}if(!(amount>0)){err.textContent='Enter an amount greater than zero.';return;}if(!date){err.textContent='Enter the promised date as DD-MM-YYYY.';return;}
const inv=invId?getInvoices().find(i=>String(i.id)===String(invId)):null;
if(inv&&amount>invBal(inv)&&!confirm('This promise ('+formatMoney(amount)+') is greater than the invoice balance ('+formatMoney(invBal(inv))+'). Save it anyway?'))return;
const btn=document.getElementById('pf-save');btn.disabled=true;btn.textContent='Saving...';
try{const list=promises();let p=id?list.find(x=>String(x.id)===String(id)):null;const isNew=!p;if(isNew){p={id:Date.now(),status:'pending',history:[]};list.push(p);}Object.assign(p,{client,amount,date,note,local_invoice_id:inv?inv.id:null,invoice_id:inv?(inv.supabase_id||null):null});event(p,isNew?'Created':'Edited',note);await persist(p,isNew);saveLocal(list);closeModal();renderPromises();showToast(isNew?'Payment promise added.':'Payment promise updated.','success');}catch(e){err.textContent='Could not save promise: '+(e.message||e);btn.disabled=false;btn.textContent='Save Promise';}}
async function setStatus(id,status){const list=promises();const p=list.find(x=>String(x.id)===String(id));if(!p)return;const label=status==='fulfilled'?'Mark this promise as fulfilled?':status==='missed'?'Mark this promise as missed?':'Reopen this promise as pending?';if(!confirm(label))return;
try{p.status=status;event(p,status==='pending'?'Reopened':status==='fulfilled'?'Fulfilled':'Missed','');await persist(p,false);saveLocal(list);renderPromises();showToast('Promise marked '+status+'.','success');}catch(e){showToast('Could not update promise: '+(e.message||e),'error');}}
async function deletePromise(id){const list=promises();const p=list.find(x=>String(x.id)===String(id));if(!p)return;if(!confirm('Delete this payment promise for '+p.client+'? Linked invoices, payments, and clients will not be deleted.'))return;
try{const b=await bid();if(p.supabase_id&&b){const {error}=await authClient.from('payment_promises').delete().eq('id',p.supabase_id).eq('business_id',b);if(error)throw error;}saveLocal(list.filter(x=>String(x.id)!==String(id)));renderPromises();showToast('Payment promise deleted.','success');}catch(e){showToast('Could not delete promise: '+(e.message||e),'error');}}
function openHistory(id){const p=promises().find(x=>String(x.id)===String(id));if(!p)return;const rows=[...(p.history||[])].sort((a,b)=>String(b.at).localeCompare(String(a.at)));
openModal('<h3>Promise History</h3><p class="promise-sub">'+esc(p.client)+' · '+formatMoney(p.amount)+' · Promised '+esc(displayDate(p.date))+' · '+derived(p)+'</p><div class="promise-history-list">'+(rows.length?rows.map(h=>'<div class="promise-history-item"><strong>'+esc(h.type)+'</strong> · '+esc(displayDate(String(h.at||'').slice(0,10)))+(h.note?'<br>'+esc(h.note):'')+'</div>').join(''):'<div class="empty-state">No history recorded yet for this promise.</div>')+'</div><div class="client-actions"><button class="secondary-btn" onclick="closePromiseModal()">Close</button></div>');}
async function sync4(){try{const b=await bid();if(!b)return;const {data,error}=await authClient.from('payment_promises').select('*').eq('business_id',b);if(error||!data)return;const local=promises();data.forEach(r=>{const ex=local.find(p=>p.supabase_id===r.id);const mapped={id:ex?ex.id:r.id,supabase_id:r.id,client:r.client_name,amount:Number(r.amount)||0,date:r.promised_date,status:r.status||'pending',note:r.note||'',invoice_id:r.invoice_id||null,local_invoice_id:ex?ex.local_invoice_id:null,history:Array.isArray(r.history)?r.history:(ex?ex.history:[]),created_at:r.created_at};if(ex)Object.assign(ex,mapped);else local.push(mapped);});saveLocal(local);renderPromises();}catch(e){}}
window.renderPromises=render4;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{ensureUI();render4();});else{ensureUI();render4();}
setTimeout(()=>{ensureUI();render4();sync4();},1400);
})();

/* Promise dedupe: idempotent merge/local migration */
(function(){const orig=window.renderPromises;
function dedupe(){try{const raw=JSON.parse(localStorage.getItem(PROMISE_KEY)||'[]');if(!Array.isArray(raw))return;const out=[];const bySid=new Set();const byTuple=new Set();
const tuple=p=>[String(p.client||p.client_name||'').trim().toLowerCase(),Number(p.amount)||0,String(p.date||p.promised_date||''),String(p.status||'pending').toLowerCase()].join('|');
raw.forEach(p=>{if(p.supabase_id){if(bySid.has(p.supabase_id))return;bySid.add(p.supabase_id);out.push(p);return;}const t=tuple(p);if(byTuple.has(t))return;byTuple.add(t);out.push(p);});
const final=out.filter(p=>p.supabase_id||!out.some(x=>x.supabase_id&&tuple(x)===tuple(p)));
if(final.length!==raw.length)localStorage.setItem(PROMISE_KEY,JSON.stringify(final));}catch(e){}}
window.__paypilotDedupePromises=dedupe;
window.renderPromises=function(){dedupe();if(orig)orig();dedupe();};
dedupe();setTimeout(()=>{dedupe();window.renderPromises();},1800);})();

/* Invoice actions: View + Record Payment visible, rest in 3-dot menu */
(function(){function closeMenus(except){document.querySelectorAll('.invoice-menu.open').forEach(m=>{if(m!==except){m.classList.remove('open');const b=m.parentElement&&m.parentElement.querySelector('.invoice-menu-btn');if(b)b.setAttribute('aria-expanded','false');}});}
function transform(scope){(scope||document).querySelectorAll('.invoice-actions:not([data-menu-done])').forEach(box=>{const btns=[...box.querySelectorAll('button[data-invoice-action]')];if(btns.length<3)return;box.dataset.menuDone='1';
const pay=btns.find(b=>b.dataset.invoiceAction==='pay');if(pay){try{const inv=(typeof getInvoices==='function'?getInvoices():[]).find(i=>String(i.id)===String(pay.dataset.id));const bal=inv?(inv.balance!=null?Number(inv.balance):Math.max(0,(Number(inv.total??inv.amount)||0)-(inv.amount_paid!=null?Number(inv.amount_paid):0))):null;if(bal!==null&&bal<=0){pay.disabled=true;pay.title='Invoice is fully paid';}}catch(e){}}
const menu=document.createElement('div');menu.className='invoice-menu';menu.setAttribute('role','menu');
['edit','pdf','share','delete'].forEach(a=>{const b=btns.find(x=>x.dataset.invoiceAction===a);if(b){b.setAttribute('role','menuitem');menu.appendChild(b);}});
const dots=document.createElement('button');dots.type='button';dots.className='invoice-menu-btn';dots.textContent='⋯';dots.setAttribute('aria-label','More invoice actions');dots.setAttribute('aria-haspopup','menu');dots.setAttribute('aria-expanded','false');
dots.addEventListener('click',e=>{e.stopPropagation();const willOpen=!menu.classList.contains('open');closeMenus(menu);if(willOpen){menu.classList.add('open');dots.setAttribute('aria-expanded','true');const r=dots.getBoundingClientRect();menu.style.top=Math.min(r.bottom+6,window.innerHeight-menu.offsetHeight-10)+'px';menu.style.left=Math.max(10,Math.min(r.right-menu.offsetWidth,window.innerWidth-menu.offsetWidth-10))+'px';}else{menu.classList.remove('open');dots.setAttribute('aria-expanded','false');}});
menu.addEventListener('click',()=>{menu.classList.remove('open');dots.setAttribute('aria-expanded','false');});
box.appendChild(dots);box.appendChild(menu);});}
document.addEventListener('click',e=>{if(!e.target.closest('.invoice-menu')&&!e.target.closest('.invoice-menu-btn'))closeMenus(null);});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenus(null);});
window.addEventListener('scroll',()=>closeMenus(null),true);
const obs=new MutationObserver(()=>transform(document));
function start(){transform(document);obs.observe(document.body,{childList:true,subtree:true});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();})();

/* Phase 5 bootstrap */
setTimeout(()=>{try{if(!window.__paypilotAI&&typeof renderInvoices==='function')renderInvoices();if(window.__paypilotAI)window.__paypilotAI.renderAI();}catch(e){}},800);

/* Ensure business owner membership for RLS */
(function(){try{var orig=ensureBusinessWorkspace;ensureBusinessWorkspace=async function(user){var id=await orig(user);try{var ex=await authClient.from('business_members').select('id').eq('business_id',id).eq('user_id',user.id).limit(1);if(!ex.data||!ex.data.length){await authClient.from('business_members').insert({business_id:id,user_id:user.id,role:'owner'});}}catch(e){console.warn('membership',e)}return id;};}catch(e){}})();

/* Live refresh: overview stats + reminder dropdown */
(function(){function sig(){return ['paypilot_invoices','paypilot_payments','paypilot_promises','paypilot_client_profiles','paypilot_follow_ups'].map(k=>localStorage.getItem(k)||'').join('|')}function populate(){var sel=document.getElementById('reminder-invoice');if(!sel||typeof getInvoices!=='function')return;var cur=sel.value;var invs=getInvoices().filter(i=>{var b=i.balance!=null?Number(i.balance):Number(i.total||i.amount||0)-Number(i.amount_paid||0);return b>0});sel.innerHTML='<option value="">Choose an invoice</option>'+invs.map(i=>{var b=i.balance!=null?Number(i.balance):Number(i.total||i.amount||0)-Number(i.amount_paid||0);var id=i.supabase_id||i.id;return '<option value="'+id+'">'+(i.client||'Client')+' - '+(i.invoice_number||('INV-'+String(id).slice(-4)))+' - '+(typeof formatMoney==='function'?formatMoney(b):b)+'</option>'}).join('');if(cur&&invs.some(i=>String(i.supabase_id||i.id)===String(cur)))sel.value=cur}function refresh(){try{if(typeof refreshAll==='function')refreshAll()}catch(e){}try{if(typeof renderInvoices==='function')renderInvoices()}catch(e){}try{if(window.__paypilotAI&&window.__paypilotAI.renderAI)window.__paypilotAI.renderAI()}catch(e){}populate()}var last=sig();setInterval(function(){var s=sig();if(s!==last){last=s;refresh()}},800);document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('[data-page="AI Assistant"],#open-ai-assistant'))setTimeout(function(){refresh()},300)});window.__paypilotLiveRefresh=refresh;setTimeout(populate,1500)})();

(function(){function stats(){if(typeof getInvoices!=='function')return;var invs=getInvoices();var bal=i=>i.balance!=null?Number(i.balance):Number(i.total||i.amount||0)-Number(i.amount_paid||0);var paid=i=>i.amount_paid!=null?Number(i.amount_paid):(String(i.status).toLowerCase()==='paid'?Number(i.total||i.amount||0):0);var set=(id,v)=>{var el=document.getElementById(id);if(el)el.textContent=v};var fmt=v=>typeof formatMoney==='function'?formatMoney(v):v;set('total-invoices',invs.length);set('pending-amount',fmt(invs.reduce((s,i)=>s+Math.max(0,bal(i)),0)));set('paid-amount',fmt(invs.reduce((s,i)=>s+paid(i),0)));set('overdue-count',invs.filter(i=>bal(i)>0&&new Date(i.due_date||i.date)<new Date(new Date().toDateString())).length)}setInterval(stats,800);window.__paypilotStatsSync=stats})();

setInterval(function(){try{var el=document.getElementById('overdue-count');if(el&&typeof getInvoices==='function')el.textContent=getInvoices().filter(i=>String(i.status).toLowerCase()==='overdue').length}catch(e){}},900);

/* Repair aging rows: amount must not live inside bar fill */
(function(){function fix(){document.querySelectorAll('.ai-bar-row').forEach(function(r){var s=r.querySelector('i strong');if(s)r.appendChild(s);var bar=r.querySelector('.ai-bar');if(bar&&bar.parentElement!==r)r.insertBefore(bar,r.querySelector('strong'));var i=r.querySelector('.ai-bar i');if(i&&i.parentElement!==bar&&bar)bar.appendChild(i)})}setInterval(fix,500);fix()})();

setInterval(function(){document.querySelectorAll('.ai-bar-row>i').forEach(function(i){var r=i.parentElement;while(i.firstChild)r.appendChild(i.firstChild)})},400);

/* Exact promise dedupe regardless of status */
setInterval(function(){try{var a=JSON.parse(localStorage.getItem('paypilot_promises')||'[]');var seen={};var out=[];a.forEach(function(p){var k=[p.client||p.client_name,p.amount,p.date||p.promised_date].join('|');if(!seen[k]){seen[k]=p;out.push(p)}else if(String(p.status).toLowerCase()==='fulfilled'){out[out.indexOf(seen[k])]=p;seen[k]=p}});if(out.length!==a.length){localStorage.setItem('paypilot_promises',JSON.stringify(out));if(typeof renderPromises==='function')renderPromises()}}catch(e){}},700);

/* Pending = open balances only; paid invoices contribute 0 */
setInterval(function(){try{if(typeof getInvoices!=='function')return;var invs=getInvoices();var bal=function(i){if(String(i.status).toLowerCase()==='paid')return 0;var t=Number(i.total||i.amount||0);var p=i.amount_paid!=null?Number(i.amount_paid):0;return Math.max(0,t-p)};var el=document.getElementById('pending-amount');if(el)el.textContent=typeof formatMoney==='function'?formatMoney(invs.reduce(function(s,i){return s+bal(i)},0)):invs.reduce(function(s,i){return s+bal(i)},0)}catch(e){}},600);

setInterval(function(){try{var el=document.getElementById('pending-amount');if(el&&typeof getInvoices==='function'){var v=getInvoices().reduce(function(s,i){return s+(String(i.status).toLowerCase()==='paid'?0:Math.max(0,Number(i.total||i.amount||0)-(i.amount_paid!=null?Number(i.amount_paid):0)))},0);el.textContent=typeof formatMoney==='function'?formatMoney(v):v}}catch(e){}},150);

/* Normalize old paid invoices so all stats writers agree */
(function(){function norm(){try{var a=JSON.parse(localStorage.getItem('paypilot_invoices')||'[]');var changed=false;a.forEach(function(i){if(String(i.status).toLowerCase()==='paid'){var t=Number(i.total||i.amount||0);if(Number(i.balance)!==0||i.amount_paid==null){i.balance=0;i.amount_paid=t;changed=true}}});if(changed)localStorage.setItem('paypilot_invoices',JSON.stringify(a))}catch(e){}}norm();setInterval(norm,1000)})();

/* Safe client delete */
document.addEventListener('click',function(e){var b=e.target.closest('button');if(!b||b.textContent.trim()!=='Delete')return;var page=document.getElementById('page-clients');if(!page||!page.contains(b))return;var card=b.closest('article');var h=card?card.querySelector('h3,h4,h5'):null;var name=h?h.textContent.trim():'';var invs=typeof getInvoices==='function'?getInvoices():[];var linked=invs.filter(function(i){return name&&(i.client===name||i.client_name===name)});var promises=typeof getPromises==='function'?getPromises().filter(function(p){return name&&(p.client===name||p.client_name===name)}):[];if(linked.length||promises.length){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();var msg='This client cannot be deleted because '+linked.length+' invoice(s)'+(promises.length?' and '+promises.length+' payment promise(s)':'')+' are linked. Delete or reassign them first.';if(window.showToast)showToast(msg,'error');else alert(msg)}},true);

document.addEventListener('click',function(e){var b=e.target.closest('button');if(!b||b.textContent.trim()!=='Delete')return;var card=b.closest('article');if(!card)return;var m=card.textContent.match(/(\d+)\s*Invoices/);var n=m?Number(m[1]):0;if(n>0){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();var msg='This client cannot be deleted because '+n+' invoice(s) are linked. Delete or reassign them first.';if(window.showToast)showToast(msg,'error');else alert(msg)}},true);

document.addEventListener('click',function(e){var b=e.target.closest('button');if(!b||b.textContent.trim()!=='Delete')return;var el=b;for(var i=0;i<6&&el;i++){var m=el.textContent&&el.textContent.match(/(\d+)\s*Invoices/);if(m&&Number(m[1])>0&&el.querySelector('h4')){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();var msg='This client cannot be deleted because '+m[1]+' invoice(s) are linked. Delete or reassign them first.';if(window.showToast)showToast(msg,'error');else alert(msg);return}el=el.parentElement}},true);

/* Invoice tombstones + client promise cascade */
(function(){var seed=['PP-1797151478662','PP-1797096010425'];function tombs(){try{return JSON.parse(localStorage.getItem('paypilot_deleted_invoices')||'[]')}catch(e){return[]}}function saveTombs(a){localStorage.setItem('paypilot_deleted_invoices',JSON.stringify([...new Set(a)]))}saveTombs(tombs().concat(seed));function purge(){var t=tombs();try{var a=JSON.parse(localStorage.getItem('paypilot_invoices')||'[]');var out=a.filter(function(i){return !t.includes(i.invoice_number)&&!t.includes(i.supabase_id)&&!t.includes(i.id)});if(out.length!==a.length)localStorage.setItem('paypilot_invoices',JSON.stringify(out))}catch(e){}}purge();setInterval(purge,800);document.addEventListener('click',function(e){var b=e.target.closest('button');if(!b||b.textContent.trim()!=='Delete')return;var row=b.closest('tr');if(row){var m=row.textContent.match(/(PP-\d+|INV-\d+)/);if(m)saveTombs(tombs().concat([m[1]]))}},true)})();

/* Reliable modal close */
(function(){function closeModal(el){var m=el&&el.closest('[id$="-modal"],.modal,[role="dialog"]');if(m){m.hidden=true;m.style.display='none';m.classList.remove('open','show','active')}document.body.style.overflow=''}document.addEventListener('click',function(e){var b=e.target.closest('button');if(b&&/^(Close|Cancel|×|✕)$/.test(b.textContent.trim())){e.preventDefault();closeModal(b);return}if(e.target.id&&/-modal$/.test(e.target.id))closeModal(e.target)},true);document.addEventListener('keydown',function(e){if(e.key==='Escape')document.querySelectorAll('[id$="-modal"]').forEach(function(m){if(!m.hidden)closeModal(m)})})})();

/* Expected collections: pending within window only */
setInterval(function(){try{var now=new Date();now.setHours(0,0,0,0);function exp(days){var end=new Date(now);end.setDate(end.getDate()+days);var inv=typeof getInvoices==='function'?getInvoices():[];var pr=typeof getPromises==='function'?getPromises():[];var s=0;inv.forEach(function(i){if(String(i.status).toLowerCase()==='paid')return;var d=new Date(i.due_date||i.date);if(d>=now&&d<=end)s+=Math.max(0,Number(i.total||i.amount||0)-(i.amount_paid!=null?Number(i.amount_paid):0))});pr.forEach(function(p){var st=String(p.status||'pending').toLowerCase();if(st==='fulfilled'||st==='missed')return;var d=new Date(p.promised_date||p.date);if(d>=now&&d<=end)s+=Number(p.amount||0)});return s}document.querySelectorAll('.ai-card').forEach(function(c){var t=c.textContent;var h=c.querySelector('h3,h4,strong');if(!h)return;if(t.includes('Expected 7 Days'))h.textContent=typeof formatMoney==='function'?formatMoney(exp(7)):exp(7);if(t.includes('Expected 30 Days'))h.textContent=typeof formatMoney==='function'?formatMoney(exp(30)):exp(30)})}catch(e){}},700);

/* Promise delete routing: window capture before client guard */
(function(){function tombs(){try{return JSON.parse(localStorage.getItem('paypilot_deleted_promises')||'[]')}catch(e){return[]}}function purge(){try{var t=tombs();if(!t.length)return;var a=JSON.parse(localStorage.getItem('paypilot_promises')||'[]');var out=a.filter(function(p){return !t.some(function(x){return x.client===(p.client||p.client_name)&&Number(x.amount)===Number(p.amount)&&String(x.date)===String(p.promised_date||p.date)})});if(out.length!==a.length)localStorage.setItem('paypilot_promises',JSON.stringify(out))}catch(e){}}setInterval(purge,800);window.addEventListener('click',async function(e){var b=e.target.closest&&e.target.closest('button');if(!b||b.textContent.trim()!=='Delete'||!b.closest('#page-payment-promises'))return;e.preventDefault();e.stopImmediatePropagation();e.stopPropagation();var card=b;for(var i=0;i<7&&card;i++){if(card.querySelector&&card.querySelector('h3,h4'))break;card=card.parentElement}var name=card&&card.querySelector('h3,h4')?card.querySelector('h3,h4').textContent.trim():'';var txt=card?card.textContent:'';var amt=(txt.match(/\$([\d,.]+)/)||[])[1];var amount=amt?Number(amt.replace(/,/g,'')):null;var dm=txt.match(/(\d{2})-(\d{2})-(\d{4})/);var iso=dm?dm[3]+'-'+dm[2]+'-'+dm[1]:null;if(!confirm('Delete this payment promise'+(name?' for '+name:'')+'? This cannot be undone.'))return;try{var bid=typeof getBusinessId==='function'?await getBusinessId():window.currentBusinessId;if(window.authClient&&bid&&name){var q=authClient.from('payment_promises').delete().eq('business_id',bid).eq('client_name',name);if(amount!=null)q=q.eq('amount',amount);if(iso)q=q.eq('promised_date',iso);var r=await q;if(r.error)throw r.error}var t=tombs();t.push({client:name,amount:amount,date:iso});localStorage.setItem('paypilot_deleted_promises',JSON.stringify(t));purge();if(window.showToast)showToast('Payment promise deleted','success');setTimeout(function(){location.reload()},600)}catch(err){if(window.showToast)showToast('Could not delete promise. Please try again.','error')}},true)})();

/* Client delete routing: window capture, Clients page only */
window.addEventListener('click',async function(e){var b=e.target.closest&&e.target.closest('button');if(!b||b.textContent.trim()!=='Delete'||!b.closest('#page-clients'))return;e.preventDefault();e.stopImmediatePropagation();e.stopPropagation();var card=b;for(var i=0;i<8&&card;i++){if(card.querySelector&&card.querySelector('h3,h4'))break;card=card.parentElement}var name=card&&card.querySelector('h3,h4')?card.querySelector('h3,h4').textContent.trim():'';var txt=card?card.textContent:'';var invM=txt.match(/(\d+)\s*Invoices/);var inv=invM?Number(invM[1]):0;var promises=[];try{promises=(typeof getPromises==='function'?getPromises():[]).filter(function(p){return (p.client||p.client_name)===name})}catch(err){}if(inv>0){var msg='This client cannot be deleted because '+inv+' invoice(s) are linked. Delete or reassign them first.';if(window.showToast)showToast(msg,'error');return}var q=promises.length?('Delete '+name+'? This will also delete '+promises.length+' linked payment promise(s). This cannot be undone.'):('Delete '+name+'? This cannot be undone.');if(!confirm(q))return;try{var bid=typeof getBusinessId==='function'?await getBusinessId():window.currentBusinessId;if(window.authClient&&bid){var r1=await authClient.from('payment_promises').delete().eq('business_id',bid).eq('client_name',name);if(r1.error)throw r1.error;try{await authClient.from('follow_ups').delete().eq('business_id',bid).eq('client_name',name)}catch(x){}var r2=await authClient.from('clients').delete().eq('business_id',bid).eq('name',name);if(r2.error)throw r2.error}try{localStorage.setItem('paypilot_promises',JSON.stringify(JSON.parse(localStorage.getItem('paypilot_promises')||'[]').filter(function(p){return (p.client||p.client_name)!==name})));var prof=JSON.parse(localStorage.getItem('paypilot_client_profiles')||'{}');if(Array.isArray(prof))prof=prof.filter(function(c){return c.name!==name});else delete prof[name];localStorage.setItem('paypilot_client_profiles',JSON.stringify(prof))}catch(x){}if(window.showToast)showToast(promises.length?'Client and linked promise(s) deleted':'Client deleted','success');setTimeout(function(){location.reload()},600)}catch(err){if(window.showToast)showToast('Could not delete client. Please try again.','error')}},true);

/* High fixes authoritative registration */
if(!window.__ppHighFix){window.__ppHighFix=1;(function(){var KEYS=['paypilot_invoices','paypilot_payments','paypilot_promises','paypilot_client_profiles','paypilot_follow_ups','paypilot_currency'];function clearCache(){KEYS.forEach(function(k){localStorage.removeItem(k)})}async function scope(){try{if(!window.authClient)return;var s=await authClient.auth.getSession();var uid=s&&s.data&&s.data.session&&s.data.session.user&&s.data.session.user.id;if(!uid)return;var bid=typeof getBusinessId==='function'?await getBusinessId():window.currentBusinessId;var stamp=uid+':'+(bid||'');var old=localStorage.getItem('paypilot_cache_owner');if(old&&old!==stamp)clearCache();localStorage.setItem('paypilot_cache_owner',stamp)}catch(e){}}scope();setInterval(scope,3000);window.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button');if(!b||b.textContent.trim()!=='Logout')return;e.preventDefault();e.stopImmediatePropagation();e.stopPropagation();var m=document.createElement('div');m.id='paypilot-logout-modal';m.setAttribute('role','dialog');m.style.cssText='position:fixed;inset:0;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;z-index:99999;padding:16px';m.innerHTML='<div style="background:#fff;border-radius:16px;padding:24px;max-width:380px;width:100%;font-family:Inter,sans-serif"><h3 style="margin:0 0 8px">Log out of PayPilot?</h3><p style="color:#64748b">You will need to sign in again.</p><div style="display:flex;gap:10px;justify-content:flex-end"><button id="pp-logout-cancel">Cancel</button><button id="pp-logout-confirm" style="background:#2563eb;color:#fff;border:0;padding:10px 16px;border-radius:10px">Log out</button></div></div>';document.body.appendChild(m);m.querySelector('#pp-logout-cancel').onclick=function(){m.remove()};m.querySelector('#pp-logout-confirm').onclick=async function(){clearCache();localStorage.removeItem('paypilot_cache_owner');try{await authClient.auth.signOut()}catch(x){}location.reload()}},true)})()}

/* DD-MM-YYYY date inputs + sticky modal footer */
(function(){var st=document.createElement('style');st.textContent='[id$="-modal"] .modal-actions,[id$="-modal"] .form-actions,.invoice-modal-actions{position:sticky;bottom:0;background:#fff;padding:12px 0;z-index:5}';document.head.appendChild(st);function conv(){document.querySelectorAll('input[type="date"]').forEach(function(i){var v=i.value;i.type='text';i.placeholder='DD-MM-YYYY';i.setAttribute('inputmode','numeric');i.dataset.ppDate='1';if(/^\d{4}-\d{2}-\d{2}$/.test(v)){var p=v.split('-');i.value=p[2]+'-'+p[1]+'-'+p[0]}})}conv();setInterval(conv,800);document.addEventListener('input',function(e){var i=e.target;if(!i.dataset||!i.dataset.ppDate)return;var d=i.value.replace(/\D/g,'').slice(0,8);i.value=d.length>4?d.slice(0,2)+'-'+d.slice(2,4)+'-'+d.slice(4):d.length>2?d.slice(0,2)+'-'+d.slice(2):d},true)})();

/* Authoritative date parse + friendly errors */
window.parseDateInput=function(v){v=String(v||'').trim();var m=v.match(/^(\d{2})-(\d{2})-(\d{4})$/);if(m)return m[3]+'-'+m[2]+'-'+m[1];if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v;return null};
window.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button');if(!b||!/Save|Record|Schedule|Add Promise|Update/.test(b.textContent))return;document.querySelectorAll('input').forEach(function(i){var iso=window.parseDateInput(i.value);if(iso&&/^\d{2}-\d{2}-\d{4}$/.test(i.value))i.value=iso})},true);
(function(){var orig=window.showToast;if(orig&&!orig.__ppFriendly){var wrapped=function(msg,type){var s=String(msg||'');if(/date\/time|foreign key|violates|out of range|duplicate key|row-level security/i.test(s))s=/date/i.test(s)?'Please enter a valid date in DD-MM-YYYY format.':'Something went wrong. Please check the details and try again.';return orig(s,type)};wrapped.__ppFriendly=1;window.showToast=wrapped}})();

window.addEventListener('click',async function(e){var b=e.target.closest&&e.target.closest('button');if(!b||b.textContent.trim()!=='Save Invoice'||b.dataset.ppReady2)return;var modal=b.closest('[id$="-modal"],.modal')||document;var first=modal.querySelector('input');var name=first?first.value.trim():'';if(!name)return;e.preventDefault();e.stopImmediatePropagation();try{var bid=await getBusinessId();var q=await authClient.from('clients').select('id').eq('business_id',bid).eq('name',name).maybeSingle();if(!q.data){var ins=await authClient.from('clients').insert({business_id:bid,name:name}).select('id').single();if(ins.error)throw ins.error}b.dataset.ppReady2='1';b.click();delete b.dataset.ppReady2}catch(err){console.error('PP_SAVE_CLIENT',err&&err.code);showToast('Could not save invoice. Please check the client and try again.','error')}},true);

/* Authoritative stats + invoice DB delete */
setInterval(function(){try{var inv=typeof getInvoices==='function'?getInvoices():JSON.parse(localStorage.getItem('paypilot_invoices')||'[]');var pend=0,paid=0,over=0;inv.forEach(function(i){var total=Number(i.total||i.amount||0);var ap=i.amount_paid!=null?Number(i.amount_paid):(String(i.status).toLowerCase()==='paid'?total:0);var bal=Math.max(0,total-ap);if(String(i.status).toLowerCase()!=='paid')pend+=bal;paid+=ap;if(String(i.status).toLowerCase()==='overdue')over++});function set(id,v){var el=document.getElementById(id);if(el)el.textContent=v}set('total-invoices',inv.length);set('pending-amount',typeof formatMoney==='function'?formatMoney(pend):'$'+pend);set('paid-amount',typeof formatMoney==='function'?formatMoney(paid):'$'+paid);set('overdue-count',over)}catch(e){}},500);
window.addEventListener('click',async function(e){var b=e.target.closest&&e.target.closest('button');if(!b||b.textContent.trim()!=='Delete')return;var row=b.closest('tr');if(!row||!/INV-|PP-/.test(row.textContent))return;e.preventDefault();e.stopImmediatePropagation();var num=(row.textContent.match(/(INV-\d+|PP-\d+)/)||[])[1];if(!confirm('Delete invoice '+num+'? This will also delete its payment history. This cannot be undone.'))return;try{var bid=await getBusinessId();var r=await authClient.from('invoices').delete().eq('business_id',bid).eq('invoice_number',num);if(r.error)throw r.error;var t=[];try{t=JSON.parse(localStorage.getItem('paypilot_deleted_invoices')||'[]')}catch(x){}t.push(num);localStorage.setItem('paypilot_deleted_invoices',JSON.stringify(t));try{localStorage.setItem('paypilot_invoices',JSON.stringify(JSON.parse(localStorage.getItem('paypilot_invoices')||'[]').filter(function(i){return i.invoice_number!==num})))}catch(x){}showToast('Invoice deleted','success');setTimeout(function(){location.reload()},600)}catch(err){console.error('PP_INV_DELETE',err&&err.code);showToast('Could not delete invoice. Please try again.','error')}},true);

window.addEventListener('click',async function(e){var b=e.target.closest&&e.target.closest('button,[role="menuitem"]');if(!b||b.textContent.trim()!=='Delete')return;var row=document.body;if(!/INV-\d+|PP-\d+/.test(row.textContent))return;var num=(document.querySelector('td')&&document.body.textContent.match(/(INV-\d+|PP-\d+)/)||[])[1];if(!num||!b.closest('.invoice-menu,[role="menu"],tr'))return;e.preventDefault();e.stopImmediatePropagation();if(!confirm('Delete invoice '+num+'? This will also delete its payment history. This cannot be undone.'))return;try{var bid=await getBusinessId();var r=await authClient.from('invoices').delete().eq('business_id',bid).eq('invoice_number',num);if(r.error)throw r.error;localStorage.setItem('paypilot_invoices',JSON.stringify(JSON.parse(localStorage.getItem('paypilot_invoices')||'[]').filter(function(i){return i.invoice_number!==num})));showToast('Invoice deleted','success');setTimeout(function(){location.reload()},600)}catch(err){showToast('Could not delete invoice. Please try again.','error')}},true);

/* Tombstone/client/delete consolidation */
(function(){try{var t=JSON.parse(localStorage.getItem('paypilot_deleted_invoices')||'[]').filter(function(x){return !/^INV-\d+$/.test(String(x))});localStorage.setItem('paypilot_deleted_invoices',JSON.stringify(t))}catch(e){}setInterval(function(){try{var inv=typeof getInvoices==='function'?getInvoices():[];document.querySelectorAll('td').forEach(function(td){if(td.textContent.trim()==='Client'&&inv.length&&inv[0].client)td.textContent=inv[0].client})}catch(e){}},700);window.addEventListener('click',async function(e){var b=e.target.closest&&e.target.closest('button,[role="menuitem"]');if(!b||b.textContent.trim()!=='Delete')return;var page=document.querySelector('#page-overview,#page-invoices');if(!page||!page.offsetParent)return;var num=(page.textContent.match(/(INV-\d+|PP-\d+)/)||[])[1];if(!num)return;e.preventDefault();e.stopImmediatePropagation();if(!confirm('Delete invoice '+num+'? This will also delete its payment history. This cannot be undone.'))return;try{var bid=await getBusinessId();var r=await authClient.from('invoices').delete().eq('business_id',bid).eq('invoice_number',num);if(r.error)throw r.error;localStorage.setItem('paypilot_invoices',JSON.stringify(JSON.parse(localStorage.getItem('paypilot_invoices')||'[]').filter(function(i){return i.invoice_number!==num})));showToast('Invoice deleted','success');setTimeout(function(){location.reload()},600)}catch(err){showToast('Could not delete invoice. Please try again.','error')}},true)})();

/* Hide internal developer notes from Business Settings */
(function(){function clean(){document.querySelectorAll('#page-business-settings h3,#page-business-settings h4').forEach(function(h){var t=h.textContent.trim();if(t==='Test-mode checklist'||t.indexOf('Feature gates')===0){var el=h;while(el){var n=el.nextElementSibling;el.style.display='none';if(!n||/^H[34]$/.test(n.tagName)||n.tagName==='BUTTON')break;el=n;}}});}clean();setInterval(clean,1500);})();

/* Mobile table labels: copy thead text into td data-label */
(function(){function label(){document.querySelectorAll('table').forEach(function(tb){var heads=[].map.call(tb.querySelectorAll('thead th'),function(th){return th.textContent.trim()});if(!heads.length)return;tb.querySelectorAll('tbody tr').forEach(function(tr){[].forEach.call(tr.children,function(td,i){if(heads[i]&&td.dataset.label!==heads[i])td.dataset.label=heads[i]});});});}label();setInterval(label,1000);})();

/* Profile circle shows PayPilot sparkle instead of initial */
(function(){function fix(){document.querySelectorAll('.profile').forEach(function(el){if(el.textContent.trim()!=='✦')el.textContent='✦';});}fix();setInterval(fix,1000);})();

/* Single invoice design: hide template selector everywhere */
(function(){function hide(){document.querySelectorAll('select').forEach(function(s){var opts=[].map.call(s.options,function(o){return o.textContent.trim().toLowerCase()});if(opts.includes('professional')&&opts.includes('modern')){s.value='professional';var wrap=s.closest('label')||s.parentElement;if(wrap)wrap.style.display='none';s.style.display='none';}});document.querySelectorAll('label').forEach(function(l){if(/^template$/i.test(l.textContent.trim()))l.style.display='none';});}hide();setInterval(hide,800);})();

/* Continue with Google (Supabase OAuth) */
document.addEventListener('click',async function(e){var b=e.target.closest('[data-google-login]');if(!b)return;b.disabled=true;b.textContent='Redirecting to Google...';try{var r=await authClient.auth.signInWithOAuth({provider:'google',options:{redirectTo:window.location.origin}});if(r.error)throw r.error;}catch(err){b.disabled=false;b.innerHTML='<svg class="google-logo" width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg> Continue with Google';if(window.showToast)showToast('Google login is not enabled yet. Please use email login.','error');}});

/* Rank/plan limits: Free default for new accounts */
window.__ppPlanLimits={free:{invoices:20,clients:10},pro:{invoices:200,clients:100},business:{invoices:2000,clients:1000}};
window.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button');if(!b)return;var t=b.textContent.trim();var plan=(localStorage.getItem('paypilot_plan')||'free').toLowerCase();var lim=window.__ppPlanLimits[plan]||window.__ppPlanLimits.free;if(t==='Save Invoice'){var invs=[];try{invs=JSON.parse(localStorage.getItem('paypilot_invoices')||'[]')}catch(x){}if(invs.length>=lim.invoices){e.preventDefault();e.stopImmediatePropagation();if(window.__ppUpgradePopup)window.__ppUpgradePopup('invoices',lim.invoices);}}if(t==='Save Client'||t==='Add Client'){var cls=[];try{cls=Object.keys(JSON.parse(localStorage.getItem('paypilot_client_profiles')||'{}'))}catch(x){}if(cls.length>=lim.clients&&t==='Save Client'){e.preventDefault();e.stopImmediatePropagation();if(window.__ppUpgradePopup)window.__ppUpgradePopup('clients',lim.clients);}}},true);

/* Plans own section */
(function(){function setup(){var nav=document.querySelector('.sidebar nav');if(!nav||document.querySelector('#pp-plans-link'))return;var main=document.querySelector('.main')||document.querySelector('main');if(!main)return;var page=document.createElement('section');page.className='page-section';page.id='page-plans';page.style.display='none';page.innerHTML='<div class="panel"><h3>Plans</h3><p>Choose the plan that fits your business.</p><div id="pp-plans-home"></div></div>';main.appendChild(page);var a=document.createElement('a');a.href='#';a.id='pp-plans-link';a.textContent='Plans';var links=nav.querySelectorAll('a');var last=links[links.length-1];nav.insertBefore(a,last);a.addEventListener('click',function(e){e.preventDefault();document.querySelectorAll('.page-section').forEach(function(s){s.style.display='none'});document.body.classList.add('pp-plans-open');page.style.display='block';nav.querySelectorAll('a').forEach(function(x){x.classList.remove('active')});a.classList.add('active')});nav.addEventListener('click',function(e){var l=e.target.closest('a');if(l&&l!==a){document.body.classList.remove('pp-plans-open');page.style.display='none';document.querySelectorAll('.page-section').forEach(function(s){if(s!==page)s.style.display=''})}});setInterval(function(){var box=document.querySelector('#pp-plans');var home=document.querySelector('#pp-plans-home');if(box&&home&&box.parentElement!==home)home.appendChild(box)},800)}setInterval(setup,1000);setup()})();

/* Live usage counts in Plans */
setInterval(function(){var box=document.querySelector('#pp-plans');if(!box)return;function cnt(k){try{var v=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(v)?v.length:Object.keys(v).length}catch(e){return 0}}var inv=cnt('paypilot_invoices'),cli=document.querySelectorAll('#clients-list .client-card,#page-clients .client-card').length||cnt('paypilot_client_profiles');box.querySelectorAll('div').forEach(function(d){var s=d.querySelector('span'),b=d.querySelector('b');if(!s||!b)return;if(s.textContent.trim()==='Invoices')b.textContent=inv+' / '+(localStorage.getItem('paypilot_plan')==='admin'?'Unlimited':'20');if(s.textContent.trim()==='Clients')b.textContent=cli+' / '+(localStorage.getItem('paypilot_plan')==='admin'?'Unlimited':'10')})},1000);

/* Upgrade popup */
window.__ppUpgradePopup=function(what,limit){if(document.querySelector('#pp-upgrade-modal'))return;var m=document.createElement('div');m.id='pp-upgrade-modal';m.style.cssText='position:fixed;inset:0;background:rgba(54,57,73,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px';m.innerHTML='<div style="background:#fff;border-radius:20px;padding:28px;max-width:380px;width:100%;text-align:center"><div style="font-size:34px;color:#7380ec">✦</div><h3 style="margin:10px 0">Free plan limit reached</h3><p style="line-height:1.7;color:#7d8da1">You have used all '+limit+' '+what+' on the Free plan. Upgrade to Pro for more.</p><button id="pp-upgrade-go" style="width:100%;padding:13px;border-radius:12px;background:#7380ec;color:#fff;border:0;font-weight:700">View Plans</button><button id="pp-upgrade-close" style="width:100%;padding:12px;border-radius:12px;background:#f6f6f9;border:0;margin-top:10px">Maybe later</button></div>';document.body.appendChild(m);m.querySelector('#pp-upgrade-close').onclick=function(){m.remove()};m.querySelector('#pp-upgrade-go').onclick=function(){m.remove();var l=document.querySelector('#pp-plans-link');if(l)l.click()}};
setInterval(function(){var e=document.querySelector('#workspace-business-name');if(e&&e.textContent.trim().toLowerCase()==='muhammad din')e.textContent='PAYPILOT'},800);

/* Team invite */
(function(){function setup(){var page=document.querySelector('#page-business-settings');if(!page||document.querySelector('#pp-team'))return;var box=document.createElement('div');box.id='pp-team';box.className='panel';box.innerHTML='<h3>Team</h3><p>Invite employees by email to access this workspace.</p><div class="settings-form"><label>Employee email<input type="email" id="pp-team-email" placeholder="employee@company.com"></label><label>Role<select id="pp-team-role"><option>Member</option><option>Admin</option><option>Viewer</option></select></label><div class="settings-actions"><button type="button" id="pp-team-invite">Send invite</button></div><div id="pp-team-list"></div></div>';page.appendChild(box);function render(){var list=[];try{list=JSON.parse(localStorage.getItem('paypilot_team_invites')||'[]')}catch(e){}box.querySelector('#pp-team-list').innerHTML=list.length?list.map(function(i){return '<p>'+i.email+' · '+i.role+' · Pending</p>'}).join(''):'<p>No team invites yet.</p>'}render();box.querySelector('#pp-team-invite').onclick=function(){var email=box.querySelector('#pp-team-email').value.trim();if(!email||email.indexOf('@')<0){if(window.showToast)showToast('Enter a valid email.','error');return}var list=[];try{list=JSON.parse(localStorage.getItem('paypilot_team_invites')||'[]')}catch(e){}if(list.length+1>=1&&(localStorage.getItem('paypilot_plan')||'free')==='free'){if(window.__ppUpgradePopup)window.__ppUpgradePopup('users',1);return}list.push({email:email,role:box.querySelector('#pp-team-role').value});localStorage.setItem('paypilot_team_invites',JSON.stringify(list));render();if(window.showToast)showToast('Invite saved.','success')}}setInterval(setup,1000);setup()})();

/* Role permissions */
(function(){function apply(){var role=(localStorage.getItem('paypilot_role')||'Admin');document.querySelectorAll('button').forEach(function(b){var t=b.textContent.trim();if(role==='Viewer'&&/Add|Save|Remove|Edit|Record Payment|Send invite/.test(t))b.style.display='none'});var team=document.querySelector('#pp-team');if(team&&role!=='Admin')team.style.display='none'}setInterval(apply,1000)})();

/* Trial + storage + invite email */
(function(){setInterval(function(){var bytes=0;for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);bytes+=(localStorage.getItem(k)||'').length}var mb=(bytes/1048576).toFixed(2);var box=document.querySelector('#pp-plans');if(box)box.querySelectorAll('div').forEach(function(d){var s=d.querySelector('span'),bb=d.querySelector('b');if(s&&bb&&s.textContent.trim()==='Storage MB')bb.textContent=mb+' / '+(localStorage.getItem('paypilot_plan')==='admin'?'Unlimited':'50')})},1000);document.addEventListener('click',function(e){if(e.target.id==='pp-team-invite'){var em=document.querySelector('#pp-team-email');if(em&&em.value)window.open('mailto:'+encodeURIComponent(em.value)+'?subject='+encodeURIComponent('You are invited to PayPilot AI'),'_blank')}})})();

/* Team invite notifications */
(function(){async function load(){try{if(typeof authClient==='undefined')return;var u=await authClient.auth.getUser();if(!u.data.user)return;var r=await authClient.from('team_invites').select('*').eq('email',u.data.user.email).eq('status','pending');if(r.error||!r.data||!r.data.length)return;var box=document.querySelector('#pp-invite-notifs');if(!box){box=document.createElement('div');box.id='pp-invite-notifs';box.style.cssText='position:fixed;top:70px;right:16px;z-index:9998;background:#fff;border:2px solid #7380ec;border-radius:16px;padding:16px;max-width:320px;box-shadow:0 10px 30px rgba(0,0,0,.15)';document.body.appendChild(box)}box.innerHTML='<b>Team invite</b>'+r.data.map(function(i){return '<p>You were invited as '+i.role+'.</p><button data-accept="'+i.id+'" style="padding:10px 16px;border-radius:10px;background:#7380ec;color:#fff;border:0">Accept</button> <button data-decline="'+i.id+'" style="padding:10px 16px;border-radius:10px;border:0">Decline</button>'}).join('');box.querySelectorAll('[data-accept]').forEach(function(b){b.onclick=async function(){await authClient.from('team_invites').update({status:'accepted'}).eq('id',b.dataset.accept);localStorage.setItem('paypilot_role',r.data[0].role);box.remove();if(window.showToast)showToast('Invite accepted.','success')}});box.querySelectorAll('[data-decline]').forEach(function(b){b.onclick=async function(){await authClient.from('team_invites').update({status:'declined'}).eq('id',b.dataset.decline);box.remove()}})}catch(e){}}setInterval(load,5000);load();document.addEventListener('click',async function(e){if(e.target.id==='pp-team-invite'){var em=document.querySelector('#pp-team-email'),role=document.querySelector('#pp-team-role');if(em&&em.value&&typeof authClient!=='undefined'){try{var bid=typeof getBusinessId==='function'?await getBusinessId():null;await authClient.from('team_invites').insert({business_id:bid,email:em.value.trim().toLowerCase(),role:role?role.value:'Member',status:'pending'})}catch(x){}}}})})();
setInterval(function(){var l=document.querySelector('#pp-team-list');if(l&&l.textContent.indexOf('Pending')>-1&&l.textContent.indexOf('account')<0)l.innerHTML+= '<p style="color:#7d8da1">If this person has no PayPilot account yet, they will see the invite after signing up with this email.</p>'},1000);

/* Support + legal */
(function(){function setup(){var page=document.querySelector('#page-business-settings');if(!page||document.querySelector('#pp-support'))return;var box=document.createElement('div');box.id='pp-support';box.className='panel';box.innerHTML='<h3>Help & Support</h3><p>Need help? Email us at <a href="mailto:support@paypilot.ai">support@paypilot.ai</a></p><p><b>Quick guide:</b> Create an invoice from Overview, record payments when clients pay, set payment promises for promised dates, and check Reports for collection performance.</p>';page.appendChild(box)}setInterval(setup,1000)})();

/* Legal pages + logo storage */
(function(){document.addEventListener('click',function(e){var t=e.target.textContent.trim();if(t==='Privacy Policy'||t==='Terms'){var m=document.createElement('div');m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';m.innerHTML='<div style="background:#fff;border-radius:18px;padding:24px;max-width:560px;max-height:85vh;overflow:auto"><h3>'+t+'</h3><p>PayPilot AI helps small businesses create invoices, track payments, and manage clients. We store only the business data you enter, use it only to provide the service, never sell it, and protect it with account security. You can export or request deletion of your data anytime from Business Settings. Payments between you and your clients remain your responsibility. By using PayPilot AI you agree to use it lawfully and keep your account secure.</p><button style="padding:12px 20px;border-radius:12px;background:#7380ec;color:#fff;border:0">Close</button></div>';m.querySelector('button').onclick=function(){m.remove()};document.body.appendChild(m)}});setInterval(function(){var input=document.querySelector('input[type=file]');if(input&&!input.dataset.ppBucket){input.dataset.ppBucket='1';input.addEventListener('change',async function(){try{var f=input.files[0];if(!f||!window.authClient)return;var bid=typeof getBusinessId==='function'?await getBusinessId():null;if(bid)await authClient.storage.from('business-logos').upload(bid+'/logo-'+Date.now(),f,{upsert:true})}catch(e){}})}},1000)})();
setInterval(function(){document.querySelectorAll('p,span,div,h3,h4').forEach(function(e){if(e.children.length===0){e.textContent=e.textContent.replace('promise(s)','promises').replace('invoice(s)','invoices').replace('New invites for your email will appear here once the backend sends them.','Team invites will appear here.')}});document.querySelectorAll('button').forEach(function(b){if(/Preview success|Preview cancel/.test(b.textContent))b.style.display='none'})},1000);

/* Admin broadcast */
(function(){async function load(){try{if(typeof authClient==='undefined')return;var r=await authClient.from('admin_notifications').select('*').order('created_at',{ascending:false}).limit(20);if(r.error)return;var page=document.querySelector('#pp-notif-modal')||document.querySelector('#page-notifications');if(page&&r.data.length&&!document.querySelector('#pp-admin-notifs')){var d=document.createElement('div');d.id='pp-admin-notifs';var esc=function(s){var x=document.createElement('div');x.textContent=s||'';return x.innerHTML};d.style.cssText='margin:16px 0';d.innerHTML='<h3 style="font-size:18px;margin:0 0 10px">From PayPilot Team</h3>'+r.data.map(function(n){return '<div style="padding:10px 0;border-bottom:1px solid #eef0f6"><b style="font-size:16px">'+esc(n.title)+'</b><p style="margin:4px 0 0;color:#7d8da1">'+esc(n.body)+'</p></div>'}).join('');page.prepend(d)}}catch(e){}}setInterval(load,3000);
async function admin(){var page=document.querySelector('#page-business-settings');if(!page||document.querySelector('#pp-admin-send')||window.__ppAdminSendBuilding)return;window.__ppAdminSendBuilding=1;try{var u=await authClient.auth.getUser();if(!u.data.user||u.data.user.email!=='muhammaddinkhanbangash@gmail.com'){window.__ppAdminSendBuilding=0;return}}catch(e){window.__ppAdminSendBuilding=0;return}if(document.querySelector('#pp-admin-send'))return;var box=document.createElement('div');box.id='pp-admin-send';box.className='panel';box.innerHTML='<h3>Send notification to users</h3><div class="settings-form"><label>Title<input id="pp-admin-title" placeholder="Announcement title"></label><label>Message<textarea id="pp-admin-body" placeholder="Write message for all users"></textarea></label><div class="settings-actions"><button type="button" id="pp-admin-btn">Send to all users</button></div></div>';page.appendChild(box);box.querySelector('#pp-admin-btn').onclick=async function(){var t=box.querySelector('#pp-admin-title').value.trim(),b=box.querySelector('#pp-admin-body').value.trim();if(!t||!b)return;var r=await authClient.from('admin_notifications').insert({title:t,body:b});if(window.showToast)showToast(r.error?('Could not send: '+r.error.message):'Notification sent to all users.',r.error?'error':'success')}}setInterval(admin,1000)})();

/* Notifications own page: list + team invites + admin messages only.
   Settings controls, History and Close never show here; design unchanged. */
(function(){
  function page(){
    var p=document.querySelector('#page-notifications');
    if(!p){
      var main=document.querySelector('.main')||document.querySelector('main');
      if(!main)return null;
      p=document.createElement('section');
      p.id='page-notifications';
      p.className='page-section panel';
      main.appendChild(p);
    }
    return p;
  }
  function clean(m){
    if(!m||m.dataset.ppClean)return;
    m.dataset.ppClean='1';
    m.style.cssText='';
    var inner=m.firstElementChild;
    if(inner)inner.style.cssText='';
    m.querySelectorAll('label').forEach(function(e){e.style.display='none'});
    var before=m.querySelector('#pp-n-before');
    if(before&&before.parentElement){
      var row=before.parentElement;
      var all=m.querySelector('#pp-n-all');
      if(all&&inner){all.style.margin='4px 0 8px';inner.insertBefore(all,row)}
      row.style.display='none';
    }
    m.querySelectorAll('h3').forEach(function(h){
      if(h.textContent.trim()==='History'){
        var next=h.nextElementSibling;
        h.style.display='none';
        if(next&&(next.tagName==='P'||next.tagName==='DIV'))next.style.display='none';
      }
    });
    ['#pp-n-save','#pp-n-close'].forEach(function(sel){
      var b=m.querySelector(sel);if(b)b.style.display='none';
    });
    m.querySelectorAll('p').forEach(function(e){
      if(e.children.length===0){
        e.textContent=e.textContent
          .replace('Automation queue — reminders are drafts only and never auto-send without a backend and client consent','Your reminders and updates.')
          .replace('updates..','updates.');
      }
    });
  }
  function tick(){
    var m=document.querySelector('#pp-notif-modal');
    var inv=document.querySelector('#pp-invite-notifs');
    if(m&&document.body.classList.contains('pp-notifications-open')){
      var p=page();if(!p)return;
      if(m.parentElement!==p)p.appendChild(m);
      clean(m);
      if(inv&&inv.parentElement!==p){
        inv.style.cssText='background:#f6f6f9;border:1px solid #7380ec;border-radius:14px;padding:14px;margin:12px 0';
        p.insertBefore(inv,m);
      }
      if(inv)inv.style.display='';
    }else if(inv&&!document.querySelector('#page-notifications')?.contains(inv)){
      inv.style.display='none';
    }
  }
  document.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('a');
    if(!a)return;
    if(a.id==='pp-notif-link'||/Notifications/.test(a.textContent)){
      document.body.classList.remove('pp-plans-open');
      document.body.classList.add('pp-notifications-open');
      var nav=document.querySelector('.sidebar nav');
      if(nav)nav.querySelectorAll('a').forEach(function(x){x.classList.toggle('active',x===a)});
      setTimeout(tick,0);
    }else if(a.closest('.sidebar nav')){
      document.body.classList.remove('pp-notifications-open');
      document.querySelectorAll('.topbar,footer').forEach(function(el){el.style.display=''});
      document.querySelectorAll('.page-section').forEach(function(s){
        if(s.id!=='page-plans'&&s.id!=='page-notifications')s.style.display='';
      });
    }
  },true);
  setInterval(tick,300);
})();
;(function(){function add(){var p=document.querySelector('#page-ai-assistant .panel')||document.querySelector('#page-ai-assistant');if(!p||document.querySelector('#pp-ai-chat'))return;var b=document.createElement('div');b.id='pp-ai-chat';b.style.cssText='margin:18px 0;padding:20px;background:#fff;border:1px solid #e6e9f2;border-radius:20px';b.innerHTML='<h3 style="margin:0 0 6px">Ask PayPilot AI</h3><p style="color:#7d8da1;margin:0 0 14px">Ask about invoices, overdue payments, clients or reminders.</p><div id="pp-ai-log" style="display:grid;gap:10px;margin-bottom:14px"></div><div style="display:flex;gap:10px;flex-wrap:wrap"><input id="pp-ai-input" placeholder="Type your question..." style="flex:1;min-width:200px;padding:13px 15px;border:1px solid #e6e9f2;border-radius:14px;font:inherit"><button id="pp-ai-send" type="button" style="padding:13px 22px;border-radius:14px">Ask AI</button></div>';p.prepend(b);var log=b.querySelector('#pp-ai-log'),inp=b.querySelector('#pp-ai-input'),btn=b.querySelector('#pp-ai-send');function row(t,me){var d=document.createElement('div');d.textContent=t;d.style.cssText='padding:12px 15px;border-radius:14px;line-height:1.6;white-space:pre-wrap;'+(me?'background:#7380ec;color:#fff;justify-self:end':'background:#f6f6f9;color:#363949;justify-self:start');log.appendChild(d);return d}async function send(){var q=inp.value.trim();if(!q)return;row(q,1);inp.value='';btn.disabled=true;var wait=row('Thinking...',0);var ctx='';try{ctx='Invoices: '+(localStorage.getItem('paypilot_invoices')||'[]').slice(0,2500)}catch(e){}try{var r=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:q,context:ctx})});var d=await r.json();wait.textContent=(d.reply||d.error||'No reply.').replace(/\*\*/g,'')}catch(e){wait.textContent='AI service is busy. Please try again.'}btn.disabled=false}btn.onclick=send;inp.onkeydown=function(e){if(e.key==='Enter')send()}}setInterval(add,1200)})();
;(function(){document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-ai-action="remind"]');if(!b)return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();var inv=(typeof getInvoices==='function'?getInvoices():[]).find(i=>String(i.id)===String(b.dataset.id)||String(i.supabase_id||'')===String(b.dataset.id));if(!inv)return;var bal=Math.max(0,(+inv.total||+inv.amount||0)-(+inv.amount_paid||0));var due=String(inv.due_date||inv.date||'').split('-').reverse().join('-');var txt='Hello '+(inv.client||'there')+',\n\nI hope you are doing well. This is a friendly reminder regarding your invoice '+(inv.invoice_number||'')+' of $'+bal+', due on '+due+'.\n\nCould you please let us know when we can expect the payment?\n\nThank you!';var old=document.querySelector('#pp-gen-reminder');if(old)old.remove();var box=document.createElement('div');box.id='pp-gen-reminder';box.style.cssText='margin:18px 0;padding:20px;background:#fff;border:1px solid #e6e9f2;border-radius:20px';box.innerHTML='<h3 style="margin:0 0 14px">Generated Reminder</h3><textarea rows="9" style="width:100%;padding:15px;border:1px solid #e6e9f2;border-radius:14px;font:inherit;line-height:1.6"></textarea><button type="button" style="width:100%;margin-top:14px;padding:14px;border-radius:14px">Copy Reminder</button>';box.querySelector('textarea').value=txt;box.querySelector('button').onclick=function(){navigator.clipboard&&navigator.clipboard.writeText(txt);if(window.showToast)showToast('Reminder copied','success')};var sec=b.closest('.ai-section');if(sec)sec.after(box);box.scrollIntoView({block:'center'})},true)})();
;(function(){document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('nav a');if(a)localStorage.setItem('pp_current_page',a.dataset.page||a.id||a.textContent.trim())},true);var saved0=localStorage.getItem('pp_current_page');if(saved0&&saved0!=='Overview'){var st=document.createElement('style');st.id='pp-restore-hide';st.textContent='.app{opacity:0!important}';document.head.appendChild(st)}var done=false;var t=setInterval(function(){if(done)return;if(!document.body.classList.contains('authenticated'))return;var saved=localStorage.getItem('pp_current_page');var probe=saved&&(document.querySelector('nav a[data-page="'+saved+'"]')||document.getElementById(saved)||document.getElementById('pp-notif-link'));if(saved==='Notifications')probe=document.getElementById('pp-notif-link');if(saved&&saved!=='Overview'&&!probe)return;done=true;clearInterval(t);function show(){document.querySelectorAll('#pp-restore-hide').forEach(function(h){h.remove()})}if(!saved||saved==='Overview'){show();return}var link=saved==='Notifications'?document.getElementById('pp-notif-link'):(document.querySelector('nav a[data-page="'+saved+'"]')||document.getElementById(saved));if(!link){document.querySelectorAll('nav a').forEach(function(a){if(a.textContent.trim().indexOf(saved)===0)link=a})}if(link){link.click();show();setTimeout(function(){link.click()},900)}else show()},100)})();
;(function(){window.__ppPlanLimits.admin={invoices:999999,clients:999999};async function chk(){try{if(typeof authClient==='undefined')return;var u=await authClient.auth.getUser();if(u.data.user&&u.data.user.email==='muhammaddinkhanbangash@gmail.com'){localStorage.setItem('paypilot_plan','admin');document.querySelectorAll('#pp-plans p,#pp-plans h3').forEach(function(el){if(el.textContent.indexOf('Current plan:')===0)el.innerHTML='<b>Current plan: Admin (Unlimited)</b>'});document.querySelectorAll('#pp-plans *').forEach(function(el){if(el.children.length===0){if(el.textContent.trim()==='Free')el.textContent='Admin';else if(el.textContent.trim()==='20 invoices')el.textContent='Unlimited invoices';else if(el.textContent.trim()==='10 clients')el.textContent='Unlimited clients';else if(el.textContent.trim()==='1 users')el.textContent='Unlimited users';else if(el.textContent.trim()==='50 MB storage')el.textContent='Unlimited storage'}});document.querySelectorAll('#pp-plans *').forEach(function(el){if(el.textContent.trim()==='$0/month')el.textContent='Unlimited'})}}catch(e){}}setInterval(chk,2000);chk()})();
;(function(){async function u(){try{if(typeof authClient==='undefined')return;var r=await authClient.auth.getUser();if(!r.data.user||r.data.user.email!=='muhammaddinkhanbangash@gmail.com')return;document.querySelectorAll('#pp-plans *').forEach(function(el){if(el.children.length===0){var t=el.textContent.trim();if(/^\d+ \/ (20|10|1)$/.test(t)||/^[\d.]+ \/ 50$/.test(t))el.textContent=t.split('/')[0].trim()+' / Unlimited';if(t==='Limit reached.'||t==='Near limit.')el.textContent=''}})}catch(e){}}setInterval(u,1500);u()})();
;(function(){async function fix(){try{if(typeof authClient==='undefined')return;var r=await authClient.auth.getUser();if(!r.data.user||r.data.user.email!=='muhammaddinkhanbangash@gmail.com')return;var box=document.querySelector('#pp-plans');if(!box)return;box.querySelectorAll('*').forEach(function(el){if(el.children.length===0){var t=el.textContent;var n=t.replace('20 invoices','Unlimited invoices').replace('10 clients','Unlimited clients').replace('1 users','Unlimited users').replace('50 MB storage','Unlimited storage').replace(/(\d+) \/ 20/,'$1 / Unlimited').replace(/(\d+) \/ 10/,'$1 / Unlimited').replace(/([\d.]+) \/ 50/,'$1 / Unlimited');if(n!==t)el.textContent=n}if(el.textContent.trim()==='Upgrade'||el.textContent.trim()==='Downgrade')el.style.display='none'});box.querySelectorAll('div').forEach(function(d){if(d.style&&d.style.background&&d.style.background.indexOf('red')>=0)d.style.background='#7380ec'})}catch(e){}}setInterval(fix,300);fix()})();
;(function(){async function list(){var box=document.querySelector('#pp-admin-send');if(!box||typeof authClient==='undefined')return;var r=await authClient.from('admin_notifications').select('*').order('created_at',{ascending:false}).limit(20);if(r.error)return;var old=box.querySelector('#pp-sent-list');if(old)old.remove();var d=document.createElement('div');d.id='pp-sent-list';d.innerHTML='<h4>Sent notifications</h4>'+(r.data.length?r.data.map(function(n){var e=document.createElement('div');e.textContent=n.title;return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;background:#f6f6f9;border-radius:12px;padding:12px;margin:8px 0"><span>'+e.innerHTML+'</span><button type="button" data-del-notif="'+n.id+'" style="background:#fff;color:#dc2626;border:1px solid #fecaca;padding:8px 14px;border-radius:10px">Remove</button></div>'}).join(''):'<p>No sent notifications.</p>');box.appendChild(d);d.querySelectorAll('[data-del-notif]').forEach(function(b){b.onclick=async function(){var del=await authClient.from('admin_notifications').delete().eq('id',b.dataset.delNotif);if(window.showToast)showToast(del.error?'Could not remove.':'Notification removed for all users.',del.error?'error':'success');list()}})}setInterval(list,4000);list()})();
;(function(){async function members(){var box=document.querySelector('#pp-team');if(!box||typeof authClient==='undefined')return;var bid=typeof getBusinessId==='function'?await getBusinessId():null;if(!bid)return;var r=await authClient.from('team_invites').select('*').eq('business_id',bid).order('created_at',{ascending:false});if(r.error)return;var old=box.querySelector('#pp-members');if(old)old.remove();var d=document.createElement('div');d.id='pp-members';d.innerHTML='<h4>Team members</h4>'+(r.data.length?r.data.map(function(m){var e=document.createElement('div');e.textContent=m.email;return '<div style="display:flex;justify-content:space-between;gap:10px;background:#f6f6f9;border-radius:12px;padding:12px;margin:8px 0"><span>'+e.innerHTML+'<br><small>'+(m.status==='accepted'?'Member':m.status)+'</small><br><select data-role-member="'+m.id+'" style="margin-top:6px;padding:8px;border-radius:8px;border:1px solid #e6e9f2">'+['Member','Admin','Viewer'].map(function(rr){return '<option'+(rr===m.role?' selected':'')+'>'+rr+'</option>'}).join('')+'</select></span><button type="button" data-remove-member="'+m.id+'" style="background:#fff;color:#dc2626;border:1px solid #fecaca;padding:8px 14px;border-radius:10px;height:fit-content">Remove</button></div>'}).join(''):'<p>No team members yet.</p>');box.appendChild(d);d.querySelectorAll('[data-role-member]').forEach(function(sel){sel.onchange=async function(){var up=await authClient.from('team_invites').update({role:sel.value}).eq('id',sel.dataset.roleMember);if(window.showToast)showToast(up.error?'Could not change role.':'Role changed to '+sel.value+'.',up.error?'error':'success')}});d.querySelectorAll('[data-remove-member]').forEach(function(b){b.onclick=async function(){var del=await authClient.from('team_invites').delete().eq('id',b.dataset.removeMember);if(window.showToast)showToast(del.error?'Could not remove.':'Team member removed.',del.error?'error':'success');members()}})}setInterval(members,5000);members()})();

;(function(){document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('nav a,nav button');if(a){var t=(a.dataset.page||a.textContent||'').replace(/\s*\(\d+\)\s*/,'').trim();if(t)localStorage.setItem('pp_current_page',t)}},true);setInterval(function(){var d=document.querySelector('#pp-admin-notifs');var modal=document.querySelector('#pp-notif-modal');var h=modal&&modal.querySelector('h2');var inner=h&&h.parentElement;if(d&&inner&&d.parentElement!==inner){inner.prepend(d)}if(d){d.style.background='transparent';d.style.border='none';d.style.boxShadow='none';d.style.padding='0';d.style.margin='0 0 8px'}},700)})();
;(function(){async function sync(){try{if(typeof authClient==='undefined')return;var list=JSON.parse(localStorage.getItem('paypilot_team_invites')||'[]');if(!list.length)return;var bid=typeof getBusinessId==='function'?await getBusinessId():null;if(!bid)return;for(var i=0;i<list.length;i++){var em=String(list[i].email||'').toLowerCase();var ex=await authClient.from('team_invites').select('id').eq('business_id',bid).eq('email',em);if(!ex.error&&!ex.data.length)await authClient.from('team_invites').insert({business_id:bid,email:em,role:list[i].role||'Member',status:'pending'})}}catch(e){}}setInterval(sync,6000);sync()})();
