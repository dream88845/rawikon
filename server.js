const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const express = require("express");
const ddcCategories = require("./public/ddc-categories.json");

const app = express();
const port = Number(process.env.PORT) || 3000;
const dataFile = process.env.DATA_FILE || path.join(__dirname, "data", "library.json");
const ddcCodes = new Set(ddcCategories.map((category) => category.code));

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "public")));

let writeQueue = Promise.resolve();

async function readStore() {
  try {
    const contents = await fs.readFile(dataFile, "utf8");
    const store = JSON.parse(contents);
    if (!Array.isArray(store.books) || !Array.isArray(store.loans)) {
      throw new Error("รูปแบบข้อมูลไม่ถูกต้อง");
    }
    return store;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return { books: [], loans: [] };
  }
}

function updateStore(update) {
  const operation = writeQueue.then(async () => {
    const store = await readStore();
    const result = update(store);
    await fs.mkdir(path.dirname(dataFile), { recursive: true });
    const temporaryFile = `${dataFile}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(temporaryFile, JSON.stringify(store, null, 2), "utf8");
    await fs.rename(temporaryFile, dataFile);
    return result;
  });
  writeQueue = operation.catch(() => {});
  return operation;
}

function text(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function sendError(response, status, message) {
  response.status(status).json({ error: message });
}

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.get("/api/books", async (request, response, next) => {
  try {
    const store = await readStore();
    const query = text(request.query.q, 100).toLocaleLowerCase("th");
    const books = store.books.filter((book) =>
      [
        book.title,
        book.author,
        book.isbn,
        book.category || "",
        ddcCategories.find((category) => category.code === book.category)?.label || "",
      ].some((value) => value.toLocaleLowerCase("th").includes(query)),
    );
    response.json(books);
  } catch (error) {
    next(error);
  }
});

app.post("/api/books", async (request, response, next) => {
  const title = text(request.body.title, 160);
  const author = text(request.body.author, 120);
  const isbn = text(request.body.isbn, 40);
  const category = text(request.body.category, 3);
  const copies = Number(request.body.copies);

  if (!title || !author || !Number.isInteger(copies) || copies < 1 || copies > 10000) {
    return sendError(response, 400, "กรุณากรอกชื่อหนังสือ ผู้แต่ง และจำนวนเล่มให้ถูกต้อง");
  }
  if (!ddcCodes.has(category)) {
    return sendError(response, 400, "กรุณาเลือกหมวดหมู่หนังสือดิวอี้");
  }

  try {
    const book = await updateStore((store) => {
      const newBook = {
        id: crypto.randomUUID(),
        title,
        author,
        isbn,
        category,
        totalCopies: copies,
        availableCopies: copies,
      };
      store.books.push(newBook);
      return newBook;
    });
    response.status(201).json(book);
  } catch (error) {
    next(error);
  }
});

app.get("/api/loans", async (request, response, next) => {
  try {
    const store = await readStore();
    const status = request.query.status;
    const loans = store.loans
      .filter((loan) => {
        if (status === "active") return !loan.returnedAt;
        if (status === "returned") return Boolean(loan.returnedAt);
        return true;
      })
      .map((loan) => ({
        ...loan,
        bookTitle: store.books.find((book) => book.id === loan.bookId)?.title || "หนังสือถูกลบ",
      }))
      .sort((a, b) => b.borrowedAt.localeCompare(a.borrowedAt));
    response.json(loans);
  } catch (error) {
    next(error);
  }
});

app.post("/api/loans", async (request, response, next) => {
  const bookId = text(request.body.bookId, 80);
  const borrowerName = text(request.body.borrowerName, 120);
  const borrowerCode = text(request.body.borrowerCode, 40);
  const loanDays = Number(request.body.loanDays || 14);

  if (!bookId || !borrowerName || !Number.isInteger(loanDays) || loanDays < 1 || loanDays > 365) {
    return sendError(response, 400, "กรุณากรอกชื่อผู้ยืมและกำหนดระยะเวลายืม 1–365 วัน");
  }

  try {
    const loan = await updateStore((store) => {
      const book = store.books.find((item) => item.id === bookId);
      if (!book) {
        const error = new Error("ไม่พบหนังสือเล่มนี้");
        error.status = 404;
        throw error;
      }
      if (book.availableCopies < 1) {
        const error = new Error("หนังสือเล่มนี้ถูกยืมหมดแล้ว");
        error.status = 409;
        throw error;
      }

      const borrowedAt = new Date();
      const dueAt = new Date(borrowedAt);
      dueAt.setDate(dueAt.getDate() + loanDays);
      const newLoan = {
        id: crypto.randomUUID(),
        bookId,
        borrowerName,
        borrowerCode,
        borrowedAt: borrowedAt.toISOString(),
        dueAt: dueAt.toISOString(),
        returnedAt: null,
      };
      book.availableCopies -= 1;
      store.loans.push(newLoan);
      return newLoan;
    });
    response.status(201).json(loan);
  } catch (error) {
    if (error.status) return sendError(response, error.status, error.message);
    next(error);
  }
});

app.post("/api/loans/:id/return", async (request, response, next) => {
  try {
    const loan = await updateStore((store) => {
      const currentLoan = store.loans.find((item) => item.id === request.params.id);
      if (!currentLoan) {
        const error = new Error("ไม่พบรายการยืมนี้");
        error.status = 404;
        throw error;
      }
      if (currentLoan.returnedAt) {
        const error = new Error("รายการนี้คืนหนังสือแล้ว");
        error.status = 409;
        throw error;
      }

      currentLoan.returnedAt = new Date().toISOString();
      const book = store.books.find((item) => item.id === currentLoan.bookId);
      if (book) book.availableCopies = Math.min(book.totalCopies, book.availableCopies + 1);
      return currentLoan;
    });
    response.json(loan);
  } catch (error) {
    if (error.status) return sendError(response, error.status, error.message);
    next(error);
  }
});

app.use((error, _request, response, _next) => {
  console.error(error);
  if (response.headersSent) return;
  response.status(500).json({ error: "เกิดข้อผิดพลาดในการจัดการข้อมูล กรุณาลองอีกครั้ง" });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`Library app is listening on port ${port}`);
});
