const bookList = document.querySelector("#book-list");
const loanList = document.querySelector("#loan-list");
const toast = document.querySelector("#toast");
const addBookDialog = document.querySelector("#add-book-dialog");
const borrowDialog = document.querySelector("#borrow-dialog");
let books = [];
let categories = [];
let toastTimer;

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

function renderBooks(query = "") {
  const normalizedQuery = query.trim().toLocaleLowerCase("th");
  const filtered = books.filter((book) => {
    const category = categories.find((item) => item.code === book.category);
    return [book.title, book.author, book.isbn, book.category || "", category?.label || ""]
      .some((value) => value.toLocaleLowerCase("th").includes(normalizedQuery));
  });
  bookList.replaceChildren();

  filtered.forEach((book) => {
    const row = document.createElement("tr");
    const titleCell = document.createElement("td");
    const title = document.createElement("span");
    const author = document.createElement("span");
    const classification = document.createElement("span");
    const category = categories.find((item) => item.code === book.category);
    title.className = "book-title";
    title.textContent = book.title;
    author.className = "book-author";
    author.textContent = book.author;
    classification.className = "book-classification";
    classification.textContent = category ? `${category.code} · ${category.label}` : "ยังไม่ระบุหมวดหมู่";
    titleCell.append(title, author, classification);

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
    books.length && filtered.length === 0 ? "ไม่พบหนังสือที่ค้นหา" : "ยังไม่มีหนังสือในรายการ";
  document.querySelector("#books-empty").querySelector("p").textContent =
    books.length && filtered.length === 0 ? "ลองค้นหาด้วยชื่อหนังสือ ผู้แต่ง หรือ ISBN" : "เริ่มต้นด้วยการเพิ่มหนังสือเล่มแรกของห้องสมุด";
  document.querySelector("#empty-add-book").hidden = books.length > 0;

  document.querySelector("#total-books").textContent = books.reduce((sum, book) => sum + book.totalCopies, 0);
  document.querySelector("#available-books").textContent = books.reduce((sum, book) => sum + book.availableCopies, 0);
}

async function loadLoans() {
  const loans = await api("/api/loans");
  const active = loans.filter((loan) => !loan.returnedAt);
  document.querySelector("#active-loans").textContent = active.length;
  loanList.replaceChildren();
  loans.slice(0, 8).forEach((loan) => {
    const item = document.createElement("article");
    item.className = "loan-item";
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
    due.textContent = loan.returnedAt ? `คืน ${formatDate(loan.returnedAt)}` : `กำหนดคืน ${formatDate(loan.dueAt)}`;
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
  document.querySelector("#loans-empty").hidden = loans.length > 0;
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
  renderBooks(document.querySelector("#book-search").value);
  await loadLoans();
}

function openBorrowDialog(book) {
  clearErrors();
  const form = document.querySelector("#borrow-form");
  form.reset();
  form.elements.bookId.value = book.id;
  document.querySelector("#selected-book").textContent = `${book.title} · ${book.author}`;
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
