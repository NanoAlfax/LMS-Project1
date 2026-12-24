// ================= مفاتيح التخزين المحلي وقواعد النظام الثابتة =================
const STORAGE_KEY = 'lms_database_v3';   // مفتاح حفظ بيانات الكتب والأعضاء والاستعارات والحجوزات
const SESSION_KEY = 'lms_session_v3';    // مفتاح حفظ جلسة تسجيل الدخول الحالية
const THEME_KEY = 'lms_theme_v3';        // مفتاح حفظ وضع الألوان (dark / light)
const TAB_KEY = 'lms_active_tab_v3';     // مفتاح حفظ آخر تبويب مفتوح عند عمل Refresh
const MAX_LOANS = 3;                     // الحد الأقصى للاستعارات النشطة للعضو الواحد
const FINE_PER_DAY = 5;                  // قيمة الغرامة اليومية (5 جنيه / يوم تأخير)

// ================= بيانات الدخول الثابتة (Admin و Members) =================
const ADMIN_USERNAME = 'ahmed';
const ADMIN_PASSWORD = '202420261ss';
const MEMBER_PASSWORD = '12345678';

// البيانات الافتراضية التي يبدأ بها النظام لأول مرة أو عند الضغط على Reset Data
const defaultData = {
  books: [
    { id: 'BK-101', title: 'Clean Code', author: 'Robert C. Martin', isbn: '978-0132350884', category: 'Software Engineering', totalCopies: 3, availableCopies: 2 },
    { id: 'BK-102', title: 'Introduction to Algorithms', author: 'Thomas H. Cormen', isbn: '978-0262033848', category: 'Computer Science', totalCopies: 2, availableCopies: 0 },
    { id: 'BK-103', title: 'Design Patterns', author: 'Erich Gamma', isbn: '978-0201633610', category: 'Software Engineering', totalCopies: 4, availableCopies: 4 }
  ],
  members: [
    { id: 'MEM-101', name: 'Mohamed Ahmed', email: 'm.ahmed@uni.edu', status: 'Active' },
    { id: 'MEM-102', name: 'Mohamed Khaled', email: 'm.khaled@uni.edu', status: 'Active' },
    { id: 'MEM-103', name: 'Ziad Ashraf', email: 'z.ashraf@uni.edu', status: 'Suspended' }
  ],
  loans: [
    { id: 'LN-101', memberId: 'MEM-101', bookId: 'BK-101', issueDate: '2026-12-01', dueDate: '2026-12-15', returnDate: null, fine: 0, status: 'Active' },
    { id: 'LN-102', memberId: 'MEM-102', bookId: 'BK-102', issueDate: '2026-12-05', dueDate: '2026-12-19', returnDate: null, fine: 0, status: 'Active' }
  ],
  reservations: [
    { id: 'RES-101', memberId: 'MEM-101', bookId: 'BK-102', date: '2026-12-10', status: 'Pending' }
  ]
};

// تحميل قاعدة البيانات والجلسة فور تشغيل الملف
let db = loadDB();
let currentUser = loadSession();

// ================= دوال التخزين المحلي والجلسة والثيم والإشعارات =================
function loadDB() {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : structuredClone(defaultData);
}

function saveDB() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function loadSession() {
  const raw = localStorage.getItem(SESSION_KEY);
  return raw ? JSON.parse(raw) : null;
}

function saveSession(user) {
  if (user) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(SESSION_KEY);
  }
}

// تطبيق الثيم (فاتح أو داكن) وتحديث نص الزر في شاشة الدخول والـ Navbar
function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.body.classList.toggle('dark-mode', isDark);
  const label = isDark ? 'Light Mode' : 'Dark Mode';
  document.getElementById('darkModeBtn').textContent = label;
  document.getElementById('loginDarkToggle').textContent = label;
  localStorage.setItem(THEME_KEY, theme);
}

function toggleTheme() {
  const next = document.body.classList.contains('dark-mode') ? 'light' : 'dark';
  applyTheme(next);
}

// إظهار إشعار Toast مؤقت أسفل يمين الشاشة يختفي بعد 3.5 ثانية
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

// إرجاع تاريخ اليوم بصيغة YYYY-MM-DD
function getTodayStr() {
  return new Date().toISOString().split('T')[0];
}

// حساب أيام التأخير بين تاريخ الاستحقاق وتاريخ الإرجاع (أو تاريخ اليوم)
function calculateDaysLate(dueDateStr, endDateStr = getTodayStr()) {
  const due = new Date(dueDateStr);
  const end = new Date(endDateStr);
  const diffTime = end - due;
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

// تنظيف الـ ISBN من الشرطات والمسافات قبل رسم الباركود
function cleanBarcodeValue(isbn, fallbackId) {
  const cleaned = (isbn || '').replace(/[^0-9A-Za-z]/g, '');
  return cleaned || fallbackId;
}

// ================= إدارة الصلاحيات (RBAC) والتبديل بين التبويبات =================
// تُخفي كل عنصر يحمل كلاس admin-only إذا كان المستخدم Member
function applyRoleUI() {
  const isAdmin = currentUser.role === 'Librarian';
  document.getElementById('currentUserBadge').textContent = `${currentUser.username} (${currentUser.role})`;
  document.querySelectorAll('.admin-only').forEach(el => {
    el.classList.toggle('hidden', !isAdmin);
  });

  // استعادة آخر تبويب مفتوح مع منع العضو من فتح تبويبات المدير
  const savedTab = localStorage.getItem(TAB_KEY) || 'catalogTab';
  const adminTabs = ['membersTab', 'reportsTab'];
  if (!isAdmin && adminTabs.includes(savedTab)) {
    switchTab('catalogTab');
  } else {
    switchTab(savedTab);
  }
}

function switchTab(tabId) {
  localStorage.setItem(TAB_KEY, tabId);
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  document.querySelectorAll('.tab-content').forEach(sec => {
    sec.classList.toggle('active', sec.id === tabId);
  });
}

// ================= الدالة المركزية لتحديث كل شاشات وجداول الموقع =================
function renderAll() {
  updateOverdueStatuses();
  renderKPIs();
  renderCatalog(document.getElementById('searchBookInput').value);
  renderLoans();
  renderReservations();
  renderMembers();
  renderReports();
  populateSelects();
}

// فحص كل الاستعارات غير المرجعة وتحويلها إلى Overdue وحساب الغرامة تلقائياً
function updateOverdueStatuses() {
  db.loans.forEach(loan => {
    if (!loan.returnDate) {
      const daysLate = calculateDaysLate(loan.dueDate);
      if (daysLate > 0) {
        loan.status = 'Overdue';
        loan.fine = daysLate * FINE_PER_DAY;
      } else {
        loan.status = 'Active';
        loan.fine = 0;
      }
    }
  });
}

// تحديث أرقام كروت الإحصائيات الـ 4 الموجودة داخل تبويب Reports & Overdue
function renderKPIs() {
  const totalCopies = db.books.reduce((sum, b) => sum + b.totalCopies, 0);
  const availableCopies = db.books.reduce((sum, b) => sum + b.availableCopies, 0);
  const activeLoans = db.loans.filter(l => !l.returnDate).length;
  const overdueBooks = db.loans.filter(l => !l.returnDate && l.status === 'Overdue').length;

  document.getElementById('kpiTotalCopies').textContent = totalCopies;
  document.getElementById('kpiAvailableCopies').textContent = availableCopies;
  document.getElementById('kpiActiveLoans').textContent = activeLoans;
  document.getElementById('kpiOverdueBooks').textContent = overdueBooks;
}

// ================= تبويب Book Catalog: رسم الجدول + البحث + الباركود + التعديل/الحذف =================
function renderCatalog(query = '') {
  const tbody = document.getElementById('catalogTableBody');
  const q = query.trim().toLowerCase();
  const filtered = db.books.filter(b =>
    b.title.toLowerCase().includes(q) ||
    b.author.toLowerCase().includes(q) ||
    b.isbn.toLowerCase().includes(q) ||
    b.category.toLowerCase().includes(q)
  );

  // إظهار رسالة Empty State إذا لم توجد كتب مطابقة للبحث
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="empty-state">No matching books found.</td></tr>`;
    return;
  }

  const isAdmin = currentUser && currentUser.role === 'Librarian';
  tbody.innerHTML = filtered.map(book => {
    const statusBadge = book.availableCopies > 0
      ? '<span class="badge badge-success">Available</span>'
      : '<span class="badge badge-danger">Out of Stock</span>';

    let actionBtns = '-';
    if (isAdmin) {
      actionBtns = `<button class="btn btn-warning btn-sm" onclick="startEditBook('${book.id}')">Edit</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteBook('${book.id}')">Delete</button>`;
    } else if (book.availableCopies > 0) {
      actionBtns = `<button class="btn btn-primary btn-sm" onclick="requestBorrow('${book.id}')">Request Borrow</button>`;
    }

    return `
      <tr>
        <td>${book.id}</td>
        <td>${book.title}</td>
        <td>${book.author}</td>
        <td>${book.isbn}</td>
        <td>
          <!-- عند الضغط على الباركود المصغر تفتح نافذة المعاينة والطباعة -->
          <div class="barcode-thumb" title="Click to enlarge & print" onclick="openBarcodeModal('${book.id}')">
            <svg id="barcode-${book.id}"></svg>
          </div>
        </td>
        <td>${book.category}</td>
        <td>${book.availableCopies} / ${book.totalCopies}</td>
        <td>${statusBadge}</td>
        <td>${actionBtns}</td>
      </tr>
    `;
  }).join('');

  // توليد الباركود المصغّر داخل كل صف باستخدام مكتبة JsBarcode
  if (typeof JsBarcode === 'function') {
    filtered.forEach(book => {
      const codeVal = cleanBarcodeValue(book.isbn, book.id);
      const svgEl = document.getElementById(`barcode-${book.id}`);
      if (svgEl) {
        try {
          JsBarcode(svgEl, codeVal, {
            format: 'CODE128',
            lineColor: '#000000',
            background: '#ffffff',
            width: 1.2,
            height: 28,
            displayValue: false,
            margin: 2
          });
        } catch (err) {
          console.warn('Barcode error for', book.id, err);
        }
      }
    });
  }
}

// فتح النافذة المنبثقة (Modal) لعرض باركود الكتاب بحجم كبير مع النص للطباعة
function openBarcodeModal(bookId) {
  const book = db.books.find(b => b.id === bookId);
  if (!book) return;
  const codeVal = cleanBarcodeValue(book.isbn, book.id);

  document.getElementById('modalBookTitle').textContent = book.title;
  document.getElementById('modalBookIsbn').textContent = `ISBN: ${book.isbn} | ID: ${book.id}`;
  document.getElementById('barcodeModal').classList.remove('hidden');

  if (typeof JsBarcode === 'function') {
    JsBarcode('#modalBarcodeSvg', codeVal, {
      format: 'CODE128',
      lineColor: '#000000',
      background: '#ffffff',
      width: 2,
      height: 70,
      displayValue: true,
      fontSize: 16,
      margin: 8
    });
  }
}

function closeBarcodeModal() {
  document.getElementById('barcodeModal').classList.add('hidden');
}

// تعبئة فورم إضافة الكتاب ببيانات كتاب حالي للدخول في وضع التعديل (Edit)
function startEditBook(bookId) {
  const book = db.books.find(b => b.id === bookId);
  if (!book) return;
  document.getElementById('editBookId').value = book.id;
  document.getElementById('bookIsbn').value = book.isbn;
  document.getElementById('bookTitle').value = book.title;
  document.getElementById('bookAuthor').value = book.author;
  document.getElementById('bookCategory').value = book.category;
  document.getElementById('bookCopies').value = book.totalCopies;
  document.getElementById('saveBookBtn').textContent = 'Update Book';
  document.getElementById('cancelEditBtn').classList.remove('hidden');
  document.getElementById('bookTitle').focus();
}

// تفريغ الفورم والعودة من وضع التعديل إلى وضع إضافة كتاب جديد
function resetBookForm() {
  document.getElementById('addBookForm').reset();
  document.getElementById('editBookId').value = '';
  document.getElementById('saveBookBtn').textContent = 'Add Book';
  document.getElementById('cancelEditBtn').classList.add('hidden');
}

// حذف كتاب مع منع الحذف لو عليه استعارة نشطة وطلب تأكيد المستخدم (confirm)
function deleteBook(bookId) {
  if (currentUser.role !== 'Librarian') return showToast('Unauthorized action', 'error');
  const hasActiveLoan = db.loans.some(l => l.bookId === bookId && !l.returnDate);
  if (hasActiveLoan) {
    return showToast('Blocked: Cannot delete a book with active loans.', 'error');
  }
  if (!confirm('Are you sure you want to delete this book?')) return;

  db.books = db.books.filter(b => b.id !== bookId);
  saveDB();
  renderAll();
  showToast('Book deleted successfully.');
}

// إرسال طلب استعارة من العضو لكتاب متاح ليظهر في لوحة المدير
function requestBorrow(bookId) {
  if (!currentUser || currentUser.role !== 'Member') return;
  const book = db.books.find(b => b.id === bookId);
  if (!book || book.availableCopies < 1) {
    return showToast('This book is out of stock. Use Reservations tab to join the queue.', 'error');
  }

  // مطابقة اسم المستخدم مع العضو المسجل (أو استخدام GUEST)
  const match = db.members.find(m => m.name.toLowerCase() === currentUser.username.toLowerCase());
  const memberId = match ? match.id : 'GUEST';

  // منع تكرار الطلب لنفس الكتاب
  const duplicate = db.reservations.some(
    r => r.memberId === memberId && r.bookId === bookId && r.status === 'Borrow Request'
  );
  if (duplicate) {
    return showToast('You already sent a borrow request for this book.', 'error');
  }

  db.reservations.push({
    id: `RES-${101 + db.reservations.length}`,
    memberId,
    bookId,
    date: getTodayStr(),
    status: 'Borrow Request'
  });

  saveDB();
  renderAll();
  showToast('Borrow request sent! The Librarian will review and issue your loan.');
}

// ================= تبويب Members: رسم جدول الأعضاء وتغيير الحالة =================
function renderMembers() {
  const tbody = document.getElementById('membersTableBody');
  if (db.members.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No members registered yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = db.members.map(m => {
    const activeCount = db.loans.filter(l => l.memberId === m.id && !l.returnDate).length;
    const badgeClass = m.status === 'Active' ? 'badge-success' : 'badge-danger';
    return `
      <tr>
        <td>${m.id}</td>
        <td>${m.name}</td>
        <td>${m.email}</td>
        <td>${activeCount} / ${MAX_LOANS}</td>
        <td><span class="badge ${badgeClass}">${m.status}</span></td>
        <td>
          <button class="btn btn-warning btn-sm" onclick="toggleMemberStatus('${m.id}')">
            Toggle Status
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

// التبديل بين Active و Suspended للعضو
function toggleMemberStatus(memberId) {
  const member = db.members.find(m => m.id === memberId);
  if (!member) return;
  member.status = member.status === 'Active' ? 'Suspended' : 'Active';
  saveDB();
  renderAll();
  showToast(`Member status updated to ${member.status}.`);
}

// ================= تبويب Borrowing & Returns: الاستعارات والإرجاع وقواعد الـ SRS =================
function renderLoans() {
  const tbody = document.getElementById('loansTableBody');
  const isAdmin = currentUser && currentUser.role === 'Librarian';
  if (db.loans.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${isAdmin ? 9 : 8}" class="empty-state">No loans recorded yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = db.loans.map(l => {
    const member = db.members.find(m => m.id === l.memberId);
    const book = db.books.find(b => b.id === l.bookId);
    let badgeClass = 'badge-warning';
    if (l.status === 'Returned') badgeClass = 'badge-success';
    if (l.status === 'Overdue') badgeClass = 'badge-danger';

    const actionCell = isAdmin
      ? `<td>${!l.returnDate ? `<button class="btn btn-success btn-sm" onclick="returnLoan('${l.id}')">Return</button>` : 'Done'}</td>`
      : '';

    return `
      <tr>
        <td>${l.id}</td>
        <td>${member ? member.name : l.memberId}</td>
        <td>${book ? book.title : l.bookId}</td>
        <td>${l.issueDate}</td>
        <td>${l.dueDate}</td>
        <td>${l.returnDate || '-'}</td>
        <td>${l.fine} EGP</td>
        <td><span class="badge ${badgeClass}">${l.status}</span></td>
        ${actionCell}
      </tr>
    `;
  }).join('');
}

// المنطق المركزي لإصدار استعارة (يُستخدم في فورم الاستعارة وتحويل الحجز إلى استعارة)
function issueLoanLogic(memberId, bookId, days = 14) {
  const member = db.members.find(m => m.id === memberId);
  const book = db.books.find(b => b.id === bookId);
  if (!member || !book) {
    showToast('Invalid member or book selected.', 'error');
    return false;
  }
  if (member.status === 'Suspended') {
    showToast('Blocked: Member account is Suspended.', 'error');
    return false;
  }
  const activeLoans = db.loans.filter(l => l.memberId === memberId && !l.returnDate);
  if (activeLoans.length >= MAX_LOANS) {
    showToast(`Blocked: Member reached max limit (${MAX_LOANS} books).`, 'error');
    return false;
  }
  if (activeLoans.some(l => l.status === 'Overdue')) {
    showToast('Blocked: Member has unreturned overdue books.', 'error');
    return false;
  }
  if (book.availableCopies < 1) {
    showToast('Blocked: No available copies left.', 'error');
    return false;
  }

  const issueDate = new Date();
  const dueDate = new Date(issueDate);
  dueDate.setDate(dueDate.getDate() + days);

  db.loans.push({
    id: `LN-${101 + db.loans.length}`,
    memberId,
    bookId,
    issueDate: issueDate.toISOString().split('T')[0],
    dueDate: dueDate.toISOString().split('T')[0],
    returnDate: null,
    fine: 0,
    status: 'Active'
  });

  book.availableCopies -= 1; // خصم نسخة من المتاح
  return true;
}

// إرجاع الكتاب + حساب الغرامة + إشعار FIFO لأول حجز منتظر على نفس الكتاب
function returnLoan(loanId) {
  const loan = db.loans.find(l => l.id === loanId);
  if (!loan || loan.returnDate) return;

  const returnDate = getTodayStr();
  const daysLate = calculateDaysLate(loan.dueDate, returnDate);
  loan.returnDate = returnDate;
  loan.fine = daysLate * FINE_PER_DAY;
  loan.status = 'Returned';

  const book = db.books.find(b => b.id === loan.bookId);
  if (book && book.availableCopies < book.totalCopies) {
    book.availableCopies += 1;
  }

  // تطبيق قاعدة FIFO: أول عضو في طابور الحجز يتغير طلبه إلى Ready for Pickup
  const nextRes = db.reservations.find(r => r.bookId === loan.bookId && r.status === 'Pending');
  if (nextRes) {
    nextRes.status = 'Ready for Pickup';
    showToast(`FIFO Notice: Reservation ${nextRes.id} is now Ready for Pickup!`, 'success');
  }

  saveDB();
  renderAll();
  showToast(`Book returned. Fine: ${loan.fine} EGP.`);
}

// ================= تبويب Reservations: عرض الحجوزات والموافقة والتحويل لاستعارة =================
function renderReservations() {
  const tbody = document.getElementById('reservationsTableBody');
  if (db.reservations.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No reservations found.</td></tr>`;
    return;
  }

  const isAdmin = currentUser && currentUser.role === 'Librarian';

  tbody.innerHTML = db.reservations.map(r => {
    const member = db.members.find(m => m.id === r.memberId);
    const book = db.books.find(b => b.id === r.bookId);
    let badgeClass = 'badge-warning';
    if (r.status === 'Approved') badgeClass = 'badge-success';
    if (r.status === 'Fulfilled' || r.status === 'Ready for Pickup' || r.status === 'Borrow Request') badgeClass = 'badge-info';
    if (r.status === 'Cancelled' || r.status === 'Rejected') badgeClass = 'badge-danger';

    // الأزرار المتاحة حسب حالة الحجز ودور المستخدم
    let actions = '-';
    if (r.status === 'Pending' || r.status === 'Ready for Pickup') {
      const approveBtn = isAdmin
        ? `<button class="btn btn-success btn-sm" onclick="approveReservation('${r.id}')">Approve</button> `
        : '';
      const cancelBtn = `<button class="btn btn-danger btn-sm" onclick="cancelReservation('${r.id}')">Cancel</button>`;
      actions = approveBtn + cancelBtn;
    } else if (r.status === 'Borrow Request') {
      actions = isAdmin
        ? `<button class="btn btn-primary btn-sm" onclick="convertReservationToLoan('${r.id}')">Issue Loan</button>
           <button class="btn btn-danger btn-sm" onclick="cancelReservation('${r.id}')">Cancel</button>`
        : `<button class="btn btn-danger btn-sm" onclick="cancelReservation('${r.id}')">Cancel</button>`;
    } else if (r.status === 'Approved' && isAdmin) {
      actions = `<button class="btn btn-primary btn-sm" onclick="convertReservationToLoan('${r.id}')">Issue Loan</button>`;
    }

    return `
      <tr>
        <td>${r.id}</td>
        <td>${member ? member.name : r.memberId}</td>
        <td>${book ? book.title : r.bookId}</td>
        <td>${r.date}</td>
        <td><span class="badge ${badgeClass}">${r.status}</span></td>
        <td>${actions}</td>
      </tr>
    `;
  }).join('');
}

function approveReservation(resId) {
  if (currentUser.role !== 'Librarian') return showToast('Only Librarian can approve.', 'error');
  const res = db.reservations.find(r => r.id === resId);
  if (!res) return;
  res.status = 'Approved';
  saveDB();
  renderAll();
  showToast(`Reservation ${res.id} approved.`);
}

// تحويل الحجز المعتمد إلى استعارة نشطة وتغيير حالة الحجز إلى Fulfilled
function convertReservationToLoan(resId) {
  if (currentUser.role !== 'Librarian') return;
  const res = db.reservations.find(r => r.id === resId);
  if (!res) return;

  if (issueLoanLogic(res.memberId, res.bookId, 14)) {
    res.status = 'Fulfilled';
    saveDB();
    renderAll();
    showToast(`Reservation ${res.id} converted to an active loan!`);
  }
}

function cancelReservation(resId) {
  if (!confirm('Cancel this reservation?')) return;
  const res = db.reservations.find(r => r.id === resId);
  if (!res) return;
  res.status = 'Cancelled';
  saveDB();
  renderAll();
  showToast('Reservation cancelled.');
}

// ================= تبويب Reports & Overdue: عرض جدول التأخير والغرامات =================
function renderReports() {
  const tbody = document.getElementById('reportsTableBody');
  if (db.loans.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No overdue or loan records to report.</td></tr>`;
    return;
  }

  tbody.innerHTML = db.loans.map(l => {
    const member = db.members.find(m => m.id === l.memberId);
    const book = db.books.find(b => b.id === l.bookId);
    const daysLate = calculateDaysLate(l.dueDate, l.returnDate || getTodayStr());
    const badgeClass = l.status === 'Overdue' ? 'badge-danger' : (l.status === 'Returned' ? 'badge-success' : 'badge-warning');
    return `
      <tr>
        <td>${l.id}</td>
        <td>${member ? member.name : l.memberId}</td>
        <td>${book ? book.title : l.bookId}</td>
        <td>${l.dueDate}</td>
        <td>${daysLate}</td>
        <td>${l.fine} EGP</td>
        <td><span class="badge ${badgeClass}">${l.status}</span></td>
      </tr>
    `;
  }).join('');
}

// ================= ملء القوائم المنسدلة (Selects) في تبويبي الاستعارة والحجز =================
function populateSelects() {
  const memberOptions = db.members.map(m => `<option value="${m.id}">${m.id} - ${m.name} (${m.status})</option>`).join('');
  const bookOptions = db.books.map(b => `<option value="${b.id}">${b.title} (Avail: ${b.availableCopies})</option>`).join('');

  document.getElementById('loanMemberSelect').innerHTML = memberOptions;
  document.getElementById('loanBookSelect').innerHTML = bookOptions;
  document.getElementById('reserveBookSelect').innerHTML = bookOptions;

  const reserveMemberSelect = document.getElementById('reserveMemberSelect');
  reserveMemberSelect.innerHTML = memberOptions;

  // لو المستخدم الحالي Member: اقفل قائمة الأعضاء في فورم الحجز على اسمه فقط
  if (currentUser && currentUser.role === 'Member') {
    const match = db.members.find(m => m.name.toLowerCase() === currentUser.username.toLowerCase());
    if (match) {
      reserveMemberSelect.value = match.id;
    } else {
      reserveMemberSelect.innerHTML = `<option value="GUEST">${currentUser.username} (Member)</option>`;
    }
    reserveMemberSelect.disabled = true;
  } else {
    reserveMemberSelect.disabled = false;
  }
}

// ================= ربط أحداث الواجهة (Event Listeners) =================
document.getElementById('darkModeBtn').addEventListener('click', toggleTheme);
document.getElementById('loginDarkToggle').addEventListener('click', toggleTheme);
document.getElementById('cancelEditBtn').addEventListener('click', resetBookForm);
document.getElementById('closeModalBtn').addEventListener('click', closeBarcodeModal);
document.getElementById('printBarcodeBtn').addEventListener('click', () => window.print());
// إغلاق نافذة الباركود عند الضغط خارج الصندوق الأبيض
document.getElementById('barcodeModal').addEventListener('click', e => {
  if (e.target.id === 'barcodeModal') closeBarcodeModal();
});

// حدث تسجيل الدخول مع التحقق من اسم المستخدم وكلمة المرور حسب الدور
document.getElementById('loginForm').addEventListener('submit', e => {
  e.preventDefault();
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;
  const role = document.getElementById('roleSelect').value;

  if (!username || !password) return;

  // التحقق من بيانات مدير المكتبة (Librarian)
  if (role === 'Librarian') {
    if (username.toLowerCase() !== ADMIN_USERNAME || password !== ADMIN_PASSWORD) {
      return showToast('Invalid Admin username or password!', 'error');
    }
  }

  // التحقق من كلمة المرور الموحدة لجميع الأعضاء (Member)
  if (role === 'Member') {
    if (password !== MEMBER_PASSWORD) {
      return showToast('Invalid Member password!', 'error');
    }
  }

  currentUser = { username, role };
  saveSession(currentUser);
  document.getElementById('loginForm').reset();
  document.getElementById('loginScreen').classList.add('hidden');
  document.getElementById('appScreen').classList.remove('hidden');
  applyRoleUI();
  renderAll();
  showToast(`Welcome, ${username}!`);
});

// حدث تسجيل الخروج (مسح الجلسة والتبويب المحفوظ والرجوع لشاشة الدخول)
document.getElementById('logoutBtn').addEventListener('click', () => {
  currentUser = null;
  saveSession(null);
  localStorage.removeItem(TAB_KEY);
  document.getElementById('loginForm').reset();
  document.getElementById('appScreen').classList.add('hidden');
  document.getElementById('loginScreen').classList.remove('hidden');
  showToast('Logged out successfully.');
});

// حدث إعادة ضبط البيانات إلى الوضع الافتراضي
document.getElementById('resetDataBtn').addEventListener('click', () => {
  if (!confirm('Reset all library data to default demo records?')) return;
  db = structuredClone(defaultData);
  saveDB();
  renderAll();
  showToast('Demo data has been reset.');
});

// ربط أزرار التبويبات للتنقل بين أقسام الموقع
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// البحث الفوري داخل جدول الكتب أثناء الكتابة
document.getElementById('searchBookInput').addEventListener('input', e => {
  renderCatalog(e.target.value);
});

// ================= جلب بيانات الكتاب تلقائياً من Open Library API (زرار Fetch by ISBN في Book Catalog) =================
document.getElementById('fetchIsbnBtn').addEventListener('click', async () => {
  const isbnInput = document.getElementById('bookIsbn');
  const rawIsbn = isbnInput.value.trim().replace(/[^0-9Xx]/g, '');

  if (!rawIsbn) {
    return showToast('Please enter a valid ISBN first.', 'error');
  }

  const btn = document.getElementById('fetchIsbnBtn');
  const originalText = btn.textContent;
  btn.textContent = 'Fetching...';
  btn.disabled = true;

  try {
    const response = await fetch(
      `https://openlibrary.org/api/books?bibkeys=ISBN:${rawIsbn}&format=json&jscmd=data`
    );
    if (!response.ok) throw new Error('Network error');

    const data = await response.json();
    const bookData = data[`ISBN:${rawIsbn}`];

    if (!bookData) {
      return showToast('Book not found for this ISBN.', 'error');
    }

    document.getElementById('bookTitle').value = bookData.title || '';

    const authors = (bookData.authors || []).map(a => a.name).join(', ');
    document.getElementById('bookAuthor').value = authors || 'Unknown Author';

    const category =
      bookData.subjects && bookData.subjects.length > 0
        ? bookData.subjects[0].name
        : 'General';
    document.getElementById('bookCategory').value = category;

    if (!document.getElementById('bookCopies').value) {
      document.getElementById('bookCopies').value = 1;
    }

    showToast('Book details fetched successfully from Open Library!');
  } catch (err) {
    showToast('Failed to fetch book data. Check your internet connection.', 'error');
  } finally {
    btn.textContent = originalText;
    btn.disabled = false;
  }
});

// حدث حفظ كتاب جديد أو تحديث كتاب موجود (مع منع تكرار الـ ISBN والتحقق من النسخ المستعارة)
document.getElementById('addBookForm').addEventListener('submit', e => {
  e.preventDefault();
  const editId = document.getElementById('editBookId').value;
  const title = document.getElementById('bookTitle').value.trim();
  const author = document.getElementById('bookAuthor').value.trim();
  const isbn = document.getElementById('bookIsbn').value.trim();
  const category = document.getElementById('bookCategory').value.trim();
  const totalCopies = parseInt(document.getElementById('bookCopies').value, 10);

  if (totalCopies < 1) return showToast('Copies must be at least 1.', 'error');

  // منع تكرار الـ ISBN مع السماح بحفظ نفس الـ ISBN للكتاب الجاري تعديله
  const duplicateIsbn = db.books.some(b => b.isbn.toLowerCase() === isbn.toLowerCase() && b.id !== editId);
  if (duplicateIsbn) {
    return showToast('Blocked: A book with this ISBN already exists.', 'error');
  }

  if (editId) {
    const book = db.books.find(b => b.id === editId);
    if (book) {
      const borrowedCount = book.totalCopies - book.availableCopies;
      if (totalCopies < borrowedCount) {
        return showToast(`Blocked: Total copies cannot be less than borrowed copies (${borrowedCount}).`, 'error');
      }
      book.title = title;
      book.author = author;
      book.isbn = isbn;
      book.category = category;
      book.totalCopies = totalCopies;
      book.availableCopies = totalCopies - borrowedCount;
      showToast('Book updated successfully.');
    }
  } else {
    const newBook = {
      id: `BK-${Date.now().toString().slice(-3)}`,
      title, author, isbn, category,
      totalCopies,
      availableCopies: totalCopies
    };
    db.books.push(newBook);
    showToast('Book added to catalog.');
  }

  saveDB();
  resetBookForm();
  renderAll();
});

// حدث تسجيل عضو جديد (تبويب Members)
document.getElementById('addMemberForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = document.getElementById('memberName').value.trim();
  const email = document.getElementById('memberEmail').value.trim();
  const newMember = {
    id: `MEM-${101 + db.members.length}`,
    name, email, status: 'Active'
  };
  db.members.push(newMember);
  saveDB();
  e.target.reset();
  renderAll();
  showToast(`Registered ${newMember.id}.`);
});

// حدث إصدار استعارة جديدة (تبويب Borrowing & Returns)
document.getElementById('issueLoanForm').addEventListener('submit', e => {
  e.preventDefault();
  const memberId = document.getElementById('loanMemberSelect').value;
  const bookId = document.getElementById('loanBookSelect').value;
  const days = parseInt(document.getElementById('loanDaysInput').value, 10) || 14;

  if (issueLoanLogic(memberId, bookId, days)) {
    saveDB();
    renderAll();
    showToast('Loan issued successfully.');
  }
});

// حدث إرسال طلب حجز جديد مع منع حجز الكتب المتاحة ومنع التكرار المعلّق
document.getElementById('reserveBookForm').addEventListener('submit', e => {
  e.preventDefault();
  const memberId = document.getElementById('reserveMemberSelect').value;
  const bookId = document.getElementById('reserveBookSelect').value;

  // منع الحجز لو الكتاب متاح للاستعارة المباشرة (FR-5.1 / BR-4)
  const book = db.books.find(b => b.id === bookId);
  if (book && book.availableCopies > 0) {
    return showToast('Blocked: This book is available to borrow directly. Reservations are only for out-of-stock books.', 'error');
  }

  const duplicate = db.reservations.some(r => r.memberId === memberId && r.bookId === bookId && r.status === 'Pending');
  if (duplicate) {
    return showToast('Already reserved: Pending reservation exists for this book.', 'error');
  }

  db.reservations.push({
    id: `RES-${101 + db.reservations.length}`,
    memberId,
    bookId,
    date: getTodayStr(),
    status: 'Pending'
  });
  saveDB();
  renderAll();
  showToast('Reservation submitted! Waiting for Librarian approval.');
});

// حدث تصدير تقرير الاستعارات والغرامات كملف CSV (زرار Export CSV Report في تبويب التقارير)
document.getElementById('exportCsvBtn').addEventListener('click', () => {
  const headers = ['Loan ID,Member ID,Book ID,Issue Date,Due Date,Return Date,Fine (EGP),Status'];
  const rows = db.loans.map(l =>
    `${l.id},${l.memberId},${l.bookId},${l.issueDate},${l.dueDate},${l.returnDate || ''},${l.fine},${l.status}`
  );
  const csvContent = headers.concat(rows).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Library_Report.csv';
  link.click();
  URL.revokeObjectURL(url);
  showToast('CSV Report exported.');
});

// ================= التشغيل التلقائي عند تحميل أو Refresh الصفحة =================
(function init() {
  // استعادة الوضع الليلي أو الفاتح المحفوظ
  applyTheme(localStorage.getItem(THEME_KEY) || 'light');
  // لو المستخدم مسجّل دخول سابقاً يدخله مباشرة على آخر تبويب بدون طلب Login تاني
  if (currentUser) {
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('appScreen').classList.remove('hidden');
    applyRoleUI();
    renderAll();
  }
})();
