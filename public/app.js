const bookList = document.querySelector("#book-list");
const loanList = document.querySelector("#loan-list");
const toast = document.querySelector("#toast");
const addBookDialog = document.querySelector("#add-book-dialog");
const bookDetailDialog = document.querySelector("#book-detail-dialog");
const borrowDialog = document.querySelector("#borrow-dialog");
let books = [];
let categories = [];
let loans = [];
let selectedDetailBook = null;
let selectedCategory = "";
let selectedAvailability = "all";
let selectedSort = "title";
let selectedLoanFilter = "all";
let toastTimer;
const categoryIcons = {
  "000": "💻", "100": "🧠", "200": "🪷", "300": "🏙️", "400": "✍️",
  "500": "🔬", "600": "🩺", "700": "🎨", "800": "📜", "900": "🗺️",
};

const formatDate = (value) => new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
}).format(new Date(value));

async function api(url, options) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...options?.headers },
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "ไม่สามารถทำรายการได้");
  return result;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3000);
}

function clearErrors() {
  document.querySelectorAll(".form-error").forEach((element) => { element.textContent = ""; });
}

function createBookCover(book, large = false) {
  const cover = document.createElement("span");
  cover.className = `book-cover${large ? " book-cover-large" : ""}`;
  cover.dataset.category = book.category || "";
  cover.setAttribute("aria-hidden", "true");
  const icon = document.createElement("span");
  icon.className = "cover-symbol";
  icon.textContent = categoryIcons[book.category] || "📚";
  const title = document.createElement("span");
  title.className = "cover-title";
  title.textContent = book.title;
  cover.append(icon, title);
  return cover;
}

function openBookDetails(book) {
  const category = categories.find((item) => item.code === book.category);
  document.querySelector("#book-detail-cover").replaceChildren(createBookCover(book, true));
  document.querySelector("#book-detail-title").textContent = book.title;
  document.querySelector("#book-detail-author").textContent = `ผู้แต่ง: ${book.author}`;
  document.querySelector("#book-detail-classification").textContent =
    category ? `${category.code} · ${category.label}` : "ยังไม่ระบุหมวดหมู่";
  document.querySelector("#book-detail-isbn").textContent = `ISBN: ${book.isbn || "ไม่ได้ระบุ"}`;
  document.querySelector("#book-detail-stock").textContent =
    `คงเหลือ ${book.availableCopies} จาก ${book.totalCopies} เล่ม`;
  const borrowButton = document.querySelector("#book-detail-borrow");
  borrowButton.disabled = book.availableCopies < 1;
  borrowButton.textContent = book.availableCopies > 0 ? "ยืมหนังสือเล่มนี้" : "ถูกยืมหมดแล้ว";
  selectedDetailBook = book;
  bookDetailDialog.showModal();
}

function renderBooks(query = "") {
  const normalizedQuery = query.trim().toLocaleLowerCase("th");
  const filtered = books.filter((book) => {
    const category = categories.find((item) => item.code === book.category);
    const matchesQuery = [book.title, book.author, book.isbn, book.category || "", category?.label || ""]
      .some((value) => value.toLocaleLowerCase("th").includes(normalizedQuery));
    const matchesCategory = !selectedCategory || book.category === selectedCategory;
    const matchesAvailability = selectedAvailability === "all"
      || (selectedAvailability === "available" && book.availableCopies > 0)
      || (selectedAvailability === "unavailable" && book.availableCopies === 0);
    return matchesQuery && matchesCategory && matchesAvailability;
  });
  filtered.sort((a, b) => {
    if (selectedSort === "stock") return b.availableCopies - a.availableCopies || a.title.localeCompare(b.title, "th");
    if (selectedSort === "category") return (a.category || "").localeCompare(b.category || "") || a.title.localeCompare(b.title, "th");
    return a.title.localeCompare(b.title, "th");
  });
  bookList.replaceChildren();

  filtered.forEach((book) => {
    const row = document.createElement("tr");
    const titleCell = document.createElement("td");
    const detailButton = document.createElement("button");
    detailButton.className = "book-detail-button";
    detailButton.type = "button";
    detailButton.setAttribute("aria-label", `เปิดรายละเอียดหนังสือ ${book.title}`);
    detailButton.append(createBookCover(book));
    detailButton.addEventListener("click", () => openBookDetails(book));
    const bookHeading = document.createElement("div");
    bookHeading.className = "book-heading";
    const title = document.createElement("span");
    const author = document.createElement("span");
    const classification = document.createElement("span");
    const category = categories.find((item) => item.code === book.category);
    title.className = "book-title";
    title.textContent = book.title;
    bookHeading.append(title);
    detailButton.append(bookHeading);
    author.className = "book-author";
    author.textContent = book.author;
    classification.className = "book-classification";
    classification.textContent = category ? `${category.code} · ${category.label}` : "ยังไม่ระบุหมวดหมู่";
    titleCell.append(detailButton, author, classification);

    const isbnCell = document.createElement("td");
    isbnCell.textContent = book.isbn || "—";
    const statusCell = document.createElement("td");
    const status = document.createElement("span");
    status.className = `availability${book.availableCopies ? "" : " unavailable"}`;
    status.textContent = book.availableCopies ? `● ${book.availableCopies} / ${book.totalCopies} เล่ม` : "● ถูกยืมหมด";
    statusCell.append(status);

    const actionCell = document.createElement("td");
    const borrowButton = document.createElement("button");
    borrowButton.className = "text-button";
    borrowButton.type = "button";
    borrowButton.textContent = "ยืม →";
    borrowButton.disabled = book.availableCopies < 1;
    borrowButton.addEventListener("click", () => openBorrowDialog(book));
    actionCell.append(borrowButton);
    row.append(titleCell, isbnCell, statusCell, actionCell);
    bookList.append(row);
  });

  document.querySelector("#books-empty").hidden = filtered.length > 0;
  document.querySelector("#books-empty").querySelector("strong").textContent =
    books.length && filtered.length === 0 ? "ยังไม่เจอเล่มที่ถูกใจ" : "ชั้นหนังสือยังว่างอยู่เลย";
  document.querySelector("#books-empty").querySelector("p").textContent =
    books.length && filtered.length === 0 ? "ลองเปลี่ยนคำค้นหรือเลือกตัวกรองแบบอื่นดูนะ" : "เพิ่มหนังสือเล่มแรก แล้วมาเริ่มสะสมเรื่องราวกัน";
  document.querySelector("#empty-add-book").hidden = books.length > 0;
  document.querySelector("#empty-clear-filters").hidden = books.length === 0;
  document.querySelector("#book-count").textContent = `แสดง ${filtered.length} จาก ${books.length} รายการ`;

  document.querySelector("#total-books").textContent = books.reduce((sum, book) => sum + book.totalCopies, 0);
  document.querySelector("#available-books").textContent = books.reduce((sum, book) => sum + book.availableCopies, 0);
  renderCategoryFilters();
}

function renderCategoryFilters() {
  const container = document.querySelector("#category-filters");
  container.replaceChildren();
  const choices = [{ code: "", label: "ทุกหมวด", icon: "🌈" }, ...categories.map((category) => ({
    ...category,
    icon: categoryIcons[category.code] || "📚",
  }))];

  choices.forEach((category) => {
    const button = document.createElement("button");
    const count = category.code
      ? books.filter((book) => book.category === category.code).length
      : books.length;
    const icon = document.createElement("span");
    const label = document.createElement("span");
    const total = document.createElement("small");
    button.className = `category-chip${selectedCategory === category.code ? " selected" : ""}`;
    button.type = "button";
    button.setAttribute("aria-pressed", String(selectedCategory === category.code));
    button.setAttribute("aria-label", category.code
      ? `${category.code} ${category.label} (${count} เล่ม)`
      : `${category.label} (${count} เล่ม)`);
    button.title = category.label;
    icon.className = "chip-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = category.icon;
    label.textContent = category.code || category.label;
    total.textContent = count;
    button.append(icon, label, total);
    button.addEventListener("click", () => {
      selectedCategory = category.code;
      renderBooks(document.querySelector("#book-search").value);
    });
    container.append(button);
  });
}

async function loadLoans() {
  loans = await api("/api/loans");
  const active = loans.filter((loan) => !loan.returnedAt);
  document.querySelector("#active-loans").textContent = active.length;
  renderLoans();
}

function renderLoans() {
  loanList.replaceChildren();
  const visibleLoans = loans.filter((loan) => {
    if (selectedLoanFilter === "active") return !loan.returnedAt;
    if (selectedLoanFilter === "returned") return Boolean(loan.returnedAt);
    return true;
  });
  visibleLoans.slice(0, 8).forEach((loan) => {
    const item = document.createElement("article");
    item.className = "loan-item";
    const isOverdue = !loan.returnedAt && new Date(loan.dueAt) < new Date();
    if (isOverdue) item.classList.add("overdue");
    const avatar = document.createElement("span");
    avatar.className = "loan-avatar";
    avatar.textContent = loan.borrowerName.slice(0, 1);
    const info = document.createElement("div");
    info.className = "loan-info";
    const borrower = document.createElement("strong");
    borrower.textContent = loan.borrowerName;
    const bookTitle = document.createElement("p");
    bookTitle.className = "loan-book";
    bookTitle.textContent = loan.bookTitle;
    const meta = document.createElement("div");
    meta.className = "loan-meta";
    const borrowed = document.createElement("span");
    borrowed.textContent = `ยืม ${formatDate(loan.borrowedAt)}`;
    const due = document.createElement("span");
    due.className = isOverdue ? "loan-overdue" : "";
    due.textContent = loan.returnedAt
      ? `คืน ${formatDate(loan.returnedAt)}`
      : `${isOverdue ? "เกินกำหนด" : "กำหนดคืน"} ${formatDate(loan.dueAt)}`;
    meta.append(borrowed, due);
    info.append(borrower, bookTitle, meta);

    if (loan.returnedAt) {
      const returned = document.createElement("span");
      returned.className = "loan-returned";
      returned.textContent = "คืนแล้ว";
      item.append(avatar, info, returned);
    } else {
      const returnButton = document.createElement("button");
      returnButton.className = "return-button";
      returnButton.type = "button";
      returnButton.textContent = "รับคืน";
      returnButton.addEventListener("click", () => returnBook(loan.id));
      item.append(avatar, info, returnButton);
    }
    loanList.append(item);
  });
  document.querySelector("#loans-empty").hidden = visibleLoans.length > 0;
  const emptyMessage = document.querySelector("#loans-empty").querySelector("p");
  const emptyHint = document.querySelector("#loans-empty").querySelector("small");
  emptyMessage.textContent = loans.length ? "ไม่มีรายการในหมวดนี้" : "ยังไม่มีรายการยืม";
  emptyHint.textContent = loans.length ? "ลองเลือกตัวกรองอื่นดูนะ" : "รายการใหม่จะมาอยู่ตรงนี้นะ";
}

async function refresh() {
  const [bookData, categoryData] = await Promise.all([
    api("/api/books"),
    api("/ddc-categories.json"),
  ]);
  books = bookData;
  categories = categoryData;
  const categorySelect = document.querySelector("#book-category");
  categorySelect.replaceChildren(new Option("เลือกหมวดหมู่ดิวอี้", ""));
  categories.forEach((category) => {
    categorySelect.add(new Option(`${category.code} — ${category.label}`, category.code));
  });
  document.querySelector("#availability-filter").value = selectedAvailability;
  document.querySelector("#sort-books").value = selectedSort;
  renderBooks(document.querySelector("#book-search").value);
  await loadLoans();
}

function openBorrowDialog(book) {
  clearErrors();
  const form = document.querySelector("#borrow-form");
  form.reset();
  form.elements.bookId.value = book.id;
  const category = categories.find((item) => item.code === book.category);
  document.querySelector("#selected-book").textContent =
    `${book.title} · ${book.author}${category ? ` · ${category.code}` : ""}`;
  borrowDialog.showModal();
}

async function returnBook(loanId) {
  try {
    await api(`/api/loans/${encodeURIComponent(loanId)}/return`, { method: "POST" });
    await refresh();
    showToast("รับคืนหนังสือเรียบร้อยแล้ว");
  } catch (error) {
    showToast(error.message);
  }
}

document.querySelector("#today").textContent = new Intl.DateTimeFormat("th-TH", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
}).format(new Date());

document.querySelector("#book-search").addEventListener("input", (event) => renderBooks(event.target.value));
document.querySelector("#availability-filter").addEventListener("change", (event) => {
  selectedAvailability = event.target.value;
  renderBooks(document.querySelector("#book-search").value);
});
document.querySelector("#sort-books").addEventListener("change", (event) => {
  selectedSort = event.target.value;
  renderBooks(document.querySelector("#book-search").value);
});
document.querySelector("#clear-filters").addEventListener("click", () => {
  selectedCategory = "";
  selectedAvailability = "all";
  selectedSort = "title";
  document.querySelector("#book-search").value = "";
  document.querySelector("#availability-filter").value = selectedAvailability;
  document.querySelector("#sort-books").value = selectedSort;
  renderBooks();
});
document.querySelector("#empty-clear-filters").addEventListener("click", () => {
  document.querySelector("#clear-filters").click();
});
document.querySelectorAll(".loan-tab").forEach((button) => {
  button.addEventListener("click", () => {
    selectedLoanFilter = button.dataset.loanFilter;
    document.querySelectorAll(".loan-tab").forEach((tab) => {
      const active = tab === button;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-pressed", String(active));
    });
    renderLoans();
  });
});
document.querySelector("#theme-toggle").addEventListener("click", (event) => {
  const button = event.currentTarget;
  const nightMode = document.body.classList.toggle("night-mode");
  localStorage.setItem("library-theme", nightMode ? "night" : "day");
  button.setAttribute("aria-pressed", String(nightMode));
  button.querySelector("span").textContent = nightMode ? "☀️" : "🌙";
  button.querySelector(".theme-label").textContent = nightMode ? "โหมดกลางวัน" : "โหมดกลางคืน";
});
document.querySelector("#show-add-book").addEventListener("click", () => {
  clearErrors();
  document.querySelector("#add-book-form").reset();
  addBookDialog.showModal();
});
document.querySelector("#empty-add-book").addEventListener("click", () => {
  clearErrors();
  addBookDialog.showModal();
});
document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => button.closest("dialog").close());
});
bookDetailDialog.addEventListener("close", () => {
  selectedDetailBook = null;
});
document.querySelector("#book-detail-borrow").addEventListener("click", () => {
  if (!selectedDetailBook) return;
  const book = selectedDetailBook;
  bookDetailDialog.close();
  openBorrowDialog(book);
});

document.querySelector("#add-book-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const errorElement = document.querySelector("#add-book-error");
  errorElement.textContent = "";
  const data = Object.fromEntries(new FormData(form));
  data.copies = Number(data.copies);
  try {
    await api("/api/books", { method: "POST", body: JSON.stringify(data) });
    addBookDialog.close();
    await refresh();
    showToast("เพิ่มหนังสือเรียบร้อยแล้ว");
  } catch (error) {
    errorElement.textContent = error.message;
  }
});

document.querySelector("#borrow-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const errorElement = document.querySelector("#borrow-error");
  errorElement.textContent = "";
  const data = Object.fromEntries(new FormData(form));
  data.loanDays = Number(data.loanDays);
  try {
    await api("/api/loans", { method: "POST", body: JSON.stringify(data) });
    borrowDialog.close();
    await refresh();
    showToast("บันทึกการยืมเรียบร้อยแล้ว");
  } catch (error) {
    errorElement.textContent = error.message;
  }
});

refresh().catch((error) => {
  showToast(error.message);
  document.querySelector(".connection").lastChild.textContent = " เชื่อมต่อระบบไม่ได้";
  document.querySelector(".connection").classList.add("offline");
});

if (localStorage.getItem("library-theme") === "night") {
  document.body.classList.add("night-mode");
  const themeToggle = document.querySelector("#theme-toggle");
  themeToggle.setAttribute("aria-pressed", "true");
  themeToggle.querySelector("span").textContent = "☀️";
  themeToggle.querySelector(".theme-label").textContent = "โหมดกลางวัน";
}
