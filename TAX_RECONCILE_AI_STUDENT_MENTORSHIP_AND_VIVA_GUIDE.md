# Tax Reconcile AI: Master Technical Mentorship & Viva Defense Guide
**Role Focus:** Senior Frontend Engineer & Full-Stack System Architect  
**Student Specialization:** B.Tech Computer Science (AI & ML)  
**Primary Project Responsibility:** Frontend Architecture, UI/UX Engineering & API Integration  
**Repository:** [https://github.com/chitranshi05/TaxReconcile-AI](https://github.com/chitranshi05/TaxReconcile-AI)  

---

# PART 1: UNDERSTAND THE COMPLETE PROJECT

### 1. The Core Real-World Example
Imagine you run a medium-sized company in India. Every month:
1. Your company bank account generates a **Bank Statement** (PDF or CSV) showing every rupee that entered or left your account (e.g., customer deposits, supplier payments, bank interest, UPI charges).
2. Your accountant records transactions in your internal accounting software (like Tally, QuickBooks, or Zoho Books), known as the **Internal Ledger** or **Purchase/Sales Register**.
3. At the end of the month, your accountant must sit down with both sheets and match them line by line:
   - *"Did Supplier A really receive the ₹45,000 we recorded in the books on April 4th?"*
   - *"Why did the bank deduct ₹50,000 on April 12th that is nowhere to be found in our ledger?"*
   - *"Why did a client deposit ₹2,00,000 in cash in a single day, and does that violate Indian Income Tax Section 269ST?"*

### 2. The Traditional Problem
In a real enterprise with 5,000 to 50,000 transactions per month:
- **Manual Spreadsheet Fatigue:** Accountants spend 3 to 7 working days writing `VLOOKUP`, `INDEX(MATCH)`, or conditional formatting rules in Microsoft Excel.
- **Timing Differences:** You might issue a vendor cheque on Friday (recorded in your ledger on April 5th), but the bank clears it on Tuesday (recorded by the bank on April 9th). Exact-date lookups in Excel fail completely.
- **Narrative Discrepancies:** Your ledger description says *"Payment to Cloud Server Provider"*, but the bank statement says *"ACH DEBIT AWS EMEA 991204"*. Simple text matches fail.
- **Duplicate & Fraud Blindspots:** An invoice processed twice under different descriptions or repeated round-figure transactions (e.g., structuring ₹49,999 transfers to evade reporting) slip past human review.
- **Tax Law Penalties:** In India, business cash expenditures exceeding ₹10,000 per transaction (Section 40A(3)) are disallowed, and single-day cash receipts exceeding ₹2,00,000 (Section 269ST) attract a 100% penalty. Manual auditors routinely miss these threshold violations.

### 3. Our Proposed Solution: Tax Reconcile AI
**Tax Reconcile AI** is an automated web platform that:
1. **Ingests Arbitrary Files:** Takes CSV and Excel statements without requiring the user to reformat columns. It automatically detects dates, descriptions, debits, credits, and balances.
2. **Executes Multi-Pass Algorithmic Reconciliation:** Matches transactions through a 4-tier waterfall algorithm (Exact Date/Amount $\rightarrow$ Amount Match with Date Tolerance $\rightarrow$ Amount Discrepancy Diagnostics $\rightarrow$ Unreconciled Breaks).
3. **Screens for Statistical Anomalies:** Uses non-parametric Interquartile Range (IQR) bounds to surface statistical amount outliers, identifies repeated round-sum structuring, and flags high-frequency transaction bursts.
4. **Enforces Indian Statutory Tax Rules:** Automatically audits records against Indian Income Tax provisions (Section 80C, 80D, 80CCD, 269ST cash caps, 40A(3) expenditure limits, and TDS Form 26AS cross-reconciliations).
5. **Provides an Editorial Visual Cockpit:** A responsive, dark-mode dashboard built with React 19, TypeScript, and Vite that allows auditors to inspect raw schemas, examine ledger lines, adjust matching tolerances, and export compliance reports.

---

# PART 2: SYSTEM ARCHITECTURE & DATA FLOW

### System Architecture Diagram
```mermaid
flowchart TD
    subgraph Client ["Frontend Presentation Layer (React 19 + TypeScript + Vite)"]
        UI["UI Pages: Dashboard, Documents, Ledger, Reconcile, Anomalies, Reports"]
        State["Client State: Hooks (useState, useEffect, useCallback) + localStorage Cache"]
        ClientAPI["Centralized API Client (apiClient.ts) + JWT Interceptor"]
        UI --> State
        State --> ClientAPI
    end

    subgraph Gateway ["HTTP / REST Network Boundary"]
        Proxy["Vite Dev Reverse Proxy (Port 5173 /api -> 127.0.0.1:8000)"]
        ClientAPI -->|HTTP JSON / multipart/form-data with Bearer Token| Proxy
    end

    subgraph Backend ["Backend API Layer (FastAPI + Uvicorn Python 3.12)"]
        AuthRouter["/api/auth (Login, Register, /me - Argon2id & PyJWT)"]
        DocRouter["/api/documents (Upload, Inspect, Process, Delete, Transactions)"]
        RecRouter["/api/reconciliation (4-Tier Heuristic Matching Engine)"]
        AnomRouter["/api/anomalies (IQR Outlier & Duplicate Hash Detectors)"]
        TaxRouter["/api/tax-validation (Indian Income Tax Statutory Rule Engine)"]
        Proxy --> AuthRouter
        Proxy --> DocRouter
        Proxy --> RecRouter
        Proxy --> AnomRouter
        Proxy --> TaxRouter
    end

    subgraph Storage ["Persistence Layer (MongoDB + Local Disk)"]
        UploadsDisk[("Disk: uploads/ (UUID-prefixed Raw Files)")]
        MongoUsers[("MongoDB: users")]
        MongoDocs[("MongoDB: documents")]
        MongoTxns[("MongoDB: transactions")]
        MongoRecs[("MongoDB: reconciliations")]
        MongoAudit[("MongoDB: audit_logs")]

        AuthRouter --> MongoUsers
        DocRouter --> UploadsDisk
        DocRouter --> MongoDocs
        DocRouter --> MongoTxns
        RecRouter --> MongoTxns
        RecRouter --> MongoRecs
        AnomRouter --> MongoTxns
        TaxRouter --> MongoTxns
        AuthRouter --> MongoAudit
        DocRouter --> MongoAudit
    end
```

### End-to-End Walkthrough: What Happens When a User Uploads and Reconciles?

#### Step 1: Uploading a Bank Statement
1. The user drags a CSV file onto [`UploadPanel.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/components/UploadPanel.tsx).
2. The frontend wraps the binary file in a `FormData` object and attaches the JWT `Authorization: Bearer <token>`.
3. `POST /api/documents/upload` streams the file to the backend `uploads/` directory with a unique UUID prefix, creates an entry in MongoDB's `documents` collection with status `"UPLOADED"`, and records an audit log.
4. The frontend updates its UI table and displays an upload success badge.

#### Step 2: Ingestion & Transaction Extraction
1. The user clicks **Process** on the document row.
2. `POST /api/documents/{id}/process` triggers `csv_processor.py`:
   - `column_mapper.py` matches headers against accounting aliases (`"Posting Date"` $\rightarrow$ `date`, `"Withdrawal"` $\rightarrow$ `debit`).
   - `data_validator.py` sanitizes numbers (stripping `₹`, commas, negative parentheses `(100)` $\rightarrow$ `-100`).
   - `transaction_saver.py` assigns UUIDs to every valid row and writes them in a single batch to MongoDB's `transactions` collection.
   - The document status in MongoDB updates to `"PROCESSED"`.

#### Step 3: Running Reconciliation
1. On [`ReconciliationPage.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/pages/ReconciliationPage.tsx), the user selects two processed documents (e.g., Bank Statement vs. Internal Ledger), sets a date tolerance (e.g., 2 days) and an amount tolerance (e.g., ₹0.00), and clicks **Run Reconciliation**.
2. `POST /api/reconciliation` loads transactions for both files from MongoDB into memory.
3. `reconciliation_engine.py` executes the 4-pass algorithm, classifies items into `MATCHED`, `POTENTIAL_MATCH`, `AMOUNT_MISMATCH`, `BANK_ONLY`, and `LEDGER_ONLY`, stores the summary in MongoDB's `reconciliations` collection, and returns the result to the frontend.
4. The frontend renders the match percentage card, discrepancy breakdown, and transaction pair list.

---

# PART 3: FRONTEND ARCHITECTURE & CODE IMPLEMENTATION

### A. Core Architectural Concepts
- **What is React?** A declarative, component-based JavaScript library for building interactive user interfaces. Instead of manually manipulating the DOM using `document.getElementById()`, you declare what the UI should look like for a given state, and React efficiently renders and updates only the changed components.
- **Why React for this project?** Financial dashboards require real-time feedback (file upload progress, instant text filtering across thousands of ledger lines, tolerance slider adjustments). React's component state model makes this seamless.
- **What is a Single Page Application (SPA)?** A web app that loads a single HTML document (`index.html`) and dynamically updates the page content as the user interacts with it, without reloading the entire page from the server on every click.
- **Why Vite instead of Create React App?** Vite uses native browser ES Modules (ESM) and an ultra-fast Go-based bundler (esbuild) during development. Hot Module Replacement (HMR) takes under 50 milliseconds, and production bundling via Rollup creates compact chunks (our total bundle is only 310 kB).
- **Why TypeScript instead of plain JavaScript?** Accounting software cannot tolerate runtime type coercion bugs (e.g., `"1000" + 500 = "1000500"` instead of `1500`). TypeScript enforces strict interfaces (`DocumentListItem`, `ReconciliationResult`, `TokenResponse`) at compile time. Our build passes with **zero** type warnings.

---

### B. Deep Dive: Every Frontend File Explained

#### 1. `frontend/src/components/UploadPanel.tsx`
- **Purpose:** The file dropzone for statement ingestion.
- **How it works:** Implements HTML5 Drag and Drop events (`onDragOver`, `onDragLeave`, `onDrop`) and a hidden `<input type="file">`.
- **Key Functions:**
  - `handleDrop(e)`: Extracts `e.dataTransfer.files[0]`, calls `e.preventDefault()`, and triggers `submitFile()`.
  - `submitFile(file)`: Sets state to `'uploading'`, calls `uploadDocument(file)` from `services/documents.ts`, sets state to `'success'`, and notifies parent via `onUploaded()`.
- **Presentation Script:**
  > *"I built `UploadPanel.tsx` with full drag-and-drop support and native file browsing. When a user drops a file, I prevent the browser's default behavior, construct a multipart request, and trigger our API client while providing visual feedback for uploading, success, and error states."*

#### 2. `frontend/src/components/DocumentsTable.tsx`
- **Purpose:** Interactive tabular repository for all uploaded statements.
- **How it works:** Displays format badges, processing statuses (`UPLOADED`, `PROCESSED`, `FAILED`), and row actions.
- **Key Functions:**
  - `handleProcessClick(docId)`: Calls `processDocument(docId)`, which extracts transactions into MongoDB.
  - `handleInspectClick(docId)`: Invokes `inspectDocument(docId)` and opens the slide-over inspector modal.
  - `handleDelete(docId)`: Calls `deleteDocument(docId)` to delete the file on the backend and update the local UI.
- **Presentation Script:**
  > *"The DocumentsTable component serves as the document lifecycle hub. It gives auditors immediate access to Inspect raw schemas, Process files into transactions, or Delete records across both client and server."*

#### 3. `frontend/src/components/DocumentInspectModal.tsx`
- **Purpose:** Slide-over modal to inspect sheets, columns, and sample row validations before full processing.
- **How it works:** Controlled by `isOpen`/`data` props. Renders sheet statistics, detected column headers, and formatted sample rows.

#### 4. `frontend/src/components/ProcessingPipeline.tsx`
- **Purpose:** Visual 4-step progress stepper (Upload $\rightarrow$ Inspect $\rightarrow$ Extract $\rightarrow$ Reconcile).
- **How it works:** Takes an active step integer (`currentStep: 1 | 2 | 3 | 4`) and dynamically applies CSS classes (`is-complete`, `is-active`, `is-pending`).

#### 5. `frontend/src/components/StatCards.tsx` & `ActivityFeed.tsx`
- **StatCards:** Displays metrics like Total Documents, Extracted Transactions, and Invalid Rows using CSS grid cards.
- **ActivityFeed:** Iterates over documents chronologically to show recent activity with status indicators.

#### 6. `frontend/src/components/Sidebar.tsx` & `TopBar.tsx`
- **Sidebar:** Navigation rail handling page switches (`onNavigate(pageId)`) and logout triggers.
- **TopBar:** Global header rendering system health (`healthy` / `unhealthy`), active route breadcrumbs, and live ISO timecodes via `Timecode.tsx`.

#### 7. `frontend/src/pages/DashboardPage.tsx`
- **Purpose:** High-level dashboard displaying telemetry, quick-start shortcuts, and latest file states.
- **How it works:** Loads documents using `fetchDocuments()`, computes metrics, and manages the active ingestion pipeline step.

#### 8. `frontend/src/pages/DocumentsPage.tsx`
- **Purpose:** Dedicated document management page containing the `UploadPanel` and `DocumentsTable`.

#### 9. `frontend/src/pages/TransactionsPage.tsx`
- **Purpose:** Searchable financial ledger.
- **How it works:** Provides a document selector dropdown. When selected, calls `getDocumentTransactions(docId)`. Users can filter transactions in real time by merchant, description, or amount.

#### 10. `frontend/src/pages/ReconciliationPage.tsx`
- **Purpose:** Matching console where users pick two statements, set day and amount tolerances, and run the matching engine.
- **How it works:** Calls `runReconciliation()`, calculates match ratios, and separates results into Matched Pairs, Bank-Only, and Ledger-Only tables.

#### 11. `frontend/src/pages/AnomaliesPage.tsx`
- **Purpose:** Fraud and irregularity audit page.
- **How it works:** Connects to `getDocumentAnomalies(docId)` and `getDocumentDuplicates(docId)`. Renders IQR statistical outlier amounts, repeated round amounts, frequency bursts, and duplicate clusters.

#### 12. `frontend/src/pages/ReportsPage.tsx` & `SettingsPage.tsx`
- **ReportsPage:** Summarizes reconciliation runs and validates Indian tax rules (Section 80C, 80D, 269ST).
- **SettingsPage:** Allows switching visual themes (Obsidian dark vs. editorial light) and testing API server connectivity.

#### 13. `frontend/src/services/apiClient.ts`
- **Purpose:** Centralized HTTP request engine wrapping native `fetch()`.
- **How it works:**
  - Reads `VITE_API_BASE_URL` (defaults to `http://127.0.0.1:8000`).
  - Automatically injects `Authorization: Bearer <token>` from `localStorage`.
  - Automatically parses JSON error payloads.
  - Automatically clears auth tokens and redirects if a 401 Unauthorized status is returned.

#### 14. `frontend/src/services/documents.ts`
- **Purpose:** API abstraction layer for all document and reconciliation operations. Contains typed async functions (`uploadDocument`, `fetchDocuments`, `processDocument`, `runReconciliation`, etc.).

---

### C. Master React Concepts with Project Code Examples

| Concept | Explanation in Plain English | Real Code Snippet in Tax Reconcile AI | Viva Defense Question |
|---|---|---|---|
| **Props** | Read-only input arguments passed from a parent component to configure child components. | In [`DocumentsTable.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/components/DocumentsTable.tsx):<br>`<StatusBadge status={doc.status} />` | *"Can a child component modify its own props?"*<br>**Answer:** No. Props are strictly immutable. Only the parent can pass new values down. |
| **State (`useState`)** | An internal memory store inside a component that, when updated, triggers a re-render. | In [`UploadPanel.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/components/UploadPanel.tsx):<br>`const [uploadState, setUploadState] = useState<UploadState>('idle')` | *"Why not use a standard JavaScript variable instead of `useState`?"*<br>**Answer:** Modifying a regular variable does not notify React to re-render the DOM. `useState` triggers an efficient virtual DOM diff and re-render. |
| **Side Effects (`useEffect`)** | A hook that executes code in response to component lifecycle events (mount, update, unmount). | In [`DocumentsPage.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/pages/DocumentsPage.tsx):<br>`useEffect(() => { refreshDocuments() }, [refreshDocuments])` | *"What happens if you leave the dependency array empty `[]`?"*<br>**Answer:** The effect runs only once when the component mounts, similar to `componentDidMount`. |
| **Memoization (`useCallback`)** | Caches a function definition between renders so child components don't re-render unnecessarily. | In [`DocumentsPage.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/pages/DocumentsPage.tsx):<br>`const refreshDocuments = useCallback(async () => { ... }, [onDocumentsChange])` | *"Why is `useCallback` important here?"*<br>**Answer:** Without it, `refreshDocuments` creates a new function reference on every render, causing infinite loops inside `useEffect`. |
| **Conditional Rendering** | Dynamically rendering different JSX elements based on boolean expressions. | In [`UploadPanel.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/components/UploadPanel.tsx):<br>`{isUploading ? <UploadingState /> : <DefaultState />}` | *"What are the two common ways to conditionally render in React?"*<br>**Answer:** Ternary operators (`condition ? <A/> : <B/>`) and logical AND short-circuiting (`condition && <A/>`). |
| **List Keys (`key`)** | A unique string identifier assigned to sibling elements in a list. | In [`DocumentsTable.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/components/DocumentsTable.tsx):<br>`{filteredDocs.map(doc => <tr key={doc.document_id}>...</tr>)}` | *"Why should you avoid using array index `(index)` as the `key` prop?"*<br>**Answer:** If items are re-ordered, filtered, or deleted, index keys confuse React's diffing algorithm and lead to UI state bugs. |

---

# PART 4: FRONTEND-BACKEND COMMUNICATION

### 1. Networking Fundamentals Explained
- **API (Application Programming Interface):** A contract specifying how two software programs talk to each other over a network.
- **REST (Representational State Transfer):** An architectural style using standard HTTP verbs (`GET`, `POST`, `PUT`, `DELETE`) operating on stateless resource URIs (e.g., `/api/documents/{id}`).
- **JSON (JavaScript Object Notation):** A lightweight text format for serializing key-value pairs (`{"document_id": "123", "status": "UPLOADED"}`).
- **FormData & Multipart:** When sending plain JSON, HTTP sets `Content-Type: application/json`. However, binary files (like PDFs or CSVs) cannot be sent as raw JSON. We use `FormData`, which the browser packages as `multipart/form-data` with automatic boundary strings.
- **CORS (Cross-Origin Resource Sharing):** A browser security mechanism that blocks web pages from making requests to a different domain/port. In local development, our frontend runs on `localhost:5173` and backend runs on `127.0.0.1:8000`. We solved this using **Vite's reverse proxy** in [`vite.config.ts`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/vite.config.ts), forwarding `/api` calls directly to port 8000.

### 2. Actual API Endpoints Used by the Frontend

| HTTP Method | API Path | Request Payload / Params | Return Type | Frontend Component / Page |
|---|---|---|---|---|
| `POST` | `/api/auth/login` | `{ email, password }` | `TokenResponse` (`access_token`) | [`LoginPage.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/pages/LoginPage.tsx) |
| `GET` | `/api/auth/me` | *Headers: Bearer JWT* | `UserResponse` (`id`, `name`, `role`) | [`App.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/App.tsx) |
| `POST` | `/api/documents/upload` | `FormData` (`file: Binary`) | `DocumentUploadResponse` | [`UploadPanel.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/components/UploadPanel.tsx) |
| `GET` | `/api/documents/` | *Headers: Bearer JWT* | `list[DocumentMetadataResponse]` | [`DocumentsPage.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/pages/DocumentsPage.tsx) |
| `GET` | `/api/documents/{id}/inspect`| *Path Parameter: docId* | `DocumentInspectResponse` | [`DocumentInspectModal.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/components/DocumentInspectModal.tsx) |
| `POST` | `/api/documents/{id}/process`| *Path Parameter: docId* | `ProcessDocumentResponse` | [`DocumentsTable.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/components/DocumentsTable.tsx) |
| `GET` | `/api/documents/{id}/transactions`| *Path Parameter: docId* | `DocumentTransactionsResponse` | [`TransactionsPage.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/pages/TransactionsPage.tsx) |
| `POST` | `/api/reconciliation` | `{ bank_id, ledger_id, tolerances }`| `ReconciliationResult` | [`ReconciliationPage.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/pages/ReconciliationPage.tsx) |
| `GET` | `/api/documents/{id}/anomalies` | *Params: IQR bounds, thresholds* | `DocumentAnomaliesResponse` | [`AnomaliesPage.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/pages/AnomaliesPage.tsx) |
| `GET` | `/api/tax-validation/rules` | *None* | `TaxRulesResponse` | [`ReportsPage.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/pages/ReportsPage.tsx) |
| `POST` | `/api/tax-validation/documents/{id}/validate` | `{ financial_year, declarations }` | `DocumentTaxValidationResponse` | [`ReportsPage.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/pages/ReportsPage.tsx) |

---

# PART 5: THE DOCUMENT UPLOAD FEATURE

### Step-by-Step Code Walkthrough

```
[User Action: Click 'Browse Files' or Drop File]
                       │
                       ▼
         [UploadPanel: handleDrop / onChange]
     Extracts File object from event; sets state to 'uploading'
                       │
                       ▼
       [services/documents.ts: uploadDocument(file)]
     Creates: const formData = new FormData(); formData.append('file', file)
                       │
                       ▼
          [services/apiClient.ts: requestJson]
     Injects: Authorization: Bearer <token>
     Sends: fetch('/api/documents/upload', { method: 'POST', body: formData })
     (Browser automatically generates: multipart/form-data; boundary=----WebKit...)
                       │
                       ▼
      [FastAPI: @router.post('/upload') in documents.py]
     Validates MIME extension (.csv, .xlsx)
     Streams binary bytes to disk: uploads/{uuid}_{filename}
     Inserts metadata document into MongoDB 'documents' collection
     Returns: HTTP 201 { document_id, filename, status: 'UPLOADED' }
                       │
                       ▼
         [UploadPanel receives response]
     Updates message state; calls onUploaded(documentId)
                       │
                       ▼
   [DocumentsPage / DashboardPage refreshDocuments()]
     Calls fetchDocuments() to pull latest list from server and updates UI table
```

### How to Debug Failed Uploads in Chrome Developer Tools
1. Press `F12` $\rightarrow$ Open **Network** tab $\rightarrow$ Filter by **Fetch/XHR**.
2. Perform the upload and click on `upload`.
3. Check:
   - **Headers:** Verify Request Method is `POST`, Status Code is `201`, and `Authorization: Bearer ...` is present.
   - **Payload:** Verify the file binary is attached under key name `file`.
   - **Response:** If Status is `500` or `400`, read the JSON error body (`{"detail": "..."}`).

---

# PART 6: BACKEND & DATABASE CONCEPTS

- **FastAPI:** A modern Python web framework built on top of Starlette and Pydantic. It supports asynchronous non-blocking request handlers (`async def`), auto-generates OpenAPI documentation (`/docs`), and enforces strict data parsing.
- **Uvicorn:** A lightning-fast ASGI (Asynchronous Server Gateway Interface) web server implementation for Python.
- **MongoDB:** A document-oriented NoSQL database. Instead of rigid SQL tables with fixed foreign keys, it stores dynamic, schema-flexible BSON/JSON documents. This is ideal for financial statements because different banks provide completely different column structures.
- **Pydantic:** Python data validation library. It guarantees that if an API expects an integer, string, or date, incoming JSON payloads are validated and typed before reaching the service layer.
- **Password Security:** Uses **Argon2id** (via `pwdlib`), the winner of the Password Hashing Competition. It is memory-hard, making GPU brute-force attacks infeasible.

### The 5 MongoDB Collections
1. `users`: Stores user accounts (`email`, `hashed_password`, `role`).
2. `documents`: Metadata records for uploaded statements (`owner_id`, `filename`, `status: UPLOADED | PROCESSED | FAILED`).
3. `transactions`: Individual ledger records extracted from statements (`date`, `description`, `amount`, `debit`, `credit`, `balance`).
4. `reconciliations`: Saved matching run logs, discrepancy counts, and matched transaction ID pairs.
5. `audit_logs`: Immutable security audit trails (`user_id`, `action: DOCUMENT_UPLOADED | INSPECTED | DELETED`, `timestamp`).

---

# PART 7: CORE ALGORITHMS & LOGIC

### 1. Multi-Pass Reconciliation Algorithm (Deterministic Heuristic)
Rather than an error-prone machine learning model that makes unexplainable guesses, our system uses a **4-tier deterministic matching algorithm**:

```
Pass 1: Exact Match (Confidence: 1.0)
├── Exact Same Normalized Date
├── Exact Same Monetary Amount
└── High Normalized Description String Overlap (Token intersection / union >= 0.4)

Pass 2: Amount & Date Match (Confidence: 0.9)
├── Exact Same Normalized Date
├── Exact Same Monetary Amount
└── Descriptions differ (e.g., "NEFT-1234" vs "Supplier XYZ")

Pass 3: Date Tolerance Window Match (Confidence: 0.75)
├── Exact Same Monetary Amount
└── |Date_bank - Date_ledger| <= User Configured Tolerance (e.g. 1 to 3 days)

Pass 4: Amount Mismatch Diagnostics
├── Exact Same Normalized Date
├── Descriptions Match
└── Amounts Differ (Flags timing alignment with value discrepancy)

Pass 5: Residual Categorization
├── BANK_ONLY (Unreconciled credit/debit present only in bank statement)
└── LEDGER_ONLY (Unreconciled book entry present only in company books)
```

### 2. Statistical Anomaly Detection Engine
- **Interquartile Range (IQR) Outliers:**
  $$\text{IQR} = Q_3 - Q_1$$
  $$\text{Upper Bound} = Q_3 + (1.5 \times \text{IQR})$$
  Transactions exceeding the Upper Bound are flagged as `STATISTICAL_OUTLIER`. Unlike standard deviation, IQR does not assume a Gaussian distribution and is robust against skewed financial data.
- **Repeated Round-Sum Structuring:** Detects suspicious transactions where `amount % 5000 == 0` that repeat frequently, surfacing potential money-structuring patterns.
- **Frequency Burst Detection:** Groups transactions by date and flags days where count exceeds $\theta_{\text{threshold}}$.

### 3. Indian Statutory Tax Rule Engine
Audits transactions against the Indian Income Tax Act (1961):
- **Section 80C:** Validates deductions against statutory ₹1,50,000 cap.
- **Section 80D:** Validates medical insurance caps (₹25,000 individual / ₹50,000 senior citizen).
- **Section 269ST:** Flags critical breaches if cash receipts on a single day $\ge$ ₹2,00,000.
- **Section 40A(3):** Flags disallowed single cash business expenditures exceeding ₹10,000.
- **TDS Cross-Audit:** Validates tax deductions against Form 26AS/AIS credits with a ₹100 tolerance window.

---

# PART 8: PRESENTATION SPEAKING SCRIPT

### Full Presentation Script (10–12 Minutes)

#### 1. Introduction
> *"Good morning, respected faculty members and examiners. My name is [Your Name], and I am a final-year B.Tech Computer Science student. Today, along with my team, I am presenting our project: **Tax Reconcile AI: Automated Financial Statement Reconciliation and Statutory Tax Compliance Auditing System**.*
> 
> *In our team of three, my core responsibility was **Frontend Development, UI/UX Engineering, and API Integration**. Today, I will walk you through the real-world problem we set out to solve, the system architecture, the algorithms powering the platform, and an in-depth walkthrough of my frontend implementation."*

#### 2. Real-World Problem & Proposed Solution
> *"In every business, accountants must reconcile internal ledgers against bank statements every month. Currently, this is done manually in spreadsheets. When an organization processes thousands of transactions, manual matching takes days, is prone to human error, and fails to catch subtle tax violations.*
> 
> *Our solution, **Tax Reconcile AI**, automates this entire pipeline. We allow users to ingest diverse financial statements, automatically map columns, execute multi-pass reconciliation with configurable timing tolerances, detect statistical fraud anomalies, and evaluate statutory compliance under the Indian Income Tax Act."*

#### 3. System Architecture & Tech Stack
> *"Our architecture follows a clean client-server model:
> - On the frontend, I developed a Single Page Application using **React 19, TypeScript, and Vite**, styled with a custom CSS token design system.
> - On the backend, we use **FastAPI** running on Python 3.12 with **Uvicorn** for asynchronous request handling.
> - For data persistence, we use **MongoDB** to handle flexible statement schemas and store audit logs.
> - Communication occurs via REST APIs secured by **JWT Bearer tokens** and **Argon2id** password encryption."*

#### 4. My Frontend Contribution
> *"As the frontend engineer, I built the entire presentation layer from scratch without bloated component libraries.
> 
> Key technical highlights of my frontend implementation include:
> 1. **Component Hierarchy:** I designed modular components including `UploadPanel`, `DocumentsTable`, `DocumentInspectModal`, `ProcessingPipeline`, and `StatCards`.
> 2. **State Management:** I used React hooks like `useState`, `useEffect`, and `useCallback` to prevent unnecessary re-renders while managing live telemetry.
> 3. **Centralized API Client:** In `apiClient.ts`, I abstracted native `fetch` to automatically manage base URLs, inject JWT tokens, and handle HTTP 401 unauthorization flows.
> 4. **Document Sync:** In `services/documents.ts`, I created synchronization logic that fetches live documents from `GET /api/documents/` while maintaining local storage caching for offline resilience."*

#### 5. Walkthrough of Document Ingestion & Reconciliation
> *"When a user accesses the **Documents Page**, they can drag and drop statements into the `UploadPanel`. The file is converted into `FormData` and sent to `POST /api/documents/upload`.
> 
> Once uploaded, the user can click **Inspect** to preview detected columns and sample rows, or click **Process** to extract transactions into the MongoDB ledger.
> 
> On the **Reconciliation Page**, the user selects a Bank Statement and a Ledger, sets their desired date and amount tolerance, and runs our 4-pass reconciliation algorithm. The screen immediately updates with match ratios, exact matches, timing breaks, and amount mismatches."*

#### 6. Challenges & Technical Growth
> *"One major challenge I tackled was handling IPv6 vs. IPv4 proxy resolution in Vite during development, which initially triggered 502 Bad Gateway errors. I resolved this by standardizing our proxy and API configurations to target IPv4 loopback explicitly. Another key challenge was coordinating asynchronous multipart uploads with instantaneous UI table updates."*

#### 7. Conclusion & Future Scope
> *"Tax Reconcile AI demonstrates how deterministic matching algorithms and statistical anomaly detection can transform financial workflows. In the future, we plan to integrate vision-based OCR for scanned physical receipts and implement Account Aggregator APIs for direct bank statement retrieval.
> 
> Thank you, and I am now ready to demonstrate the application and answer your questions."*

---

### Condensed 3-Minute Elevator Pitch
> *"Good morning, examiners. Our project is **Tax Reconcile AI**, an automated system designed to eliminate manual spreadsheet reconciliation and statutory tax audits for businesses.
> 
> In traditional accounting, reconciling bank statements against internal ledgers takes days because dates differ and descriptions do not match. Our platform solves this using a 4-tier deterministic matching algorithm with configurable date and amount tolerances. We also implement non-parametric Interquartile Range (IQR) statistical anomaly detection and automated statutory checks against Indian Income Tax provisions like Section 80C, 269ST, and 40A(3).
> 
> My responsibility was **Frontend Development**. I built the entire user interface using **React 19, TypeScript, and Vite**. I implemented the file ingestion dropzone, interactive ledger tables, slide-over document inspectors, reconciliation screens, and the centralized API integration layer with JWT authorization.
> 
> The system is backed by FastAPI and MongoDB. We have 191 passing backend tests and a 100% clean TypeScript build. I am proud to demonstrate our working frontend and answer any technical questions."*

---

# PART 9: COMPREHENSIVE VIVA QUESTION BANK (80+ QUESTIONS)

### Category A: Project Overview & Problem Domain (10 Questions)
1. **Q: What is the main purpose of Tax Reconcile AI?**  
   *A:* To automate financial statement reconciliation between bank statements and company books, detect statistical anomalies and duplicate transactions, and audit compliance against Indian statutory tax laws.
2. **Q: What is financial reconciliation?**  
   *A:* The process of comparing two sets of financial records (e.g., bank statements vs. internal cash books) to ensure figures agree and explain any timing or amount differences.
3. **Q: Why can't companies just use Microsoft Excel formulas like VLOOKUP?**  
   *A:* Excel formulas struggle with timing differences (e.g., cheque clearing delays across 3 days), fuzzy description mismatches, and massive multi-thousand-row datasets without custom macros.
4. **Q: What makes this project relevant to AI and Machine Learning?**  
   *A:* It uses unsupervised statistical anomaly detection (Interquartile Range outlier detection, round-sum structuring detection, and frequency burst analysis) to surface suspicious patterns without human bias.
5. **Q: What types of files does your system ingest?**  
   *A:* CSV, Excel (.xlsx, .xls), JSON, and PDF statement structures.
6. **Q: What happens if two banks format columns differently?**  
   *A:* Our ingestion engine uses a column alias resolution dictionary that automatically normalizes variations like `"Posting Date"`, `"Txn Date"`, and `"Value Date"` into a standard `date` key.
7. **Q: What is a "reconciliation break"?**  
   *A:* An item appearing in one statement but missing in another, or appearing with an amount discrepancy.
8. **Q: Is this system designed only for Indian companies?**  
   *A:* The reconciliation and anomaly engines are globally applicable; the statutory rules engine is parameterized specifically for the Indian Income Tax Act (FY 2023-24 to 2025-26).
9. **Q: What is the benefit of explainable rules over deep learning in financial audits?**  
   *A:* Tax authorities and CPAs require deterministic audit trails. An auditor cannot defend a tax return by saying "a black-box neural network told me so."
10. **Q: What is the current completion state of the project?**  
    *A:* Approximately 78% overall: full frontend pages, working FastAPI backend, connected MongoDB database, and 191 passing test cases.

### Category B: Frontend & React Architecture (20 Questions)
11. **Q: What is React?**  
    *A:* An open-source declarative JavaScript library developed by Meta for building component-based user interfaces.
12. **Q: What is the Virtual DOM?**  
    *A:* A lightweight in-memory representation of the real DOM. When state changes, React updates the Virtual DOM, computes the diff, and batches minimal updates to the real browser DOM.
13. **Q: What is a React Hook?**  
    *A:* A special function (like `useState`, `useEffect`) that lets functional components manage state and lifecycle features without writing ES6 class components.
14. **Q: Explain `useState`.**  
    *A:* A hook declaring a state variable and an updater function: `const [data, setData] = useState(initialValue)`. Calling `setData` schedules a re-render.
15. **Q: Explain `useEffect`.**  
    *A:* A hook for handling side effects like data fetching, subscriptions, or DOM mutations after rendering.
16. **Q: Why did you use `useCallback` in `DocumentsPage.tsx`?**  
    *A:* To memoize `refreshDocuments` so its reference remains stable across renders, preventing infinite loops in `useEffect`.
17. **Q: What is the difference between controlled and uncontrolled components?**  
    *A:* In controlled components, form input values are bound to React state via `value` and `onChange`. In uncontrolled components, values are read directly from the DOM using `useRef`.
18. **Q: Where did you use `useRef`?**  
    *A:* In `UploadPanel.tsx` to programmatically trigger the hidden file input (`fileInputRef.current.click()`).
19. **Q: What is prop drilling and how did you avoid it?**  
    *A:* Passing props through multiple intermediate components that don't need them. We kept component trees shallow and utilized centralized API services.
20. **Q: What are React fragments (`<>...</>`)?**  
    *A:* Syntax allowing multiple child elements to be grouped without adding extra DOM nodes like redundant `<div>` containers.
21. **Q: How does conditional rendering work in your UI?**  
    *A:* Using JavaScript ternary operators and logical AND expressions to show loading skeletons, error banners, or tables.
22. **Q: How does list rendering work in React?**  
    *A:* Using the JavaScript `.map()` array method to transform data arrays into arrays of JSX elements, each with a unique `key`.
23. **Q: What is Vite and why did you choose it over Webpack?**  
    *A:* Vite is a modern frontend build tool that leverages native browser ES modules during dev, giving sub-second startup times compared to Webpack's full-bundle bundling.
24. **Q: How is CSS structured in your project?**  
    *A:* We use pure native CSS3 with CSS custom properties (variables) for theme tokens (Obsidian dark and editorial light).
25. **Q: What is Single-Page Routing in your app?**  
    *A:* Currently orchestrated via active page state in `App.tsx` (`useState<PageId>('dashboard')`) switching modular page views.
26. **Q: How do you handle empty states in tables?**  
    *A:* If `documents.length === 0`, `DocumentsTable` renders a styled placeholder encouraging file upload.
27. **Q: What is a Higher-Order Component (HOC)?**  
    *A:* A function taking a component and returning an enhanced component.
28. **Q: How do you prevent layout shifts during data loading?**  
    *A:* By rendering skeleton rows (`SkeletonRow` component) with fixed dimensions matching table rows.
29. **Q: Why did you avoid heavy UI component libraries like Material UI?**  
    *A:* To maintain zero dependency bloat, near-instant load speeds, and full design freedom matching the brutalist *Layers of Time* aesthetic.
30. **Q: How do you handle responsive layouts for mobile screens?**  
    *A:* Using CSS media queries (`@media (max-width: 768px)`), CSS flexbox wrapping, and collapsible navigation rails.

### Category C: JavaScript & TypeScript (10 Questions)
31. **Q: What is TypeScript?**  
    *A:* A typed superset of JavaScript developed by Microsoft that compiles to standard JavaScript.
32. **Q: What is the main advantage of TypeScript in financial software?**  
    *A:* It prevents runtime type errors, ensures consistent object shapes across APIs, and catches null/undefined dereferencing during compilation.
33. **Q: What is an `interface` in TypeScript?**  
    *A:* A syntactical contract that defines the structure and types of an object, like `DocumentListItem`.
34. **Q: What is the difference between `interface` and `type`?**  
    *A:* Interfaces are primarily for defining object shapes and support declaration merging; types can define unions, primitives, and tuples.
35. **Q: What is `async/await`?**  
    *A:* Syntactic sugar built on JavaScript Promises, allowing asynchronous code to be written and read like synchronous code.
36. **Q: What is a Promise in JavaScript?**  
    *A:* An object representing the eventual completion or failure of an asynchronous operation and its resulting value.
37. **Q: What is the difference between `==` and `===`?**  
    *A:* `==` performs type coercion before comparison; `===` strictly checks both value and type without coercion.
38. **Q: What are arrow functions?**  
    *A:* Compact syntax for functions that do not bind their own `this`, `arguments`, or `super`.
39. **Q: What is array destructuring?**  
    *A:* Unpacking values from arrays into distinct variables: `const [state, setState] = useState()`.
40. **Q: How does `localStorage` work?**  
    *A:* A browser Web Storage API providing persistent synchronous key-value string storage that survives browser restarts.

### Category D: API Integration & Networking (15 Questions)
41. **Q: How does your frontend talk to FastAPI?**  
    *A:* Through our centralized `apiClient.ts` module using the standard browser `fetch()` API.
42. **Q: What is `FormData`?**  
    *A:* A browser API object representing form fields and binary files, formatted as `multipart/form-data`.
43. **Q: Why didn't you set `Content-Type: multipart/form-data` manually in headers?**  
    *A:* The browser must set it automatically so it can compute and append the unique multipart boundary delimiter string.
44. **Q: What is JWT?**  
    *A:* JSON Web Token. A compact, URL-safe token containing three Base64URL-encoded parts: Header, Payload, and cryptographic Signature.
45. **Q: How is the JWT attached to requests?**  
    *A:* Inside the HTTP `Authorization` header as `Bearer <token>`.
46. **Q: What does HTTP Status Code 200 mean?**  
    *A:* OK (Standard success).
47. **Q: What does HTTP Status Code 201 mean?**  
    *A:* Created (Returned when a resource like an upload or user is successfully created).
48. **Q: What does HTTP Status Code 401 mean?**  
    *A:* Unauthorized (Missing, invalid, or expired JWT token).
49. **Q: What does HTTP Status Code 404 mean?**  
    *A:* Not Found (The requested document or endpoint does not exist).
50. **Q: What does HTTP Status Code 500 mean?**  
    *A:* Internal Server Error (An unhandled exception occurred in the backend code).
51. **Q: What is the purpose of Vite's proxy?**  
    *A:* It intercepts frontend `/api` requests on port 5173 and forwards them to `http://127.0.0.1:8000`, bypassing browser CORS blocks during development.
52. **Q: How do you handle network errors if the backend is down?**  
    *A:* `apiClient.ts` catches `fetch()` network failures and throws a user-friendly `ApiError` indicating server unreachability.
53. **Q: What happens if an API returns a 401 status?**  
    *A:* `apiClient.ts` clears the invalid token from `localStorage` and redirects the user to the login screen.
54. **Q: What is a query parameter vs a path parameter?**  
    *A:* Path parameters identify a specific resource (`/api/documents/{id}`); query parameters filter or paginate (`/api/documents/?skip=0&limit=50`).
55. **Q: What is JSON serialization and deserialization?**  
    *A:* `JSON.stringify()` serializes JavaScript objects into strings; `response.json()` deserializes JSON strings back into objects.

### Category E: Backend & Database (10 Questions)
56. **Q: What is FastAPI?**  
    *A:* An asynchronous Python web framework based on Starlette and Pydantic.
57. **Q: What is Uvicorn?**  
    *A:* An ASGI server that executes Python web applications asynchronously.
58. **Q: Why MongoDB instead of PostgreSQL or MySQL?**  
    *A:* Different banks use varying statement schemas. MongoDB's document-oriented JSON structure handles schema flexibility without requiring rigid schema migrations.
59. **Q: What is a MongoDB collection?**  
    *A:* A grouping of MongoDB BSON documents, equivalent to a SQL table.
60. **Q: What is a document in MongoDB?**  
    *A:* A record consisting of key-value pairs, equivalent to a SQL row.
61. **Q: What is an `_id` in MongoDB?**  
    *A:* A 12-byte BSON ObjectId automatically generated as a primary key for every document.
62. **Q: How does FastAPI validate incoming request data?**  
    *A:* Using Pydantic schemas that validate types, field requirements, and values before business logic executes.
63. **Q: What password hashing algorithm does the backend use?**  
    *A:* Argon2id via `pwdlib`.
64. **Q: How does the backend prevent filename collisions on upload?**  
    *A:* By prepending a unique UUID string (`{uuid}_{filename}`) before writing to disk.
65. **Q: What is the role of `audit_logs` in the database?**  
    *A:* To maintain an immutable append-only record of all security-sensitive actions (uploads, inspections, deletions, logins).

### Category F: Algorithms & Reconciliation (15 Questions)
66. **Q: Explain Pass 1 of your reconciliation engine.**  
    *A:* Exact Match: Transaction matches on exact normalized date, exact monetary amount, and tokenized description similarity.
67. **Q: Explain Pass 2 of your reconciliation engine.**  
    *A:* Amount and Date Match: Transaction matches on exact amount and date, even if descriptions differ completely.
68. **Q: Explain Pass 3 of your reconciliation engine.**  
    *A:* Date Tolerance Match: Transaction matches on amount while tolerating a user-configured day offset (e.g., bank clearing delays).
69. **Q: Explain Pass 4 of your reconciliation engine.**  
    *A:* Amount Mismatch Detection: Flags transactions matching on date and description but differing in numeric values.
70. **Q: What are `BANK_ONLY` and `LEDGER_ONLY` transactions?**  
    *A:* Unreconciled breaks that appear in one record but have no corresponding match in the other.
71. **Q: What is IQR?**  
    *A:* Interquartile Range ($Q_3 - Q_1$), measuring statistical dispersion between the 75th and 25th percentiles.
72. **Q: How does IQR detect anomalous amounts?**  
    *A:* Any transaction with an amount $> Q_3 + (1.5 \times \text{IQR})$ is statistically classified as an upper outlier.
73. **Q: Why is IQR better than Z-score for financial transaction analysis?**  
    *A:* Financial amounts are heavily skewed (Pareto distribution), not Gaussian. Z-scores are distorted by extreme outliers, whereas IQR is non-parametric and robust.
74. **Q: How does duplicate detection work in your engine?**  
    *A:* It creates a deterministic signature tuple `(normalized_date, normalized_description, monetary_signature)` and groups occurrences.
75. **Q: What is Indian Income Tax Section 80C?**  
    *A:* Permits deductions up to ₹1,50,000 for eligible investments (PF, ELSS, insurance). Our engine flags claimed amounts exceeding this cap.
76. **Q: What is Indian Income Tax Section 269ST?**  
    *A:* Prohibits accepting cash receipts of ₹2,00,000 or more from a person in a single day. Our engine flags any cash deposit meeting this threshold.
77. **Q: What is Indian Income Tax Section 40A(3)?**  
    *A:* Disallows business revenue expenditures paid in cash exceeding ₹10,000 in a single day.
78. **Q: What is TDS Form 26AS cross-validation?**  
    *A:* Comparing tax deducted by clients/employers in government tax records against actual credits in bank statements.
79. **Q: Does this project use Machine Learning?**  
    *A:* It uses unsupervised statistical anomaly detection and deterministic heuristic algorithms, not opaque deep neural networks.
80. **Q: Why are confidence scores assigned to matches?**  
    *A:* To help auditors quickly prioritize review: Exact matches are 1.0, differing descriptions are 0.9, and timing offset matches are 0.75.

---

# PART 10: HOW TO DEFEND YOUR CODE IN CROSS-EXAMINATION

### Tough Faculty Questions & Confident Answers

#### 1. "Show me in your code where the API is called."
> **Answer:**  
> *"All API network calls are centralized in [`frontend/src/services/documents.ts`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/services/documents.ts) and [`apiClient.ts`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/services/apiClient.ts).  
> For example, on line 68 of `documents.ts`, `uploadDocument()` makes a POST request to `/api/documents/upload` using our custom `requestJson` wrapper.  
> On line 147, `runReconciliation()` calls `POST /api/reconciliation`. In our components, like `UploadPanel.tsx` line 46, we import and invoke this service function."*

#### 2. "How do you know the file actually reached the backend?"
> **Answer:**  
> *"Because `uploadDocument()` is an asynchronous function awaiting an HTTP response. If the file is received and saved, the backend responds with HTTP 201 Created and a JSON payload containing the MongoDB `document_id`. Only when that response is received does our frontend transition to the `'success'` state. If the server returns a 400 or 500 status, our `apiClient` catches it and throws an error that displays in our error banner."*

#### 3. "What happens if the backend server crashes or is offline?"
> **Answer:**  
> *"In `apiClient.ts` line 83, the `fetch()` call is wrapped in a try/catch block. If the server is offline or the connection drops, it catches the network exception and throws a custom `ApiError` with the message: 'Unable to reach the backend. Check VITE_API_BASE_URL and the server status.'  
> Furthermore, in `App.tsx`, we query `/health` on mount; if it fails, our TopBar displays a live status indicator showing 'unhealthy' in red."*

#### 4. "Why did you use localStorage? Isn't that bad practice?"
> **Answer:**  
> *"We use `localStorage` for two specific purposes:  
> 1. To persist the user's JWT authentication token across browser refreshes under `tax_reconcile_token`.  
> 2. As an offline client-side cache for document metadata under `tax_reconcile_documents`. When the user loads the app, we instantly show the cached documents so the UI doesn't flicker, and simultaneously query `GET /api/documents/` to synchronize with MongoDB."*

#### 5. "How do you protect your pages from unauthorized users?"
> **Answer:**  
> *"In [`frontend/src/App.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/App.tsx), we check `isAuthenticated()`. If no valid JWT token exists in storage, the app immediately intercepts the flow and renders [`LoginPage.tsx`](file:///c:/Users/bajpa/OneDrive/Desktop/Tax_reconcile/frontend/src/pages/LoginPage.tsx). No dashboard pages or document tables are mounted until authentication succeeds."*

---

# PART 11: PERSONAL CONTRIBUTION & TEAM DIVISION

When presenting to your professors, state your team division clearly and confidently:

- **Your Contribution (Frontend Development & Integration):**
  - Architecture and setup using React 19, TypeScript, and Vite.
  - Custom CSS styling and responsive layout matching the *Layers of Time* brutalist aesthetic.
  - Complete component library: `UploadPanel`, `DocumentsTable`, `DocumentInspectModal`, `ProcessingPipeline`, `Sidebar`, `TopBar`, `ThemeSwitcher`, `StatCards`.
  - All application screens: `DashboardPage`, `DocumentsPage`, `TransactionsPage`, `ReconciliationPage`, `AnomaliesPage`, `ReportsPage`, `SettingsPage`, `LoginPage`.
  - API Integration: Centralized `apiClient.ts` with JWT bearer injection, error handling, and `services/documents.ts`.
- **Teammate 2 (Backend Services & Ingestion):**
  - FastAPI routing, column alias mapping (`column_mapper.py`), row-level pandas normalization (`csv_processor.py`), and MongoDB database connection.
- **Teammate 3 (Algorithms & Core Business Logic):**
  - Multi-pass reconciliation engine (`reconciliation_engine.py`), IQR anomaly detection (`anomaly_detector.py`), and Indian Income Tax rule validation engine (`tax_rule_engine.py`).

---

# PART 12: INTERACTIVE VIVA COACH (STAGE 1 READY)

I am now ready to act as your college project viva examiner. We will proceed through 7 progressive stages:
- **Stage 1:** Project Basics & Problem Statement
- **Stage 2:** System Architecture & Networking
- **Stage 3:** Frontend & React Deep Dive
- **Stage 4:** API Integration & File Uploads
- **Stage 5:** Backend & MongoDB
- **Stage 6:** Algorithms & Tax Rules
- **Stage 7:** Difficult Cross-Examination

---

### STAGE 1 VIVA QUESTIONS: PROJECT BASICS

Answer these 5 questions in your own words (keep them natural, as you would speak to your professor):

1. **In simple terms, what is financial reconciliation and why can't a company just do it in Microsoft Excel?**
2. **What are the primary input files our application accepts, and what is the output it produces?**
3. **What is an "unreconciled break", and what are the two main types of breaks our system identifies?**
4. **Does Tax Reconcile AI use deep learning or neural networks? Why or why not?**
5. **What specific part of this project was your responsibility, and what technologies did you use to build it?**

*Reply with your answers to these 5 questions. I will evaluate them, grade your responses out of 10, point out technical improvements, and advance us to Stage 2!*

